import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * 供应商批准（ASL / 特殊过程）门禁：
 * 采购下单审批、采购收货、外协创建与发出前统一校验供应商是否被批准、
 * 批准范围是否覆盖物料类别或特殊过程，以及批准是否在有效期内。
 */
@Injectable()
export class SupplierApprovalService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertSupplierActive(supplierId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    if (supplier.status !== 'ACTIVE') {
      throw new BadRequestException(`供应商 ${supplier.code} 已停用，不可开展采购或外协`);
    }
    return supplier;
  }

  /** 查询有效批准：状态 ACTIVE、在有效期内、再确认未逾期、范围精确匹配或通配（*） */
  async findValidApproval(supplierId: string, approvalType: string, scopes: string[]) {
    const now = new Date();
    return this.prisma.supplierApproval.findFirst({
      where: {
        supplierId,
        approvalType,
        status: 'ACTIVE',
        scope: { in: scopes },
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
          { OR: [{ validUntil: null }, { validUntil: { gte: now } }] },
          {
            OR: [
              { nextRequalificationAt: null },
              { nextRequalificationAt: { gte: now } },
            ],
          },
        ],
      },
      orderBy: [{ validUntil: 'desc' }, { createdAt: 'desc' }],
    });
  }

  private async findAnyValidApproval(supplierId: string, approvalType: string) {
    const now = new Date();
    return this.prisma.supplierApproval.findFirst({
      where: {
        supplierId,
        approvalType,
        status: 'ACTIVE',
        AND: [
          { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
          { OR: [{ validUntil: null }, { validUntil: { gte: now } }] },
          {
            OR: [
              { nextRequalificationAt: null },
              { nextRequalificationAt: { gte: now } },
            ],
          },
        ],
      },
      orderBy: [{ validUntil: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /** 说明批准被阻断的具体原因，用于给出可读的错误信息 */
  private async explainBlockReason(supplierId: string, approvalType: string, scope: string) {
    const now = new Date();
    const candidate = await this.prisma.supplierApproval.findFirst({
      where: { supplierId, approvalType, status: 'ACTIVE', scope: { in: [scope, '*'] } },
      orderBy: { createdAt: 'desc' },
    });
    if (!candidate) return null;
    if (candidate.nextRequalificationAt && candidate.nextRequalificationAt < now) {
      return `批准 ${candidate.scope} 的再确认已逾期（应于 ${candidate.nextRequalificationAt.toISOString().slice(0, 10)} 前完成），暂停使用`;
    }
    if (candidate.validUntil && candidate.validUntil < now) {
      return `批准 ${candidate.scope} 已于 ${candidate.validUntil.toISOString().slice(0, 10)} 过期`;
    }
    if (candidate.validFrom && candidate.validFrom > now) {
      return `批准 ${candidate.scope} 尚未生效（生效日 ${candidate.validFrom.toISOString().slice(0, 10)}）`;
    }
    return null;
  }

  /** 采购物料类别必须被 ASL 覆盖 */
  async assertMaterialApproved(supplierId: string, materialType: string) {
    const supplier = await this.assertSupplierActive(supplierId);
    const approval = await this.findValidApproval(supplierId, 'ASL', [materialType, '*']);
    if (!approval) {
      throw new BadRequestException(
        `供应商 ${supplier.code} 未列入 ASL 批准范围（物料类别 ${materialType}）或批准已过期，不可采购`,
      );
    }
    return approval;
  }

  /** 特殊过程外协必须有对应过程批准；通用外协需 ASL 覆盖 */
  async assertProcessApproved(supplierId: string, processType?: string | null) {
    const supplier = await this.assertSupplierActive(supplierId);
    if (processType) {
      const approval = await this.findValidApproval(supplierId, 'PROCESS', [processType, '*']);
      if (!approval) {
        const reason = await this.explainBlockReason(supplierId, 'PROCESS', processType);
        throw new BadRequestException(
          reason
            ? `供应商 ${supplier.code} 的 ${processType} 特殊过程批准不可用：${reason}`
            : `供应商 ${supplier.code} 无有效的 ${processType} 特殊过程批准（NADCAP/客户批准）或已过期，不可外协`,
        );
      }
      return approval;
    }
    const asl = await this.findAnyValidApproval(supplierId, 'ASL');
    if (asl) {
      return asl;
    }
    const process = await this.findAnyValidApproval(supplierId, 'PROCESS');
    if (process) {
      return process;
    }
    throw new BadRequestException(`供应商 ${supplier.code} 未列入 ASL 批准范围，不可外协`);
  }

  /**
   * 校验某条结构化特殊过程批准是否可用于指定供应商/过程。
   * 用于工艺发布时校验 Operation.specialProcessApprovalId。
   */
  async assertApprovalUsable(
    approvalId: string,
    expected?: { supplierId?: string | null; processType?: string | null },
  ) {
    const approval = await this.prisma.supplierApproval.findUnique({
      where: { id: approvalId },
      include: { supplier: true },
    });
    if (!approval) {
      throw new BadRequestException('关联的特殊过程批准记录不存在');
    }
    if (approval.approvalType !== 'PROCESS') {
      throw new BadRequestException('关联的批准记录不是特殊过程批准（PROCESS）');
    }
    if (expected?.supplierId && approval.supplierId !== expected.supplierId) {
      throw new BadRequestException('关联的特殊过程批准不属于该外协供应商');
    }
    if (approval.supplier.status !== 'ACTIVE') {
      throw new BadRequestException(`供应商 ${approval.supplier.code} 已停用，其过程批准不可用`);
    }
    if (approval.status !== 'ACTIVE') {
      throw new BadRequestException('关联的特殊过程批准已暂停或撤销');
    }
    if (
      expected?.processType &&
      approval.scope !== expected.processType &&
      approval.scope !== '*'
    ) {
      throw new BadRequestException(
        `关联批准的范围 ${approval.scope} 未覆盖过程类型 ${expected.processType}`,
      );
    }
    const now = new Date();
    if (approval.validFrom && approval.validFrom > now) {
      throw new BadRequestException('关联的特殊过程批准尚未生效');
    }
    if (approval.validUntil && approval.validUntil < now) {
      throw new BadRequestException(
        `关联的特殊过程批准已于 ${approval.validUntil.toISOString().slice(0, 10)} 过期`,
      );
    }
    if (approval.nextRequalificationAt && approval.nextRequalificationAt < now) {
      throw new BadRequestException(
        `关联的特殊过程批准再确认已逾期（应于 ${approval.nextRequalificationAt.toISOString().slice(0, 10)} 前完成）`,
      );
    }
    return approval;
  }

  /** 即将到期或再确认到期的批准（默认 30 天），用于预警 */
  async findExpiringApprovals(days = 30) {
    const now = new Date();
    const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.supplierApproval.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { validUntil: { gte: now, lte: until } },
          { nextRequalificationAt: { lte: until } },
        ],
      },
      include: { supplier: { select: { id: true, code: true, name: true } } },
      orderBy: [{ validUntil: 'asc' }, { nextRequalificationAt: 'asc' }],
    });
    return rows.map((row) => {
      let dueReason = 'CERT_EXPIRING';
      if (row.nextRequalificationAt && row.nextRequalificationAt <= until) {
        dueReason =
          row.nextRequalificationAt < now ? 'REQUAL_OVERDUE' : 'REQUAL_DUE';
      }
      return { ...row, dueReason };
    });
  }
}
