import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SaasProductCode } from '@prisma/client';
import { ServiceAuthGuard } from '../integration/service-auth.guard';
import {
  SaasCurrentUser,
  SaasPublic,
  SaasRateLimit,
} from './decorators/saas-auth.decorators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasRateLimitGuard } from './guards/saas-rate-limit.guard';
import { SaasAuditService } from './saas-audit.service';
import { SaasAuthService } from './saas-auth.service';
import { evaluateSubscriptionAccess } from './saas-constants';
import { SaasProvisioningService } from './saas-provisioning.service';
import { SaasSubscriptionsService } from './saas-subscriptions.service';
import {
  SaasExchangeErpDto,
  SaasForgotPasswordDto,
  SaasInternalMintErpLaunchDto,
  SaasInternalUpdateProductsDto,
  SaasInternalVerifyCredentialsDto,
  SaasInternalVerifyLaunchDto,
  SaasLaunchTokenDto,
  SaasLoginDto,
  SaasRefreshTokenDto,
  SaasRegisterDto,
  SaasResendVerificationDto,
  SaasResetPasswordDto,
  SaasSwitchOrgDto,
  SaasVerifyEmailDto,
} from './dto/saas-phase3.dto';

@ApiTags('SaaS Control-Plane Authentication & Product Launch')
@Controller('saas/auth')
@UseGuards(SaasRateLimitGuard, SaasJwtAuthGuard)
export class SaasAuthController {
  constructor(
    private readonly authService: SaasAuthService,
    private readonly prisma: PrismaService,
    private readonly provisioningService: SaasProvisioningService,
    private readonly auditService: SaasAuditService,
  ) {}

  private extractMeta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'register', limit: 15, windowSeconds: 60 })
  @Post('register')
  @ApiOperation({ summary: 'Register SaaS account by email & password (phone optional)' })
  register(@Body() dto: SaasRegisterDto, @Req() req: any) {
    return this.authService.register(dto, this.extractMeta(req));
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'verify_email', limit: 20, windowSeconds: 60 })
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify account email via time-limited SHA-256 hashed token' })
  verifyEmail(@Body() dto: SaasVerifyEmailDto, @Req() req: any) {
    return this.authService.verifyEmail(dto, this.extractMeta(req));
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'resend_verify', limit: 5, windowSeconds: 60 })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request new verification token without leaking account existence' })
  resendVerification(@Body() dto: SaasResendVerificationDto) {
    return this.authService.resendVerification(dto);
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'login', limit: 20, windowSeconds: 60 })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with SaaS email and password' })
  login(@Body() dto: SaasLoginDto, @Req() req: any) {
    return this.authService.login(dto, this.extractMeta(req));
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'refresh', limit: 30, windowSeconds: 60 })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate SaaS access & refresh tokens' })
  refresh(@Body() dto: SaasRefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke active SaaS session' })
  logout(@SaasCurrentUser() user: any, @Req() req: any) {
    return this.authService.logout(user.sessionId, user.accountId, this.extractMeta(req));
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'forgot_pw', limit: 10, windowSeconds: 60 })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate password reset flow' })
  forgotPassword(@Body() dto: SaasForgotPasswordDto, @Req() req: any) {
    return this.authService.forgotPassword(dto, this.extractMeta(req));
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'reset_pw', limit: 10, windowSeconds: 60 })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete password reset and revoke existing sessions' })
  resetPassword(@Body() dto: SaasResetPasswordDto, @Req() req: any) {
    return this.authService.resetPassword(dto, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Post('switch-org')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Switch active organization context after verifying membership' })
  switchOrg(
    @SaasCurrentUser() user: any,
    @Body() dto: SaasSwitchOrgDto,
    @Req() req: any,
  ) {
    return this.authService.switchOrganization(user, dto, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Return authenticated SaaS account profile & organization memberships' })
  getMe(@SaasCurrentUser() user: any) {
    return this.authService.getMe(user.accountId, user.activeOrganizationId);
  }

  @ApiBearerAuth()
  @Post('launch-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Mint short-lived, single-audience HMAC product launch token after server-side entitlement & provisioning verification',
  })
  async createLaunchToken(
    @SaasCurrentUser() user: any,
    @Body() dto: SaasLaunchTokenDto,
    @Req() req: any,
  ) {
    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: dto.organizationId,
          accountId: user.accountId,
        },
      },
      include: {
        organization: {
          include: {
            entitlements: true,
            subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('Active organization membership is required.');
    }

    const sub = membership.organization.subscriptions[0] || null;
    const accessEval = sub ? evaluateSubscriptionAccess(sub) : { accessAllowed: false };
    const entitledProducts = membership.organization.entitlements
      .filter((e) => e.isEnabled && accessEval.accessAllowed)
      .map((e) => e.productCode as SaasProductCode);

    if (!entitledProducts.includes(dto.targetProduct)) {
      throw new ForbiddenException({
        code: 'SAAS_PRODUCT_NOT_ENTITLED',
        targetProduct: dto.targetProduct,
        organizationId: dto.organizationId,
        message: `Access denied: ${dto.targetProduct} is not active on ${membership.organization.name}.`,
      });
    }

    const provisioned =
      await this.provisioningService.ensureProductProvisionedForLaunch({
        organizationId: dto.organizationId,
        targetProduct: dto.targetProduct,
        accountId: user.accountId,
      });

    const signed = this.authService.signProductLaunchAssertion({
      accountId: user.accountId,
      email: user.email,
      fullName: user.fullName,
      saasOrganizationId: dto.organizationId,
      organizationName: membership.organization.name,
      targetProduct: dto.targetProduct,
      orgRole: membership.role,
      entitledProducts,
      externalTenantId: provisioned.externalTenantId,
      externalUserId: provisioned.externalUserId,
      registrationId: provisioned.registrationId,
    });

    const meta = this.extractMeta(req);
    await this.auditService.log({
      actorAccountId: user.accountId,
      organizationId: dto.organizationId,
      action: 'SAAS_PRODUCT_LAUNCH_TOKEN_ISSUED',
      resourceType: 'SAAS_PRODUCT',
      resourceId: dto.targetProduct,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        audience: signed.audience,
        externalTenantId: provisioned.externalTenantId,
      },
    });

    const launchPath =
      dto.targetProduct === 'ERP'
        ? '/seller/reports'
        : dto.targetProduct === 'CMMS'
          ? '/dashboard'
          : '/devices';

    return {
      ...signed,
      targetProduct: dto.targetProduct,
      organizationId: dto.organizationId,
      launchPath,
    };
  }

  @SaasPublic()
  @SaasRateLimit({ keyPrefix: 'exchange_erp', limit: 30, windowSeconds: 60 })
  @Post('exchange-erp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Exchange single-audience gmark-erp launch assertion into a scoped ERP session & JWT',
  })
  exchangeErp(@Body() dto: SaasExchangeErpDto, @Req() req: any) {
    return this.authService.exchangeLaunchTokenForErpSession(
      dto.launchToken,
      this.extractMeta(req),
    );
  }
}

