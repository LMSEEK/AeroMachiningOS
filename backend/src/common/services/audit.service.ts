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
      },
    });
  }

  async getLogs(targetType?: string, targetId?: string, limit = 50) {
    const where: any = {};
    if (targetType) where.targetType = targetType;
    if (targetId) where.targetId = targetId;

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
