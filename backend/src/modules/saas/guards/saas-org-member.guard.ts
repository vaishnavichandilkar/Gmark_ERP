import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { SaasMembershipRole } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { ORG_ROLE_RANK } from '../saas-constants';
import { SAAS_ORG_ROLES_KEY } from '../decorators/saas-auth.decorators';

@Injectable()
export class SaasOrgMemberGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const saasUser = req.saasUser;
    if (!saasUser?.accountId) {
      throw new UnauthorizedException('Authenticated SaaS account required.');
    }

    // Never trust arbitrary client body/header tenant IDs over verified URL orgId or session binding
    const orgId: string | undefined =
      req.params?.orgId || saasUser.activeOrganizationId || undefined;
    if (!orgId) {
      throw new BadRequestException('Organization context (orgId) is required.');
    }

    const membership = await this.prisma.saasOrganizationMembership.findUnique({
      where: {
        organizationId_accountId: {
          organizationId: orgId,
          accountId: saasUser.accountId,
        },
      },
      include: {
        organization: true,
      },
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Access denied: you do not have active membership in this organization.',
      );
    }

    if (membership.organization.status === 'ARCHIVED') {
      throw new ForbiddenException('This organization has been archived.');
    }

    const requiredRoles =
      this.reflector.getAllAndOverride<SaasMembershipRole[] | undefined>(
        SAAS_ORG_ROLES_KEY,
        [context.getHandler(), context.getClass()],
      ) || [];

    if (requiredRoles.length > 0) {
      const callerRank = ORG_ROLE_RANK[membership.role] || 0;
      const minRequired = Math.min(...requiredRoles.map((r) => ORG_ROLE_RANK[r] || 999));
      const directMatch = requiredRoles.includes(membership.role);
      if (!directMatch && callerRank < minRequired) {
        throw new ForbiddenException(
          `Insufficient organization role. Requires one of: ${requiredRoles.join(', ')}.`,
        );
      }
    }

    req.saasOrgContext = {
      organizationId: membership.organizationId,
      organization: membership.organization,
      membership,
      role: membership.role,
    };

    return true;
  }
}

