import * as crypto from 'crypto';

export const INTEGRATION_HEADERS = {
  SERVICE: 'x-integration-service',
  TIMESTAMP: 'x-integration-timestamp',
  SIGNATURE: 'x-integration-signature',
  CORRELATION_ID: 'x-correlation-id',
} as const;

export const MAX_SIGNATURE_AGE_MS = 5 * 60 * 1000;

/** Computes SHA-256 hex digest of an HTTP request payload. */
export function hashBody(body: unknown): string {
  if (body === undefined || body === null || body === '') {
    return crypto.createHash('sha256').update('').digest('hex');
  }
  const serialized = typeof body === 'string' ? body : JSON.stringify(body);
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

/** Builds canonical HMAC-SHA256 signature for service-to-service API calls. */
export function signIntegrationRequest(params: {
  secret: string;
  timestamp: string;
  method: string;
  path: string;
  body?: unknown;
}): string {
  const payload = `${params.timestamp}.${params.method.toUpperCase()}.${params.path}.${hashBody(params.body)}`;
  return crypto.createHmac('sha256', params.secret).update(payload).digest('hex');
}

/** Performs constant-time signature validation within the allowed replay window. */
export function verifyIntegrationSignature(params: {
  secret: string;
  timestamp: string;
  signature: string;
  method: string;
  path: string;
  body?: unknown;
  nowMs?: number;
}): boolean {
  if (!params.secret || !params.timestamp || !params.signature) {
    return false;
  }

  const tsNum = Number(params.timestamp);
  const now = params.nowMs ?? Date.now();
  if (!Number.isFinite(tsNum) || Math.abs(now - tsNum) > MAX_SIGNATURE_AGE_MS) {
    return false;
  }

  const expected = signIntegrationRequest({
    secret: params.secret,
    timestamp: params.timestamp,
    method: params.method,
    path: params.path,
    body: params.body,
  });

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(params.signature, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

