import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

/**
 * Strictly separates SaaS Platform Administration (`isPlatformSuperAdmin === true`)
 * from customer-side organization OWNER/ADMIN memberships.
 */
@Injectable()
export class SaasPlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const saasUser = req.saasUser;
    if (!saasUser?.accountId) {
      throw new UnauthorizedException('Authentication required.');
    }
    if (saasUser.isPlatformSuperAdmin !== true) {
      throw new ForbiddenException(
        'SaaS Platform Super Admin privileges are required for this operation.',
      );
    }
    return true;
  }
}

