import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface SaasAuditParams {
  actorAccountId?: string | null;
  organizationId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class SaasAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    params: SaasAuditParams,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx || this.prisma;
    return client.saasAuditLog.create({
      data: {
        actorAccountId: params.actorAccountId ?? null,
        organizationId: params.organizationId ?? null,
        action: params.action,
        resourceType: params.resourceType,
        resourceId: params.resourceId ?? null,
        ipAddress: params.ipAddress ?? null,
        userAgent: params.userAgent ?? null,
        metadata: (params.metadata || {}) as Prisma.InputJsonValue,
      },
    });
  }
}