@ApiTags('SaaS Internal Service Contracts')
@Controller('saas/internal')
@UseGuards(ServiceAuthGuard)
export class SaasInternalController {
  constructor(
    private readonly authService: SaasAuthService,
    private readonly prisma: PrismaService,
    private readonly subscriptionsService: SaasSubscriptionsService,
    private readonly provisioningService: SaasProvisioningService,
  ) {}

  private async resolveActorForInternalOrg(params: {
    saasOrganizationId: string;
    actorEmail: string;
    erpUserId?: number;
    allowTenantMemberFallback?: boolean;
  }) {
    const email = params.actorEmail.trim().toLowerCase();
    let account = await this.prisma.saasAccount.findUnique({ where: { email } });

    if (!account) {
      // Recover base owner email when CMMS synthesized a scoped alias `<local>+<orgSlug>@<domain>`
      const shortSlug = params.saasOrganizationId
        .replace(/-/g, '')
        .slice(0, 8)
        .toLowerCase();
      const escapedSlug = shortSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const aliasMatch = email.match(new RegExp(`^(.+)\\+${escapedSlug}@([^@]+)$`, 'i'));
      if (aliasMatch) {
        const baseEmail = `${aliasMatch[1]}@${aliasMatch[2]}`.toLowerCase();
        account = await this.prisma.saasAccount.findUnique({
          where: { email: baseEmail },
        });
      }
    }

    let targetErpUserId: number | null = null;
    if (!account || params.erpUserId) {
      const erpBinding =
        await this.prisma.saasOrganizationServiceBinding.findUnique({
          where: {
            organizationId_service: {
              organizationId: params.saasOrganizationId,
              service: 'ERP_SERVICE',
            },
          },
        });
      if (erpBinding?.externalTenantId) {
        const erpUser = params.erpUserId
          ? await this.prisma.user.findUnique({
              where: { id: Number(params.erpUserId) },
              include: { saasAccount: true },
            })
          : await this.prisma.user.findFirst({
              where: {
                email: { equals: email, mode: 'insensitive' },
                OR: [
                  { id: erpBinding.externalTenantId },
                  { adminId: erpBinding.externalTenantId },
                ],
              },
              include: { saasAccount: true },
            });

        const belongsToOrgTenant = Boolean(
          erpUser &&
            !erpUser.isBlocked &&
            erpUser.status !== 'INACTIVE' &&
            (erpUser.id === erpBinding.externalTenantId ||
              erpUser.adminId === erpBinding.externalTenantId),
        );

        if (belongsToOrgTenant && erpUser) {
          targetErpUserId = erpUser.id;
          if (!account && erpUser.saasAccount) {
            account = erpUser.saasAccount;
          }
          if (!account && params.allowTenantMemberFallback) {
            const ownerMembership =
              await this.prisma.saasOrganizationMembership.findFirst({
                where: {
                  organizationId: params.saasOrganizationId,
                  status: 'ACTIVE',
                  role: { in: ['OWNER', 'ADMIN'] },
                  account: { status: 'ACTIVE' },
                },
                include: { account: true },
                orderBy: { createdAt: 'asc' },
              });
            if (ownerMembership) {
              account = ownerMembership.account;
            }
          }
        }
      }
    }

    if (!account || account.status !== 'ACTIVE') {
      throw new ForbiddenException('Active SaaS account is required.');
    }

    return { account, targetErpUserId };
  }

