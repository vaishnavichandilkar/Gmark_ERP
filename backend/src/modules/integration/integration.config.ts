import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Reads environment-backed configuration for ERP <-> CMMS service integration. */
@Injectable()
export class IntegrationConfigService {
  constructor(private readonly configService: ConfigService) {}

  get cmmsBaseUrl(): string {
    const raw =
      this.configService.get<string>('CMMS_BASE_URL') ||
      process.env.CMMS_BASE_URL ||
      'http://localhost:3002';
    return raw.replace(/\/+$/, '');
  }

  get serviceSecret(): string {
    return (
      this.configService.get<string>('INTEGRATION_SERVICE_SECRET') ||
      process.env.INTEGRATION_SERVICE_SECRET ||
      ''
    );
  }

  get timeoutMs(): number {
    const parsed = Number(
      this.configService.get<string>('INTEGRATION_TIMEOUT_MS') ||
        process.env.INTEGRATION_TIMEOUT_MS ||
        5000,
    );
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 5000;
  }

  get maxRetries(): number {
    const parsed = Number(
      this.configService.get<string>('INTEGRATION_MAX_RETRIES') ||
        process.env.INTEGRATION_MAX_RETRIES ||
        2,
    );
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 5) : 2;
  }

  get enabled(): boolean {
    const flag =
      this.configService.get<string>('INTEGRATION_ENABLED') ||
      process.env.INTEGRATION_ENABLED;
    if (flag === undefined) return true;
    return flag.toLowerCase() !== 'false';
  }
}

