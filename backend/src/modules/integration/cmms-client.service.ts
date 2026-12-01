import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { IntegrationConfigService } from './integration.config';
import {
  INTEGRATION_HEADERS,
  signIntegrationRequest,
} from './integration-security.util';

export interface HttpCallOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  correlationId?: string;
  timeoutMs?: number;
}

/** Resilient HTTP client for communicating with the CMMS + IoT service. */
@Injectable()
export class CmmsClientService {
  private readonly logger = new Logger(CmmsClientService.name);

  constructor(private readonly config: IntegrationConfigService) {}

  async request<T = any>(options: HttpCallOptions): Promise<T> {
    if (!this.config.enabled) {
      throw new ServiceUnavailableException('CMMS integration is disabled.');
    }
    const secret = this.config.serviceSecret;
    if (!secret) {
      throw new ServiceUnavailableException(
        'INTEGRATION_SERVICE_SECRET is not configured.',
      );
    }

    const method = options.method || 'GET';
    const normalizedPath = options.path.startsWith('/')
      ? options.path
      : `/${options.path}`;
    const baseUrlObj = new URL(this.config.cmmsBaseUrl);
    const basePrefix = baseUrlObj.pathname.replace(/\/+$/, '');
    const fullSignedPath = `${basePrefix}${normalizedPath}`;
    const url = `${baseUrlObj.origin}${fullSignedPath}`;
    const correlationId = options.correlationId || crypto.randomUUID();
    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs;
    const maxRetries = method === 'GET' ? this.config.maxRetries : 0;

    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const timestamp = String(Date.now());
      const signature = signIntegrationRequest({
        secret,
        timestamp,
        method,
        path: fullSignedPath,
        body: options.body,
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            [INTEGRATION_HEADERS.SERVICE]: 'gmark-erp',
            [INTEGRATION_HEADERS.TIMESTAMP]: timestamp,
            [INTEGRATION_HEADERS.SIGNATURE]: signature,
            [INTEGRATION_HEADERS.CORRELATION_ID]: correlationId,
          },
          body:
            options.body !== undefined && method !== 'GET'
              ? JSON.stringify(options.body)
              : undefined,
          signal: controller.signal,
        });
        clearTimeout(timer);

        const text = await res.text();
        const parsed = text ? this.tryJson(text) : null;

        if (res.ok) {
          return parsed as T;
        }

        if (res.status >= 500 && attempt < maxRetries) {
          await this.sleep(150 * Math.pow(2, attempt));
          continue;
        }

        const msg =
          (parsed && typeof parsed === 'object' && (parsed as any).message) ||
          `CMMS service responded with status ${res.status}`;
        throw new BadGatewayException(msg);
      } catch (err: any) {
        clearTimeout(timer);
        lastError = err;
        if (err instanceof BadGatewayException) {
          throw err;
        }
        const isAbort = err?.name === 'AbortError';
        this.logger.warn(
          `CMMS request failed [${correlationId}] ${method} ${normalizedPath} (attempt ${attempt + 1}): ${isAbort ? 'timeout' : err?.message}`,
        );
        if (attempt < maxRetries) {
          await this.sleep(150 * Math.pow(2, attempt));
          continue;
        }
      }
    }

    throw new ServiceUnavailableException(
      `CMMS service unavailable: ${(lastError as any)?.message || 'request failed'}`,
    );
  }

  private tryJson(raw: string): unknown {
    try {
      return JSON.parse(raw);
    } catch {
      return { raw };
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
