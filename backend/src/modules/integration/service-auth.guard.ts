import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { IntegrationConfigService } from './integration.config';
import {
  INTEGRATION_HEADERS,
  verifyIntegrationSignature,
} from './integration-security.util';

/** Validates HMAC-SHA256 signatures on internal service-to-service endpoints. */
@Injectable()
export class ServiceAuthGuard implements CanActivate {
  constructor(private readonly config: IntegrationConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const secret = this.config.serviceSecret;
    if (!secret) {
      throw new UnauthorizedException(
        'Integration service secret is not configured.',
      );
    }

    const serviceName = String(
      req.headers?.[INTEGRATION_HEADERS.SERVICE] || '',
    );
    const timestamp = String(
      req.headers?.[INTEGRATION_HEADERS.TIMESTAMP] || '',
    );
    const signature = String(
      req.headers?.[INTEGRATION_HEADERS.SIGNATURE] || '',
    );

    if (!serviceName) {
      throw new UnauthorizedException('Missing service identifier header.');
    }

    const requestPath = req.originalUrl || req.url || '';
    const valid = verifyIntegrationSignature({
      secret,
      timestamp,
      signature,
      method: req.method || 'GET',
      path: requestPath,
      body: req.body,
    });

    if (!valid) {
      throw new UnauthorizedException('Invalid or expired service signature.');
    }

    req.serviceCaller = serviceName;
    return true;
  }
}

