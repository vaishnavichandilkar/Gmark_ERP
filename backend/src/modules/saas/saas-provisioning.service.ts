import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import type {
  Prisma,
  SaasOrganizationEntitlement,
  SaasProductCode,
  SaasServiceTarget,
} from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CmmsClientService } from '../integration/cmms-client.service';
import { SaasAuditService } from './saas-audit.service';
import { evaluateSubscriptionAccess } from './saas-constants';

const RETRY_BACKOFF_SECONDS = [5, 30, 120, 600, 1800];

@Injectable()
export class SaasProvisioningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cmmsClient: CmmsClientService,
    private readonly auditService: SaasAuditService,
  ) {}

  private buildEntitlementPayload(
    subscription: any,
    entitlements: SaasOrganizationEntitlement[],
  ) {
    const access = subscription
      ? evaluateSubscriptionAccess(subscription)
      : {
          accessAllowed: false,
          effectiveAccessStatus: 'EXPIRED',
          reason: 'No active subscription.',
        };

    const byCode = new Map(entitlements.map((e) => [e.productCode, e]));
    const erpEnabled = Boolean(access.accessAllowed && byCode.get('ERP')?.isEnabled);
    const cmmsEnabled = Boolean(access.accessAllowed && byCode.get('CMMS')?.isEnabled);
    const iotEnabled = Boolean(access.accessAllowed && byCode.get('IOT_SCADA')?.isEnabled);

    const effectiveModules = Array.from(
      new Set([
        ...(erpEnabled ? byCode.get('ERP')?.effectiveModules || [] : []),
        ...(cmmsEnabled ? byCode.get('CMMS')?.effectiveModules || [] : []),
        ...(iotEnabled ? byCode.get('IOT_SCADA')?.effectiveModules || [] : []),
      ]),
    );

    return {
      accessAllowed: access.accessAllowed,
      subscriptionStatus: access.effectiveAccessStatus,
      erpEnabled,
      cmmsEnabled,
      iotEnabled,
      effectiveModules,
      maxSeats: Math.max(
        byCode.get('ERP')?.maxSeats || 0,
        byCode.get('CMMS')?.maxSeats || 0,
        byCode.get('IOT_SCADA')?.maxSeats || 0,
        5,
      ),
      maxDevices: iotEnabled ? byCode.get('IOT_SCADA')?.maxDevices || 0 : 0,
      maxFacilities: Math.max(
        byCode.get('CMMS')?.maxFacilities || 0,
        byCode.get('IOT_SCADA')?.maxFacilities || 0,
        1,
      ),
      version: Math.max(
        byCode.get('ERP')?.version || 1,
        byCode.get('CMMS')?.version || 1,
        byCode.get('IOT_SCADA')?.version || 1,
      ),
    };
  }

  /**
   * Reuses an eligible existing ERP user/tenant or creates an isolated ERP tenant user
   * ONLY for organizations entitled to ERP (never forcing ERP records on CMMS/IoT-only orgs).
   */
  private async provisionErpWorkspaceForOrg(params: {
    org: any;
    ownerAccount: any;
    ownerMembership: any;
    actorAccountId?: string;
  }) {
    const { org, ownerAccount, ownerMembership } = params;

    const existingBinding = await this.prisma.saasOrganizationServiceBinding.findUnique({
      where: {
        organizationId_service: {
          organizationId: org.id,
          service: 'ERP_SERVICE',
        },
      },
    });

    if (existingBinding) {
      await this.prisma.saasOrganizationServiceBinding.update({
        where: { id: existingBinding.id },
        data: { bindingStatus: 'ACTIVE', verifiedAt: new Date() },
      });
      return {
        reused: true,
        erpTenantId: existingBinding.externalTenantId,
        erpUserId: ownerMembership?.erpScopedUserId || existingBinding.externalTenantId,
      };
    }

    // Safely check whether an existing ERP user can be reused for THIS organization
    // without colliding with another SaaS organization's binding.
    let reusableUser: any = null;
    if (ownerMembership?.erpScopedUserId || ownerAccount?.erpUserId) {
      const candidateId = ownerMembership?.erpScopedUserId || ownerAccount?.erpUserId;
      const candidate = await this.prisma.user.findUnique({ where: { id: candidateId } });
      if (candidate) {
        const tenantId = candidate.adminId ?? candidate.id;
        const conflictingBinding =
          await this.prisma.saasOrganizationServiceBinding.findFirst({
            where: {
              service: 'ERP_SERVICE',
              externalTenantId: tenantId,
              organizationId: { not: org.id },
            },
          });
        if (!conflictingBinding) {
          reusableUser = candidate;
        }
      }
    }

    if (!reusableUser && ownerAccount?.email) {
      const byEmail = await this.prisma.user.findUnique({
        where: { email: ownerAccount.email },
      });
      if (byEmail) {
        const tenantId = byEmail.adminId ?? byEmail.id;
        const conflictingBinding =
          await this.prisma.saasOrganizationServiceBinding.findFirst({
            where: {
              service: 'ERP_SERVICE',
              externalTenantId: tenantId,
              organizationId: { not: org.id },
            },
          });
        if (!conflictingBinding) {
          reusableUser = byEmail;
        }
      }
    }

    const erpTenantResult = await this.prisma.$transaction(async (tx) => {
      let erpUser = reusableUser;
      const reused = Boolean(reusableUser);

      if (!erpUser) {
        const fullNameParts = (ownerAccount.fullName || 'Org Admin').trim().split(/\s+/);
        const firstName = fullNameParts[0] || 'Org';
        const lastName = fullNameParts.slice(1).join(' ') || 'Admin';
        const shortSlug = org.id.replace(/-/g, '').slice(0, 8);
        const emailConflict = await tx.user.findUnique({
          where: { email: ownerAccount.email },
        });
        const scopedEmail = emailConflict
          ? `${ownerAccount.email.split('@')[0]}+${shortSlug}@${ownerAccount.email.split('@')[1]}`
          : ownerAccount.email;
        const username = `saas_${shortSlug}_${crypto.randomBytes(2).toString('hex')}`;

        erpUser = await tx.user.create({
          data: {
            first_name: firstName,
            last_name: lastName,
            email: scopedEmail,
            username,
            passwordHash: ownerAccount.passwordHash,
            canonicalIdentityId:
              !emailConflict && ownerAccount.canonicalIdentityId
                ? ownerAccount.canonicalIdentityId
                : crypto.randomUUID(),
            role: 'ADMIN',
            status: 'ACTIVE',
            verified: true,
            isApproved: true,
            approvalStatus: 'APPROVED',
            isFirstApprovalLogin: false,
            onboarded_at: new Date(),
            permissions: {
              DASHBOARD: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              REPORT: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              MASTERS: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              MASTER_PRODUCT: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              MASTER_ACCOUNT: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              MASTER_ASSET: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              PURCHASE: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              SALES: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              FINANCE: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              INVENTORY: { can_view: true, can_add: true, can_edit: true, can_delete: true },
              SETTINGS: { can_view: true, can_add: true, can_edit: true, can_delete: true },
            },
          },
        });

        await tx.shopDetail.create({
          data: {
            userId: erpUser.id,
            shopName: org.legalName || org.name,
            address: 'Registered SaaS Organization Workspace',
            pinCode: '400001',
            state: 'Maharashtra',
            district: 'Mumbai',
            country: org.countryCode === 'IN' ? 'India' : org.countryCode || 'India',
          },
        });
      }

      const tenantId = erpUser.adminId ?? erpUser.id;
      await tx.saasOrganizationServiceBinding.upsert({
        where: {
          organizationId_service: {
            organizationId: org.id,
            service: 'ERP_SERVICE',
          },
        },
        update: {
          externalTenantId: tenantId,
          bindingStatus: 'ACTIVE',
          verifiedAt: new Date(),
        },
        create: {
          organizationId: org.id,
          service: 'ERP_SERVICE',
          externalTenantId: tenantId,
          bindingStatus: 'ACTIVE',
          verifiedAt: new Date(),
        },
      });

      if (ownerMembership) {
        await tx.saasOrganizationMembership.update({
          where: { id: ownerMembership.id },
          data: { erpScopedUserId: erpUser.id },
        });
      }

      if (!ownerAccount.erpUserId) {
        const erpUserAlreadyBoundToAccount = await tx.saasAccount.findUnique({
          where: { erpUserId: erpUser.id },
        });
        if (!erpUserAlreadyBoundToAccount) {
          await tx.saasAccount.update({
            where: { id: ownerAccount.id },
            data: { erpUserId: erpUser.id },
          });
        }
      }

      await this.auditService.log(
        {
          actorAccountId: params.actorAccountId || ownerAccount.id,
          organizationId: org.id,
          action: reused ? 'SAAS_ERP_WORKSPACE_LINKED' : 'SAAS_ERP_WORKSPACE_PROVISIONED',
          resourceType: 'SAAS_ORGANIZATION_SERVICE_BINDING',
          resourceId: String(tenantId),
          metadata: { erpUserId: erpUser.id, erpTenantId: tenantId, reused },
        },
        tx,
      );

      return { reused, erpTenantId: tenantId, erpUserId: erpUser.id };
    });

    return erpTenantResult;
  }

  /**
   * Provisions CMMS and/or IoT workspace in gmark-iot cleanly via signed HMAC contract.
   * Reuses existing Registration/User/ErpTenantMapping cleanly if present, and safely merges
   * new ERP links during upgrade without erasing CMMS assets/work orders.
   */
  private async provisionCmmsIotWorkspaceForOrg(params: {
    org: any;
    ownerAccount: any;
    ownerMembership: any;
    entitlementPayload: ReturnType<SaasProvisioningService['buildEntitlementPayload']>;
    erpTenantId: number | null;
    erpUserId: number | null;
    actorAccountId?: string;
  }) {
    const { org, ownerAccount, ownerMembership, entitlementPayload } = params;

    const response = await this.cmmsClient.request<any>({
      method: 'POST',
      path: '/integration/internal/saas/provision',
      body: {
        saasOrganizationId: org.id,
        organizationName: org.name,
        legalName: org.legalName || org.name,
        gstin: org.gstin || null,
        ownerAccount: {
          saasAccountId: ownerAccount.id,
          email: ownerAccount.email,
          fullName: ownerAccount.fullName,
          canonicalIdentityId: ownerAccount.canonicalIdentityId,
        },
        existingErpTenantId: params.erpTenantId,
        existingErpUserId: params.erpUserId,
        entitlements: entitlementPayload,
      },
      timeoutMs: 6000,
    });

    const companyAdminId = Number(response?.companyAdminId);
    const registrationId = response?.registrationId ? Number(response.registrationId) : null;
    if (!Number.isFinite(companyAdminId) || companyAdminId <= 0) {
      throw new Error('CMMS provisioning endpoint returned invalid companyAdminId.');
    }

    await this.prisma.$transaction(async (tx) => {
      const targetServices: SaasServiceTarget[] = [];
      if (entitlementPayload.cmmsEnabled) targetServices.push('CMMS_SERVICE');
      if (entitlementPayload.iotEnabled) targetServices.push('IOT_SERVICE');

      for (const service of targetServices) {
        await tx.saasOrganizationServiceBinding.upsert({
          where: {
            organizationId_service: {
              organizationId: org.id,
              service,
            },
          },
          update: {
            externalTenantId: companyAdminId,
            externalRegistrationId: registrationId,
            bindingStatus: 'ACTIVE',
            verifiedAt: new Date(),
          },
          create: {
            organizationId: org.id,
            service,
            externalTenantId: companyAdminId,
            externalRegistrationId: registrationId,
            bindingStatus: 'ACTIVE',
            verifiedAt: new Date(),
          },
        });
      }

      if (ownerMembership) {
        await tx.saasOrganizationMembership.update({
          where: { id: ownerMembership.id },
          data: { cmmsScopedUserId: companyAdminId },
        });
      }

      await this.auditService.log(
        {
          actorAccountId: params.actorAccountId || ownerAccount.id,
          organizationId: org.id,
          action: 'SAAS_CMMS_IOT_PROVISIONED',
          resourceType: 'SAAS_ORGANIZATION_SERVICE_BINDING',
          resourceId: String(companyAdminId),
          metadata: {
            companyAdminId,
            registrationId,
            cmmsEnabled: entitlementPayload.cmmsEnabled,
            iotEnabled: entitlementPayload.iotEnabled,
            linkedErpTenantId: params.erpTenantId,
          },
        },
        tx,
      );
    });

    return {
      companyAdminId,
      registrationId,
      reused: Boolean(response?.reused),
    };
  }

  /**
   * Executes queued provisioning jobs or reconciles missing service bindings for active products.
   * Marks offline/unreachable downstream jobs cleanly as `RETRY_SCHEDULED` with backoff rather
   * than dropping subscriptions or blocking SaaS control-plane flows.
   */
  async runOrganizationProvisioning(
    orgId: string,
    options: { actorAccountId?: string; jobIdFilter?: string } = {},
  ) {
    const org = await this.prisma.saasOrganization.findUnique({
      where: { id: orgId },
      include: {
        createdBy: true,
        memberships: {
          where: { status: 'ACTIVE' },
          include: { account: true },
          orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
        },
        entitlements: true,
        serviceBindings: true,
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        provisioningJobs: {
          where: options.jobIdFilter
            ? { id: options.jobIdFilter }
            : { status: { in: ['QUEUED', 'RETRY_SCHEDULED', 'RUNNING'] } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!org) throw new NotFoundException('Organization not found.');

    const ownerMembership =
      org.memberships.find((m) => m.role === 'OWNER') || org.memberships[0] || null;
    const ownerAccount = ownerMembership?.account || org.createdBy;
    const subscription = org.subscriptions[0] || null;
    const entPayload = this.buildEntitlementPayload(subscription, org.entitlements);

    const existingErpBinding = org.serviceBindings.find((b) => b.service === 'ERP_SERVICE');
    const existingCmmsBinding = org.serviceBindings.find(
      (b) => b.service === 'CMMS_SERVICE' || b.service === 'IOT_SERVICE',
    );

    const results: Record<string, any> = {};
    let resolvedErpTenantId: number | null = existingErpBinding?.externalTenantId || null;
    let resolvedErpUserId: number | null =
      ownerMembership?.erpScopedUserId || ownerAccount?.erpUserId || resolvedErpTenantId;

    // 1. Provision ERP only when ERP is enabled
    const erpJobs = org.provisioningJobs.filter((j) => j.targetService === 'ERP_SERVICE');
    if (entPayload.erpEnabled && (!existingErpBinding || erpJobs.length > 0)) {
      try {
        const erpRes = await this.provisionErpWorkspaceForOrg({
          org,
          ownerAccount,
          ownerMembership,
          actorAccountId: options.actorAccountId,
        });
        resolvedErpTenantId = erpRes.erpTenantId;
        resolvedErpUserId = erpRes.erpUserId;
        results.ERP_SERVICE = { status: 'SUCCEEDED', ...erpRes };

        for (const job of erpJobs) {
          await this.prisma.saasProvisioningJob.update({
            where: { id: job.id },
            data: {
              status: 'SUCCEEDED',
              attemptCount: { increment: 1 },
              lastError: null,
              nextRetryAt: null,
              completedAt: new Date(),
              resultPayload: erpRes as Prisma.InputJsonValue,
            },
          });
        }
      } catch (err: any) {
        const msg = err?.message || 'ERP workspace provisioning failed.';
        results.ERP_SERVICE = { status: 'FAILED', error: msg };
        for (const job of erpJobs) {
          await this.markJobRetryOrFailed(job, msg, options.actorAccountId);
        }
      }
    }

    // 2. Provision CMMS / IoT ONLY if CMMS or IoT enabled, OR push updated entitlements if CMMS binding already exists
    const cmmsIotJobs = org.provisioningJobs.filter(
      (j) => j.targetService === 'CMMS_SERVICE' || j.targetService === 'IOT_SERVICE',
    );
    const shouldCallCmms =
      entPayload.cmmsEnabled ||
      entPayload.iotEnabled ||
      Boolean(existingCmmsBinding);

    if (shouldCallCmms) {
      try {
        const cmmsRes = await this.provisionCmmsIotWorkspaceForOrg({
          org,
          ownerAccount,
          ownerMembership,
          entitlementPayload: entPayload,
          erpTenantId: resolvedErpTenantId,
          erpUserId: resolvedErpUserId,
          actorAccountId: options.actorAccountId,
        });
        results.CMMS_IOT = { status: 'SUCCEEDED', ...cmmsRes };

        for (const job of cmmsIotJobs) {
          await this.prisma.saasProvisioningJob.update({
            where: { id: job.id },
            data: {
              status: 'SUCCEEDED',
              attemptCount: { increment: 1 },
              lastError: null,
              nextRetryAt: null,
              completedAt: new Date(),
              resultPayload: cmmsRes as Prisma.InputJsonValue,
            },
          });
        }
      } catch (err: any) {
        const msg =
          err?.message || 'CMMS/IoT backend unreachable during provisioning.';
        results.CMMS_IOT = { status: 'RETRY_SCHEDULED', error: msg };
        for (const job of cmmsIotJobs) {
          await this.markJobRetryOrFailed(job, msg, options.actorAccountId);
        }
        // If no queued job existed (e.g. entitlement toggle / ERP upgrade linking), create a retryable sync job
        if (cmmsIotJobs.length === 0) {
          const targetService: SaasServiceTarget = entPayload.iotEnabled
            ? 'IOT_SERVICE'
            : 'CMMS_SERVICE';
          const fallbackJob = await this.prisma.saasProvisioningJob.create({
            data: {
              organizationId: org.id,
              subscriptionId: subscription?.id || null,
              targetService,
              jobType: 'SYNC_CMMS_ENTITLEMENTS',
              idempotencyKey: `sync:${org.id}:${Date.now()}`,
              status: 'RETRY_SCHEDULED',
              attemptCount: 1,
              lastError: msg,
              nextRetryAt: new Date(Date.now() + RETRY_BACKOFF_SECONDS[0] * 1000),
              payload: entPayload as unknown as Prisma.InputJsonValue,
            },
          });
          await this.auditService.log({
            actorAccountId: options.actorAccountId || ownerAccount.id,
            organizationId: org.id,
            action: 'SAAS_PROVISIONING_RETRY_SCHEDULED',
            resourceType: 'SAAS_PROVISIONING_JOB',
            resourceId: fallbackJob.id,
            metadata: { targetService, error: msg },
          });
        }
      }
    }

    const latestJobs = await this.prisma.saasProvisioningJob.findMany({
      where: { organizationId: org.id },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    const latestBindings = await this.prisma.saasOrganizationServiceBinding.findMany({
      where: { organizationId: org.id },
    });

    return {
      organizationId: org.id,
      results,
      bindings: latestBindings,
      provisioningJobs: latestJobs,
    };
  }

  private async markJobRetryOrFailed(
    job: {
      id: string;
      organizationId: string;
      attemptCount: number;
      maxAttempts: number;
      targetService: SaasServiceTarget;
    },
    errorMsg: string,
    actorAccountId?: string,
  ) {
    const nextAttempt = job.attemptCount + 1;
    const exhausted = nextAttempt >= job.maxAttempts;
    const delaySec =
      RETRY_BACKOFF_SECONDS[Math.min(nextAttempt - 1, RETRY_BACKOFF_SECONDS.length - 1)];

    await this.prisma.saasProvisioningJob.update({
      where: { id: job.id },
      data: {
        status: exhausted ? 'FAILED' : 'RETRY_SCHEDULED',
        attemptCount: nextAttempt,
        lastError: errorMsg,
        nextRetryAt: exhausted ? null : new Date(Date.now() + delaySec * 1000),
      },
    });

    await this.auditService.log({
      actorAccountId: actorAccountId || null,
      organizationId: job.organizationId,
      action: exhausted
        ? 'SAAS_PROVISIONING_JOB_FAILED'
        : 'SAAS_PROVISIONING_RETRY_SCHEDULED',
      resourceType: 'SAAS_PROVISIONING_JOB',
      resourceId: job.id,
      metadata: {
        targetService: job.targetService,
        attempt: nextAttempt,
        error: errorMsg,
      },
    });
  }

  async pushEntitlementsToCmms(orgId: string, actorAccountId?: string) {
    const org = await this.prisma.saasOrganization.findUnique({
      where: { id: orgId },
      include: {
        entitlements: true,
        serviceBindings: true,
        subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!org) return { synced: false };

    const cmmsBinding = org.serviceBindings.find(
      (b) => b.service === 'CMMS_SERVICE' || b.service === 'IOT_SERVICE',
    );
    const erpBinding = org.serviceBindings.find((b) => b.service === 'ERP_SERVICE');
    const entPayload = this.buildEntitlementPayload(org.subscriptions[0] || null, org.entitlements);

    if (!cmmsBinding && !entPayload.cmmsEnabled && !entPayload.iotEnabled) {
      return { synced: false, skipped: true };
    }

    try {
      const response = await this.cmmsClient.request<any>({
        method: 'POST',
        path: '/integration/internal/saas/entitlements',
        body: {
          saasOrganizationId: org.id,
          companyAdminId: cmmsBinding?.externalTenantId || null,
          erpTenantId: erpBinding?.externalTenantId || null,
          entitlements: entPayload,
        },
        timeoutMs: 5000,
      });
      return { synced: true, response };
    } catch (err: any) {
      await this.auditService.log({
        actorAccountId: actorAccountId || null,
        organizationId: org.id,
        action: 'SAAS_CMMS_ENTITLEMENT_SYNC_DEFERRED',
        resourceType: 'SAAS_ORGANIZATION',
        resourceId: org.id,
        metadata: { error: err?.message || 'CMMS unreachable' },
      });
      return { synced: false, error: err?.message };
    }
  }

  /**
   * Ensures an entitled product has an active service binding right before minting a launch assertion.
   */
  async ensureProductProvisionedForLaunch(params: {
    organizationId: string;
    targetProduct: SaasProductCode;
    accountId: string;
  }) {
    const serviceTarget: SaasServiceTarget =
      params.targetProduct === 'ERP'
        ? 'ERP_SERVICE'
        : params.targetProduct === 'CMMS'
          ? 'CMMS_SERVICE'
          : 'IOT_SERVICE';

    let binding = await this.prisma.saasOrganizationServiceBinding.findUnique({
      where: {
        organizationId_service: {
          organizationId: params.organizationId,
          service: serviceTarget,
        },
      },
    });

    if (!binding) {
      await this.runOrganizationProvisioning(params.organizationId, {
        actorAccountId: params.accountId,
      });
      binding = await this.prisma.saasOrganizationServiceBinding.findUnique({
        where: {
          organizationId_service: {
            organizationId: params.organizationId,
            service: serviceTarget,
          },
        },
      });
    }

    if (!binding || binding.bindingStatus !== 'ACTIVE') {
      throw new ForbiddenException(
        `Product ${params.targetProduct} workspace could not be provisioned yet. Please retry provisioning or check service health.`,
      );
    }

    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: params.organizationId,
          accountId: params.accountId,
        },
      },
    });

    return {
      binding,
      externalTenantId: binding.externalTenantId,
      registrationId: binding.externalRegistrationId || null,
      externalUserId:
        params.targetProduct === 'ERP'
          ? membership?.erpScopedUserId || binding.externalTenantId
          : membership?.cmmsScopedUserId || binding.externalTenantId,
    };
  }

  async listOrganizationJobs(orgId: string) {
    const [jobs, bindings] = await Promise.all([
      this.prisma.saasProvisioningJob.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      this.prisma.saasOrganizationServiceBinding.findMany({
        where: { organizationId: orgId },
      }),
    ]);
    return { provisioningJobs: jobs, serviceBindings: bindings };
  }

  async retryOrganizationJob(
    orgId: string,
    jobId: string,
    actorAccountId: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const job = await this.prisma.saasProvisioningJob.findFirst({
      where: { id: jobId, organizationId: orgId },
    });
    if (!job) {
      throw new NotFoundException('Provisioning job not found for this organization.');
    }
    if (job.status === 'SUCCEEDED') {
      throw new BadRequestException('Provisioning job has already succeeded.');
    }

    await this.prisma.saasProvisioningJob.update({
      where: { id: job.id },
      data: { status: 'QUEUED', lastError: null, nextRetryAt: new Date() },
    });

    await this.auditService.log({
      actorAccountId,
      organizationId: orgId,
      action: 'SAAS_ORG_PROVISIONING_RETRY_REQUESTED',
      resourceType: 'SAAS_PROVISIONING_JOB',
      resourceId: job.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.runOrganizationProvisioning(orgId, {
      actorAccountId,
      jobIdFilter: job.id,
    });
  }
}
