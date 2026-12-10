import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    userId: string | null,
    action: string,
    targetType: string,
    targetId: string,
    oldValue: any = null,
    newValue: any = null,
    ipAddress: string | null = null,
    signature: { signedBy?: string; signedAt?: Date } | null = null,
  ) {
    await this.prisma.auditLog.create({
      data: {
        userId: userId || undefined,
        action,
        targetType,
        targetId,
        oldValue: oldValue ? JSON.stringify(oldValue) : undefined,
        newValue: newValue ? JSON.stringify(newValue) : undefined,
        ipAddress: ipAddress || undefined,
        signedBy: signature?.signedBy || undefined,
        signedAt: signature?.signedAt || undefined,
      },
    });
  }

  async getLogs(options: {
    targetType?: string;
    targetId?: string;
    action?: string;
    limit?: number;
    skip?: number;
  }) {
    const { targetType, targetId, action } = options;
    const limit = Math.min(options.limit ?? 50, 200);
    const skip = options.skip ?? 0;

    const where: any = {};
    if (targetType) where.targetType = targetType;
    if (targetId) where.targetId = targetId;
    if (action) where.action = action;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip,
        include: { user: { select: { username: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, limit, skip };
  }
}
