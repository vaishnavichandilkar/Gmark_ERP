import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import type { SaasMembershipRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SaasAuditService } from './saas-audit.service';
import { SAAS_MAIL_DISPATCHER, SaasMailDispatcher } from './saas-auth.service';
import {
  evaluateSubscriptionAccess,
  normalizeEmail,
  ORG_ROLE_RANK,
  resolveEffectiveModulesForProduct,
  sha256Hex,
  slugifyOrgName,
} from './saas-constants';
import {
  CreateOrganizationDto,
  InviteMemberDto,
  SaasUpdateProductAccessDto,
  UpdateMemberRoleDto,
} from './dto/saas-phase3.dto';
import { SaasProvisioningService } from './saas-provisioning.service';

@Injectable()
export class SaasOrgsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: SaasAuditService,
    @Optional()
    private readonly provisioningService?: SaasProvisioningService,
    @Optional()
    @Inject(SAAS_MAIL_DISPATCHER)
    private readonly mailDispatcher?: SaasMailDispatcher,
  ) {}

  async listUserOrganizations(accountId: string) {
    const memberships = await this.prisma.saasOrganizationMembership.findMany({
      where: { accountId, status: 'ACTIVE' },
      include: {
        organization: {
          include: {
            entitlements: {
              select: {
                productCode: true,
                status: true,
                isEnabled: true,
                maxSeats: true,
                maxDevices: true,
                maxFacilities: true,
              },
            },
          },
        },
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });

    return {
      organizations: memberships.map((m) => ({
        organizationId: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        gstin: m.organization.gstin,
        status: m.organization.status,
        role: m.role,
        isDefault: m.isDefault,
        entitlements: m.organization.entitlements,
      })),
    };
  }

  async createOrganization(
    accountId: string,
    dto: CreateOrganizationDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const account = await this.prisma.saasAccount.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundException('SaaS account not found.');

    if (dto.gstin) {
      const existsGst = await this.prisma.saasOrganization.findUnique({
        where: { gstin: dto.gstin.toUpperCase() },
      });
      if (existsGst) {
        throw new ConflictException('An organization with this GSTIN already exists.');
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const priorCount = await tx.saasOrganizationMembership.count({
        where: { accountId, status: 'ACTIVE' },
      });

      const organization = await tx.saasOrganization.create({
        data: {
          name: dto.name.trim(),
          legalName: dto.legalName?.trim() || dto.name.trim(),
          slug: slugifyOrgName(dto.name),
          gstin: dto.gstin ? dto.gstin.trim().toUpperCase() : null,
          countryCode: dto.countryCode?.toUpperCase() || 'IN',
          timezone: dto.timezone || 'Asia/Kolkata',
          status: 'ACTIVE',
          createdByAccountId: accountId,
        },
      });

      const membership = await tx.saasOrganizationMembership.create({
        data: {
          organizationId: organization.id,
          accountId,
          role: 'OWNER',
          status: 'ACTIVE',
          isDefault: priorCount === 0,
        },
      });

      await tx.saasBillingCustomer.create({
        data: {
          organizationId: organization.id,
          legalBillingName: organization.legalName || organization.name,
          billingEmail: account.email,
          gstin: organization.gstin,
          providerCode: 'none',
        },
      });

      await this.auditService.log(
        {
          actorAccountId: accountId,
          organizationId: organization.id,
          action: 'SAAS_ORG_CREATED',
          resourceType: 'SAAS_ORGANIZATION',
          resourceId: organization.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return { organization, membership };
    });

    return result;
  }

  async getOrganizationDetail(orgId: string) {
    const organization = await this.prisma.saasOrganization.findUnique({
      where: { id: orgId },
      include: {
        serviceBindings: true,
        entitlements: { orderBy: { productCode: 'asc' } },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { items: true },
        },
        _count: { select: { memberships: true } },
      },
    });
    if (!organization) throw new NotFoundException('Organization not found.');
    return { organization };
  }

  async listMembers(orgId: string) {
    const [members, invitations] = await Promise.all([
      this.prisma.saasOrganizationMembership.findMany({
        where: { organizationId: orgId },
        include: {
          account: {
            select: { id: true, email: true, fullName: true, emailVerified: true, status: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.saasOrganizationInvitation.findMany({
        where: { organizationId: orgId, status: 'PENDING' },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { members, pendingInvitations: invitations };
  }

  async inviteMember(
    orgId: string,
    actor: { accountId: string; role: SaasMembershipRole; orgName: string },
    dto: InviteMemberDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    if (ORG_ROLE_RANK[dto.role] > ORG_ROLE_RANK[actor.role]) {
      throw new ForbiddenException(
        'Cannot invite a member with a role higher than your own role.',
      );
    }

    const email = normalizeEmail(dto.email);
    const existingAccount = await this.prisma.saasAccount.findUnique({ where: { email } });
    if (existingAccount) {
      const existingMember = await this.prisma.saasOrganizationMembership.findUnique({
        where: {
          organizationId_accountId: {
            organizationId: orgId,
            accountId: existingAccount.id,
          },
        },
      });
      if (existingMember && existingMember.status === 'ACTIVE') {
        throw new ConflictException('User is already an active member of this organization.');
      }
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invitation = await this.prisma.$transaction(async (tx) => {
      await tx.saasOrganizationInvitation.updateMany({
        where: { organizationId: orgId, email, status: 'PENDING' },
        data: { status: 'REVOKED' },
      });

      const created = await tx.saasOrganizationInvitation.create({
        data: {
          organizationId: orgId,
          email,
          role: dto.role,
          tokenHash: sha256Hex(rawToken),
          invitedById: actor.accountId,
          status: 'PENDING',
          expiresAt,
        },
      });

      await this.auditService.log(
        {
          actorAccountId: actor.accountId,
          organizationId: orgId,
          action: 'SAAS_MEMBER_INVITED',
          resourceType: 'SAAS_INVITATION',
          resourceId: created.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { invitedEmail: email, role: dto.role },
        },
        tx,
      );

      return created;
    });

    if (this.mailDispatcher?.sendOrganizationInviteEmail) {
      await this.mailDispatcher.sendOrganizationInviteEmail({
        email,
        organizationName: actor.orgName,
        role: dto.role,
        token: rawToken,
        expiresAt,
      });
    }

    return {
      invitation: {
        id: invitation.id,
        organizationId: invitation.organizationId,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
      },
      deliveryStatus: this.mailDispatcher?.sendOrganizationInviteEmail
        ? 'INVITATION_EMAIL_DISPATCHED'
        : 'EMAIL_TRANSPORT_NOT_CONFIGURED',
    };
  }

  async acceptInvitation(
    accountId: string,
    token: string,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const account = await this.prisma.saasAccount.findUnique({ where: { id: accountId } });
    if (!account) throw new NotFoundException('Authenticated account not found.');

    const invitation = await this.prisma.saasOrganizationInvitation.findUnique({
      where: { tokenHash: sha256Hex(token.trim()) },
      include: { organization: true },
    });
    if (!invitation || invitation.status !== 'PENDING') {
      throw new BadRequestException('Invalid or already used invitation token.');
    }
    if (invitation.expiresAt.getTime() <= Date.now()) {
      await this.prisma.saasOrganizationInvitation.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });
      throw new BadRequestException('Invitation has expired.');
    }

    if (normalizeEmail(account.email) !== normalizeEmail(invitation.email)) {
      throw new ForbiddenException(
        'Invitation email does not match your signed-in SaaS account.',
      );
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      const m = await tx.saasOrganizationMembership.upsert({
        where: {
          organizationId_accountId: {
            organizationId: invitation.organizationId,
            accountId,
          },
        },
        update: {
          role: invitation.role,
          status: 'ACTIVE',
        },
        create: {
          organizationId: invitation.organizationId,
          accountId,
          role: invitation.role,
          status: 'ACTIVE',
          isDefault: false,
        },
      });

      await tx.saasOrganizationInvitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });

      await this.auditService.log(
        {
          actorAccountId: accountId,
          organizationId: invitation.organizationId,
          action: 'SAAS_INVITATION_ACCEPTED',
          resourceType: 'SAAS_ORGANIZATION_MEMBERSHIP',
          resourceId: m.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { role: m.role },
        },
        tx,
      );

      return m;
    });

    return {
      accepted: true,
      organization: {
        id: invitation.organization.id,
        name: invitation.organization.name,
        slug: invitation.organization.slug,
      },
      membershipRole: membership.role,
    };
  }

  async updateMemberRole(
    orgId: string,
    memberId: string,
    actor: { accountId: string; role: SaasMembershipRole },
    dto: UpdateMemberRoleDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const target = await this.prisma.saasOrganizationMembership.findFirst({
      where: { id: memberId, organizationId: orgId },
    });
    if (!target) throw new NotFoundException('Membership record not found.');

    if (ORG_ROLE_RANK[target.role] > ORG_ROLE_RANK[actor.role]) {
      throw new ForbiddenException('Cannot modify a member with a higher role than yours.');
    }
    if (ORG_ROLE_RANK[dto.role] > ORG_ROLE_RANK[actor.role]) {
      throw new ForbiddenException('Cannot assign a role higher than your own role.');
    }

    if (target.role === 'OWNER' && dto.role !== 'OWNER') {
      const ownerCount = await this.prisma.saasOrganizationMembership.count({
        where: { organizationId: orgId, role: 'OWNER', status: 'ACTIVE' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException(
          'Organization must retain at least one active OWNER.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const m = await tx.saasOrganizationMembership.update({
        where: { id: target.id },
        data: { role: dto.role },
      });
      await this.auditService.log(
        {
          actorAccountId: actor.accountId,
          organizationId: orgId,
          action: 'SAAS_MEMBER_ROLE_UPDATED',
          resourceType: 'SAAS_ORGANIZATION_MEMBERSHIP',
          resourceId: target.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { fromRole: target.role, toRole: dto.role },
        },
        tx,
      );
      return m;
    });

    return { membership: updated };
  }

  async removeMember(
    orgId: string,
    memberId: string,
    actor: { accountId: string; role: SaasMembershipRole },
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const target = await this.prisma.saasOrganizationMembership.findFirst({
      where: { id: memberId, organizationId: orgId },
    });
    if (!target) throw new NotFoundException('Membership record not found.');

    if (ORG_ROLE_RANK[target.role] > ORG_ROLE_RANK[actor.role]) {
      throw new ForbiddenException('Cannot remove a member with a higher role than yours.');
    }

    if (target.role === 'OWNER') {
      const ownerCount = await this.prisma.saasOrganizationMembership.count({
        where: { organizationId: orgId, role: 'OWNER', status: 'ACTIVE' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('Cannot remove the last active OWNER of the organization.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.saasOrganizationMembership.update({
        where: { id: target.id },
        data: { status: 'REVOKED' },
      });
      await this.auditService.log(
        {
          actorAccountId: actor.accountId,
          organizationId: orgId,
          action: 'SAAS_MEMBER_REMOVED',
          resourceType: 'SAAS_ORGANIZATION_MEMBERSHIP',
          resourceId: target.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { removedAccountId: target.accountId },
        },
        tx,
      );
    });

    return { removed: true };
  }

  async getWorkspaceDashboard(orgId: string, viewerRole: SaasMembershipRole) {
    const [org, recentInvoices, pendingInvitations, recentHistory, latestJobs, activeMembers] =
      await Promise.all([
        this.prisma.saasOrganization.findUnique({
          where: { id: orgId },
          include: {
            serviceBindings: true,
            entitlements: { orderBy: { productCode: 'asc' } },
            subscriptions: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: { items: true },
            },
            _count: { select: { memberships: { where: { status: 'ACTIVE' } } } },
          },
        }),
        this.prisma.saasInvoice.findMany({
          where: { organizationId: orgId },
          include: { lineItems: true },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
        this.prisma.saasOrganizationInvitation.findMany({
          where: { organizationId: orgId, status: 'PENDING' },
          select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.saasSubscriptionHistory.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: 'desc' },
          take: 8,
        }),
        this.prisma.saasProvisioningJob.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        this.prisma.saasOrganizationMembership.findMany({
          where: { organizationId: orgId, status: 'ACTIVE' },
          include: {
            account: { select: { id: true, email: true, fullName: true } },
          },
          orderBy: { createdAt: 'asc' },
          take: 25,
        }),
      ]);

    if (!org) throw new NotFoundException('Organization not found.');

    const subscription = org.subscriptions[0] || null;
    const accessEvaluation = subscription
      ? evaluateSubscriptionAccess(subscription)
      : {
          accessAllowed: false,
          readOnlyWarning: false,
          billingActionRequired: true,
          effectiveAccessStatus: 'EXPIRED' as const,
          reason: 'Organization does not have an active product subscription yet.',
        };

    const bindingsByService = new Map(org.serviceBindings.map((b) => [b.service, b]));
    const jobsByService = new Map<string, any>();
    for (const job of latestJobs) {
      if (!jobsByService.has(job.targetService)) {
        jobsByService.set(job.targetService, job);
      }
    }

    const serviceMap: Record<'ERP' | 'CMMS' | 'IOT_SCADA', 'ERP_SERVICE' | 'CMMS_SERVICE' | 'IOT_SERVICE'> = {
      ERP: 'ERP_SERVICE',
      CMMS: 'CMMS_SERVICE',
      IOT_SCADA: 'IOT_SERVICE',
    };

    const productCards = (['ERP', 'CMMS', 'IOT_SCADA'] as const).map((code) => {
      const ent = org.entitlements.find((e) => e.productCode === code) || null;
      const subscribed = Boolean(ent?.subscriptionId);
      const entitled = Boolean(subscribed && ent?.isEnabled && accessEvaluation.accessAllowed);
      const svcKey = serviceMap[code];
      const binding = bindingsByService.get(svcKey) || null;
      const latestJob = jobsByService.get(svcKey) || null;

      return {
        productCode: code,
        subscribed,
        isEnabled: entitled,
        status: entitled
          ? ent!.status
          : subscribed
            ? accessEvaluation.effectiveAccessStatus
            : 'NOT_SUBSCRIBED',
        modules: entitled ? ent!.effectiveModules : [],
        limits: {
          seats: ent?.maxSeats || 0,
          devices: ent?.maxDevices || 0,
          facilities: ent?.maxFacilities || 0,
        },
        provisioned: Boolean(binding && binding.bindingStatus === 'ACTIVE'),
        externalTenantId: binding?.externalTenantId || null,
        externalRegistrationId: binding?.externalRegistrationId || null,
        provisioningStatus:
          binding?.bindingStatus === 'ACTIVE'
            ? 'SUCCEEDED'
            : latestJob?.status || (entitled ? 'QUEUED' : 'NOT_PROVISIONED'),
        provisioningJobId: latestJob?.id || null,
        provisioningError: latestJob?.lastError || null,
        launchAllowed: entitled,
        upgradeEligible: !entitled,
      };
    });

    const notifications: Array<{
      id: string;
      severity: 'INFO' | 'WARNING' | 'ERROR';
      title: string;
      detail: string;
      createdAt: string;
    }> = [];

    if (subscription?.status === 'TRIAL' && subscription.trialEndsAt) {
      const daysLeft = Math.max(
        0,
        Math.ceil((subscription.trialEndsAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)),
      );
      notifications.push({
        id: `trial-${subscription.id}`,
        severity: daysLeft <= 3 ? 'WARNING' : 'INFO',
        title: `Free Trial Active (${daysLeft} days left)`,
        detail: `Ends on ${subscription.trialEndsAt.toISOString().slice(0, 10)}. Upgrade any time without losing workspace data.`,
        createdAt: subscription.trialStartsAt?.toISOString() || new Date().toISOString(),
      });
    }

    for (const job of latestJobs) {
      if (job.status === 'RETRY_SCHEDULED' || job.status === 'FAILED') {
        notifications.push({
          id: `prov-${job.id}`,
          severity: job.status === 'FAILED' ? 'ERROR' : 'WARNING',
          title: `Provisioning ${job.status === 'FAILED' ? 'Failed' : 'Retry Scheduled'} (${job.targetService})`,
          detail: job.lastError || 'Downstream service temporarily unavailable.',
          createdAt: job.updatedAt.toISOString(),
        });
      }
    }

    for (const inv of recentInvoices) {
      if (inv.status === 'OPEN') {
        notifications.push({
          id: `inv-${inv.id}`,
          severity: 'WARNING',
          title: `Invoice ${inv.invoiceNumber} awaiting payment`,
          detail: `${inv.currency} ${(inv.totalPaise / 100).toFixed(2)}`,
          createdAt: inv.createdAt.toISOString(),
        });
      }
    }

    for (const h of recentHistory.slice(0, 4)) {
      notifications.push({
        id: `hist-${h.id}`,
        severity: 'INFO',
        title: h.eventType.replace(/_/g, ' '),
        detail: h.reason || `Status transitioned to ${h.toStatus}`,
        createdAt: h.createdAt.toISOString(),
      });
    }

    return {
      organization: {
        id: org.id,
        name: org.name,
        legalName: org.legalName,
        slug: org.slug,
        gstin: org.gstin,
        countryCode: org.countryCode,
        timezone: org.timezone,
        status: org.status,
      },
      viewerRole,
      subscription,
      accessEvaluation,
      products: productCards,
      provisioningJobs: latestJobs,
      serviceBindings: org.serviceBindings,
      membersCount: org._count.memberships,
      members: activeMembers.map((m) => ({
        id: m.id,
        role: m.role,
        status: m.status,
        account: m.account,
        erpScopedUserId: m.erpScopedUserId,
        cmmsScopedUserId: m.cmmsScopedUserId,
      })),
      pendingInvitations,
      recentInvoices,
      notifications: notifications.slice(0, 12),
    };
  }

  async updateProductAccessSettings(
    orgId: string,
    actorAccountId: string,
    dto: SaasUpdateProductAccessDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const [subscription, ent] = await Promise.all([
      this.prisma.saasOrganizationSubscription.findFirst({
        where: { organizationId: orgId },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.saasOrganizationEntitlement.findUnique({
        where: {
          organizationId_productCode: {
            organizationId: orgId,
            productCode: dto.productCode,
          },
        },
      }),
    ]);

    if (!subscription || !ent || !ent.subscriptionId) {
      throw new ForbiddenException(
        `Cannot modify access for ${dto.productCode}: organization is not subscribed to this product.`,
      );
    }

    const access = evaluateSubscriptionAccess(subscription);
    if (dto.isEnabled === true && !access.accessAllowed) {
      throw new ForbiddenException(
        `Cannot enable ${dto.productCode} while subscription status is ${access.effectiveAccessStatus}.`,
      );
    }

    const allowedModules = resolveEffectiveModulesForProduct(dto.productCode, []);
    const nextModules = dto.effectiveModules
      ? dto.effectiveModules.filter((m) => allowedModules.includes(m))
      : ent.effectiveModules;

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.saasOrganizationEntitlement.update({
        where: { id: ent.id },
        data: {
          isEnabled: dto.isEnabled !== undefined ? dto.isEnabled : ent.isEnabled,
          effectiveModules: nextModules,
          version: { increment: 1 },
        },
      });
      await this.auditService.log(
        {
          actorAccountId,
          organizationId: orgId,
          action: 'SAAS_PRODUCT_ACCESS_UPDATED',
          resourceType: 'SAAS_ORGANIZATION_ENTITLEMENT',
          resourceId: next.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            productCode: dto.productCode,
            isEnabled: next.isEnabled,
            effectiveModules: next.effectiveModules,
          },
        },
        tx,
      );
      return next;
    });

    await this.provisioningService?.pushEntitlementsToCmms(orgId, actorAccountId);

    return { entitlement: updated };
  }
}

