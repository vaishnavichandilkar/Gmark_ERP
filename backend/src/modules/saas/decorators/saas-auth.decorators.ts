import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { SaasMembershipRole } from '@prisma/client';

export const SAAS_PUBLIC_KEY = 'saas:public';
export const SAAS_ORG_ROLES_KEY = 'saas:org_roles';
export const SAAS_PLATFORM_ADMIN_KEY = 'saas:platform_admin';
export const SAAS_RATE_LIMIT_KEY = 'saas:rate_limit';

export interface SaasRateLimitOptions {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
}

export const SaasPublic = () => SetMetadata(SAAS_PUBLIC_KEY, true);

export const RequireOrgRoles = (...roles: SaasMembershipRole[]) =>
  SetMetadata(SAAS_ORG_ROLES_KEY, roles);

export const RequirePlatformSuperAdmin = () =>
  SetMetadata(SAAS_PLATFORM_ADMIN_KEY, true);

export const SaasRateLimit = (options: SaasRateLimitOptions) =>
  SetMetadata(SAAS_RATE_LIMIT_KEY, options);

export const SaasCurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();
    return req.saasUser;
  },
);

export const SaasCurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest();
    return req.saasOrgContext;
  },
);