  @Post('verify-launch-token')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-integration-service', required: true })
  @ApiHeader({ name: 'x-integration-timestamp', required: true })
  @ApiHeader({ name: 'x-integration-signature', required: true })
  @ApiOperation({
    summary:
      'Internal service-to-service HMAC contract verifying single-audience launch assertion and fresh entitlements',
  })
  verifyLaunchToken(@Body() dto: SaasInternalVerifyLaunchDto) {
    return this.authService.verifyLaunchAssertion(
      dto.launchToken,
      dto.expectedAudience,
    );
  }

  @Post('verify-credentials')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-integration-service', required: true })
  @ApiHeader({ name: 'x-integration-timestamp', required: true })
  @ApiHeader({ name: 'x-integration-signature', required: true })
  @ApiOperation({
    summary:
      'Internal service-to-service HMAC contract verifying unified SaaS email/password credentials and CMMS/IoT entitlements',
  })
  verifyCredentials(@Body() dto: SaasInternalVerifyCredentialsDto) {
    return this.authService.verifyDirectCredentials(dto.email, dto.password);
  }

  @Post('update-org-products')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-integration-service', required: true })
  @ApiHeader({ name: 'x-integration-timestamp', required: true })
  @ApiHeader({ name: 'x-integration-signature', required: true })
  @ApiOperation({
    summary:
      'Internal service-to-service HMAC contract: update organization products via authorized SaaS membership',
  })
  async updateOrgProducts(
    @Body() dto: SaasInternalUpdateProductsDto,
    @Req() req: any,
  ) {
    const { account } = await this.resolveActorForInternalOrg({
      saasOrganizationId: dto.saasOrganizationId,
      actorEmail: dto.actorEmail,
      erpUserId: dto.erpUserId,
      allowTenantMemberFallback: false,
    });

    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: dto.saasOrganizationId,
          accountId: account.id,
        },
      },
    });
    if (
      !membership ||
      membership.status !== 'ACTIVE' ||
      !['OWNER', 'ADMIN', 'BILLING_MANAGER'].includes(membership.role)
    ) {
      throw new ForbiddenException(
        'Only organization Owners, Admins, or Billing Managers can update product preferences.',
      );
    }

    const addProducts = dto.addProducts || [];
    const removeProducts = dto.removeProducts || [];
    if (addProducts.length === 0 && removeProducts.length === 0) {
      throw new BadRequestException('Provide addProducts or removeProducts.');
    }

    const meta = {
      ipAddress:
        (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
      userAgent: req.headers['user-agent'],
    };

    let status = 'UPDATED';
    if (addProducts.length > 0) {
      const up = await this.subscriptionsService.upgradeProducts(
        dto.saasOrganizationId,
        account.id,
        { addProducts, confirmTrialUpgrade: true },
        meta,
      );
      if (
        up?.status === 'CHECKOUT_REQUIRED_FOR_UPGRADE' ||
        up?.status === 'UPGRADE_CHECKOUT_REQUIRED'
      ) {
        return { status: 'UPGRADE_CHECKOUT_REQUIRED', ...up };
      }
      status = up?.status || status;
    }

    if (removeProducts.length > 0) {
      const down = await this.subscriptionsService.downgradeProducts(
        dto.saasOrganizationId,
        account.id,
        {
          removeProducts,
          reason: 'Updated via CMMS/IoT System Preferences',
        },
        meta,
      );
      status = down?.status || status;
    }

    const [entitlements, latestSub] = await Promise.all([
      this.prisma.saasOrganizationEntitlement.findMany({
        where: { organizationId: dto.saasOrganizationId },
      }),
      this.prisma.saasOrganizationSubscription.findFirst({
        where: { organizationId: dto.saasOrganizationId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const accessEval = latestSub
      ? evaluateSubscriptionAccess(latestSub)
      : { accessAllowed: false, effectiveAccessStatus: 'EXPIRED' };
    const findEnt = (code: SaasProductCode) =>
      entitlements.find((e) => e.productCode === code);
    const erpEnabled = Boolean(accessEval.accessAllowed && findEnt('ERP')?.isEnabled);
    const cmmsEnabled = Boolean(accessEval.accessAllowed && findEnt('CMMS')?.isEnabled);
    const iotEnabled = Boolean(accessEval.accessAllowed && findEnt('IOT_SCADA')?.isEnabled);

    return {
      status,
      saasOrganizationId: dto.saasOrganizationId,
      entitlements: {
        subscriptionStatus: accessEval.effectiveAccessStatus,
        erpEnabled,
        cmmsEnabled,
        iotEnabled,
        effectiveModules: Array.from(
          new Set([
            ...(erpEnabled ? findEnt('ERP')?.effectiveModules || [] : []),
            ...(cmmsEnabled ? findEnt('CMMS')?.effectiveModules || [] : []),
            ...(iotEnabled ? findEnt('IOT_SCADA')?.effectiveModules || [] : []),
          ]),
        ),
      },
    };
  }

  @Post('mint-erp-launch')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'x-integration-service', required: true })
  @ApiHeader({ name: 'x-integration-timestamp', required: true })
  @ApiHeader({ name: 'x-integration-signature', required: true })
  @ApiOperation({
    summary:
      'Internal service-to-service HMAC contract: mint short-lived ERP launch token for authorized CMMS/IoT SaaS member',
  })
  async mintErpLaunch(@Body() dto: SaasInternalMintErpLaunchDto) {
    const { account, targetErpUserId } = await this.resolveActorForInternalOrg({
      saasOrganizationId: dto.saasOrganizationId,
      actorEmail: dto.actorEmail,
      erpUserId: dto.erpUserId,
      allowTenantMemberFallback: true,
    });

    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: dto.saasOrganizationId,
          accountId: account.id,
        },
      },
      include: {
        organization: {
          include: {
            entitlements: true,
            subscriptions: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    });
    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('Active organization membership is required.');
    }

    const sub = membership.organization.subscriptions[0] || null;
    const accessEval = sub ? evaluateSubscriptionAccess(sub) : { accessAllowed: false };
    const entitledProducts = membership.organization.entitlements
      .filter((e) => e.isEnabled && accessEval.accessAllowed)
      .map((e) => e.productCode as SaasProductCode);

    if (!entitledProducts.includes('ERP')) {
      throw new ForbiddenException(
        'Enable ERP in System Preferences before launching ERP Workspace.',
      );
    }

    const provisioned =
      await this.provisioningService.ensureProductProvisionedForLaunch({
        organizationId: dto.saasOrganizationId,
        targetProduct: 'ERP',
        accountId: account.id,
      });

    const signed = this.authService.signProductLaunchAssertion({
      accountId: account.id,
      email: account.email,
      fullName: account.fullName,
      saasOrganizationId: dto.saasOrganizationId,
      organizationName: membership.organization.name,
      targetProduct: 'ERP',
      orgRole: membership.role,
      entitledProducts,
      externalTenantId: provisioned.externalTenantId,
      externalUserId: targetErpUserId ?? provisioned.externalUserId,
      registrationId: provisioned.registrationId,
    });

    return {
      ...signed,
      targetProduct: 'ERP',
      organizationId: dto.saasOrganizationId,
      launchPath: '/seller/dashboard',
    };
  }
}
