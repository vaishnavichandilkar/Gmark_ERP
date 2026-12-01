import { Global, Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '../../infrastructure/prisma/prisma.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { IntegrationModule } from '../integration/integration.module';
import { SaasAuditService } from './saas-audit.service';
import { SaasAuthController, SaasInternalController } from './saas-auth.controller';
import { SaasAuthService } from './saas-auth.service';
import { SaasBillingController } from './saas-billing.controller';
import { SaasBillingService } from './saas-billing.service';
import { SaasCatalogDbService } from './saas-catalog-db.service';
import {
  SaasEntitlementEnforcementService,
  SaasErpEntitlementInterceptor,
} from './saas-entitlement.enforcement';
import { SaasJwtAuthGuard } from './guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from './guards/saas-org-member.guard';
import { SaasPlatformAdminGuard } from './guards/saas-platform-admin.guard';
import { SaasRateLimitGuard } from './guards/saas-rate-limit.guard';
import { SaasOrgsController } from './saas-orgs.controller';
import { SaasOrgsService } from './saas-orgs.service';
import { SaasProvisioningService } from './saas-provisioning.service';
import { SaasSubscriptionsController } from './saas-subscriptions.controller';
import { SaasSubscriptionsService } from './saas-subscriptions.service';
import { SaasSuperAdminController } from './saas-superadmin.controller';
import { SaasSuperAdminOpsController } from './saas-superadmin-ops.controller';
import { SaasSuperAdminService } from './saas-superadmin.service';
import { SaasController } from './saas.controller';
import { SaasService } from './saas.service';
import { PaymentProviderRegistry } from './payment/payment-provider.registry';

@Global()
@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisModule,
    IntegrationModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret:
          configService.get<string>('SAAS_JWT_SECRET') ||
          configService.get<string>('jwt.secret') ||
          'secret',
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [
    SaasController,
    SaasAuthController,
    SaasInternalController,
    SaasOrgsController,
    SaasSubscriptionsController,
    SaasBillingController,
    SaasSuperAdminController,
    SaasSuperAdminOpsController,
  ],
  providers: [
    SaasService,
    SaasAuditService,
    SaasCatalogDbService,
    PaymentProviderRegistry,
    SaasJwtAuthGuard,
    SaasOrgMemberGuard,
    SaasPlatformAdminGuard,
    SaasRateLimitGuard,
    SaasEntitlementEnforcementService,
    SaasProvisioningService,
    SaasAuthService,
    SaasOrgsService,
    SaasSubscriptionsService,
    SaasBillingService,
    SaasSuperAdminService,
    {
      provide: APP_INTERCEPTOR,
      useClass: SaasErpEntitlementInterceptor,
    },
  ],
  exports: [
    SaasService,
    SaasAuditService,
    SaasCatalogDbService,
    SaasEntitlementEnforcementService,
    SaasProvisioningService,
    SaasAuthService,
    SaasOrgsService,
    SaasSubscriptionsService,
    SaasBillingService,
    SaasSuperAdminService,
  ],
})
export class SaasModule implements OnModuleInit {
  constructor(private readonly catalogDbService: SaasCatalogDbService) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') {
      const saasJwt = process.env.SAAS_JWT_SECRET || process.env.JWT_SECRET;
      const saasRefresh =
        process.env.SAAS_JWT_REFRESH_SECRET || process.env.JWT_REFRESH_SECRET;
      if (!saasJwt || saasJwt === 'secret') {
        throw new Error('Production startup aborted: SAAS_JWT_SECRET / JWT_SECRET is missing or insecure.');
      }
      if (!saasRefresh || saasRefresh === 'refreshSecret') {
        throw new Error(
          'Production startup aborted: SAAS_JWT_REFRESH_SECRET / JWT_REFRESH_SECRET is missing or insecure.',
        );
      }
      if (process.env.SAAS_PAYMENT_PROVIDER && process.env.SAAS_PAYMENT_PROVIDER !== 'stub') {
        if (!process.env.SAAS_PAYMENT_WEBHOOK_SECRET) {
          throw new Error(
            'Production startup aborted: SAAS_PAYMENT_WEBHOOK_SECRET is required when live payment provider is configured.',
          );
        }
      }
    }
    if (process.env.SKIP_SAAS_CATALOG_SEED === 'true') {
      return;
    }
    try {
      await this.catalogDbService.ensureCatalogSeeded();
    } catch (err) {
      console.warn(
        '[SaasModule] Catalog DB seed skipped on startup:',
        (err as Error)?.message,
      );
    }
  }
}
