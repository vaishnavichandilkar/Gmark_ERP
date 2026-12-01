import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../../../infrastructure/redis/redis.service';
import {
  SAAS_RATE_LIMIT_KEY,
  SaasRateLimitOptions,
} from '../decorators/saas-auth.decorators';

@Injectable()
export class SaasRateLimitGuard implements CanActivate {
  private readonly memoryCounters = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.DISABLE_SAAS_RATE_LIMIT === 'true'
    ) {
      return true;
    }

    const opts = this.reflector.getAllAndOverride<SaasRateLimitOptions | undefined>(
      SAAS_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!opts) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      'unknown';
    const key = `saas:rl:${opts.keyPrefix}:${ip}`;

    const client = this.redisService?.getClient?.();
    if (client && client.status === 'ready') {
      try {
        const count = await client.incr(key);
        if (count === 1) {
          await client.expire(key, opts.windowSeconds);
        }
        if (count > opts.limit) {
          throw new HttpException(
            'Rate limit exceeded. Please try again shortly.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        return true;
      } catch (err) {
        if (err instanceof HttpException) throw err;
        // Fallback to in-memory limiter if Redis errors mid-request
      }
    }

    const now = Date.now();
    if (this.memoryCounters.size > 5000) {
      this.memoryCounters.clear();
    }
    const existing = this.memoryCounters.get(key);
    if (!existing || existing.resetAt <= now) {
      this.memoryCounters.set(key, {
        count: 1,
        resetAt: now + opts.windowSeconds * 1000,
      });
      return true;
    }

    existing.count += 1;
    if (existing.count > opts.limit) {
      throw new HttpException(
        'Rate limit exceeded. Please try again shortly.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}

