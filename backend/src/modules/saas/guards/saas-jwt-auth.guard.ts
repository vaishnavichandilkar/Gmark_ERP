import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SAAS_PUBLIC_KEY } from '../decorators/saas-auth.decorators';

export interface SaasAccessJwtPayload {
  tokenType: 'SAAS_ACCESS';
  sub: string;
  email: string;
  jti: string;
  sessionId: string;
  activeOrganizationId: string | null;
  isPlatformSuperAdmin: boolean;
  tokenVersion: number;
}

@Injectable()
export class SaasJwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(SAAS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('SaaS authentication token is required.');
    }

    const token = authHeader.slice(7).trim();
    const secret =
      this.configService.get<string>('SAAS_JWT_SECRET') ||
      this.configService.get<string>('jwt.secret') ||
      process.env.JWT_SECRET;

    let payload: SaasAccessJwtPayload;
    try {
      payload = this.jwtService.verify<SaasAccessJwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException('Invalid or expired SaaS access token.');
    }

    if (payload.tokenType !== 'SAAS_ACCESS' || !payload.sub || !payload.jti) {
      throw new UnauthorizedException('Invalid SaaS token type.');
    }

    const session = await this.prisma.saasSession.findUnique({
      where: { jti: payload.jti },
      include: {
        account: {
          select: {
            id: true,
            email: true,
            fullName: true,
            status: true,
            emailVerified: true,
            isPlatformSuperAdmin: true,
            tokenVersion: true,
            canonicalIdentityId: true,
            erpUserId: true,
          },
        },
      },
    });

    if (!session || session.isRevoked || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('SaaS session has expired or been revoked.');
    }

    if (
      !session.account ||
      session.account.status !== 'ACTIVE' ||
      session.account.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedException('SaaS account is inactive or credentials were reset.');
    }

    req.saasUser = {
      accountId: session.account.id,
      email: session.account.email,
      fullName: session.account.fullName,
      emailVerified: session.account.emailVerified,
      isPlatformSuperAdmin: session.account.isPlatformSuperAdmin,
      canonicalIdentityId: session.account.canonicalIdentityId,
      erpUserId: session.account.erpUserId,
      sessionId: session.id,
      jti: session.jti,
      activeOrganizationId: session.activeOrganizationId || payload.activeOrganizationId || null,
    };

    return true;
  }
}

