import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import * as jwt from 'jsonwebtoken';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
};

export function createUploadSignedParams(relativePath: string, secret: string, ttlSeconds = 300) {
  const cleanRel = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${cleanRel}:${exp}`)
    .digest('hex');
  return { exp, sig, query: `exp=${exp}&sig=${sig}` };
}

export function verifyUploadSignedParams(
  relativePath: string,
  expRaw: string | undefined,
  sigRaw: string | undefined,
  secret: string,
): boolean {
  if (!expRaw || !sigRaw || !secret) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const cleanRel = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${cleanRel}:${exp}`)
    .digest('hex');
  const a = Buffer.from(sigRaw.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Replaces unauthenticated static `/uploads` exposure with authenticated Bearer JWT OR
 * short-lived HMAC-signed URL verification plus strict canonical path traversal checks.
 */
export function createProtectedUploadsMiddleware(options?: {
  uploadsRoot?: string;
  jwtSecret?: string;
  uploadSigningSecret?: string;
}) {
  const uploadsRoot = path.resolve(options?.uploadsRoot || path.join(process.cwd(), 'uploads'));

  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return res.status(405).json({ message: 'Method not allowed on uploads.' });
    }

    const jwtSecret =
      options?.jwtSecret || process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'secret');
    const signSecret =
      options?.uploadSigningSecret || process.env.UPLOAD_SIGNING_SECRET || jwtSecret;

    let rawReqPath: string;
    try {
      rawReqPath = decodeURIComponent((req.path || '/').split('?')[0]);
    } catch {
      return res.status(400).json({ message: 'Malformed upload file path.' });
    }
    if (rawReqPath.includes('\0') || rawReqPath.includes('..')) {
      return res.status(403).json({ message: 'Invalid upload file path.' });
    }

    const cleanRelative = rawReqPath.replace(/^\/+/, '');
    if (!cleanRelative) {
      return res.status(403).json({ message: 'Directory listing is forbidden.' });
    }

    const authHeader = req.headers['authorization'];
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof req.query?.token === 'string'
          ? req.query.token.trim()
          : '';

    let authorized = false;
    if (bearerToken && jwtSecret) {
      try {
        jwt.verify(bearerToken, jwtSecret);
        authorized = true;
      } catch {
        // Check SaaS secret as fallback for signed-in workspace hub users
        const saasSecret = process.env.SAAS_JWT_SECRET;
        if (saasSecret) {
          try {
            jwt.verify(bearerToken, saasSecret);
            authorized = true;
          } catch {
            authorized = false;
          }
        }
      }
    }

    if (!authorized) {
      authorized = verifyUploadSignedParams(
        cleanRelative,
        typeof req.query?.exp === 'string' ? req.query.exp : undefined,
        typeof req.query?.sig === 'string' ? req.query.sig : undefined,
        signSecret,
      );
    }

    if (!authorized) {
      return res.status(401).json({
        message: 'Authentication or signed upload token required to access uploaded files.',
      });
    }

    const resolvedTarget = path.resolve(uploadsRoot, cleanRelative);
    if (
      resolvedTarget !== uploadsRoot &&
      !resolvedTarget.startsWith(`${uploadsRoot}${path.sep}`)
    ) {
      return res.status(403).json({ message: 'Path traversal blocked.' });
    }

    if (!fs.existsSync(resolvedTarget) || !fs.statSync(resolvedTarget).isFile()) {
      return res.status(404).json({ message: 'Uploaded file not found.' });
    }

    const ext = path.extname(resolvedTarget).toLowerCase();
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method === 'HEAD') {
      return res.status(200).end();
    }
    return fs.createReadStream(resolvedTarget).pipe(res);
  };
}
