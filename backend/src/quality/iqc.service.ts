import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface IqcItemDto {
  itemName: string;
  specification?: string;
  sampleQty?: number;
  measuredValues?: string;
  result?: string;
  remarks?: string;
}

export interface CompleteIqcDto {
  result: string;
  remarks?: string;
  /** 紧急放行/让步接收理由，WAIVED 时必填 */
  waiveReason?: string;
}

export interface CreateInspectionPlanDto {
  materialId: string;
  supplierId?: string;
  iqcRequired?: boolean;
  samplingPlan?: string;
  checklist?: string;
}

export interface UpdateInspectionPlanDto {
  supplierId?: string;
  iqcRequired?: boolean;
  samplingPlan?: string;
  checklist?: string;
  status?: string;
}

const RESULTS = ['PASSED', 'FAILED', 'WAIVED'];

/**
 * 来料检验（IQC）闭环：
 * 采购收货生成待检批次 → 按检验方案生成检查项 → 合格放行 / 不合格拒收并开 NCR / 紧急放行。
 */
@Injectable()
export class IqcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  /** 匹配检验方案：优先供应商专属方案，其次物料通用方案 */
  async resolvePlan(materialId: string, supplierId?: string) {
    const plans = await this.prisma.materialInspectionPlan.findMany({
      where: { materialId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });
    return plans.find((p) => p.supplierId && p.supplierId === supplierId) || plans.find((p) => !p.supplierId) || null;
  }

  async findPlans(materialId?: string) {
    const where: any = {};
    if (materialId) where.materialId = materialId;
    return this.prisma.materialInspectionPlan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPlan(dto: CreateInspectionPlanDto, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }
    if (dto.supplierId) {
      const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
      if (!supplier) {
        throw new NotFoundException('供应商不存在');
      }
    }
    const plan = await this.prisma.materialInspectionPlan.create({
      data: {
        materialId: dto.materialId,
        supplierId: dto.supplierId || null,
        iqcRequired: dto.iqcRequired ?? true,
        samplingPlan: dto.samplingPlan,
        checklist: dto.checklist,
        status: 'ACTIVE',
      },
    });
    await this.auditService.log(userId, 'CREATE_IQC_PLAN', 'MaterialInspectionPlan', plan.id, null, dto);
    return plan;
  }

  async updatePlan(id: string, dto: UpdateInspectionPlanDto, userId: string) {
    const plan = await this.prisma.materialInspectionPlan.findUnique({ where: { id } });
    if (!plan) {
      throw new NotFoundException('检验方案不存在');
    }
    const updated = await this.prisma.materialInspectionPlan.update({
      where: { id },
      data: {
        supplierId: dto.supplierId === undefined ? undefined : dto.supplierId || null,
        iqcRequired: dto.iqcRequired,
        samplingPlan: dto.samplingPlan,
        checklist: dto.checklist,
        status: dto.status,
      },
    });
    await this.auditService.log(userId, 'UPDATE_IQC_PLAN', 'MaterialInspectionPlan', id, plan, dto);
    return updated;
  }

  async removePlan(id: string, userId: string) {
    const plan = await this.prisma.materialInspectionPlan.findUnique({ where: { id } });
    if (!plan) {
      throw new NotFoundException('检验方案不存在');
    }
    const updated = await this.prisma.materialInspectionPlan.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });
    await this.auditService.log(userId, 'REMOVE_IQC_PLAN', 'MaterialInspectionPlan', id, plan, { status: 'INACTIVE' });
    return updated;
  }

  async findIqcRecords(status?: string, purchaseOrderId?: string) {
    const where: any = { inspectionType: 'IQC' };
    if (status) where.result = status;
    if (purchaseOrderId) where.purchaseOrderId = purchaseOrderId;

    const records = await this.prisma.inspectionRecord.findMany({
      where,
      include: { iqcItems: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return this.enrich(records);
  }

  async findIqc(id: string) {
    const record = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { iqcItems: { orderBy: { createdAt: 'asc' } } },
    });
    if (!record || record.inspectionType !== 'IQC') {
      throw new NotFoundException('来料检验记录不存在');
    }
    const [enriched] = await this.enrich([record]);
    return enriched;
  }

  private async enrich(records: any[]) {
    const lotIds = Array.from(new Set(records.map((r) => r.materialLotId).filter(Boolean)));
    const poIds = Array.from(new Set(records.map((r) => r.purchaseOrderId).filter(Boolean)));
    const supplierIds = Array.from(new Set(records.map((r) => r.supplierId).filter(Boolean)));
    const userIds = Array.from(new Set(records.map((r) => r.inspectorId).filter(Boolean)));

    const [lots, purchaseOrders, suppliers, users] = await Promise.all([
      lotIds.length
        ? this.prisma.materialLot.findMany({
            where: { id: { in: lotIds } },
            include: { material: true },
          })
        : [],
      poIds.length
        ? this.prisma.purchaseOrder.findMany({ where: { id: { in: poIds } }, include: { supplier: true } })
        : [],
      supplierIds.length ? this.prisma.supplier.findMany({ where: { id: { in: supplierIds } } }) : [],
      userIds.length ? this.prisma.user.findMany({ where: { id: { in: userIds } } }) : [],
    ]);

    const lotMap = new Map<string, any>(lots.map((item) => [item.id, item] as [string, any]));
    const poMap = new Map<string, any>(purchaseOrders.map((item) => [item.id, item] as [string, any]));
    const supplierMap = new Map<string, any>(suppliers.map((item) => [item.id, item] as [string, any]));
    const userMap = new Map<string, any>(
      users.map((item) => [item.id, item.displayName || item.username] as [string, any]),
    );

    return records.map((record) => ({
      ...record,
      lot: record.materialLotId ? lotMap.get(record.materialLotId) || null : null,
      purchaseOrder: record.purchaseOrderId ? poMap.get(record.purchaseOrderId) || null : null,
      supplier: record.supplierId ? supplierMap.get(record.supplierId) || null : null,
      inspectorName: record.inspectorId ? userMap.get(record.inspectorId) || null : null,
    }));
  }

  private async getRecord(id: string) {
    const record = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { iqcItems: true },
    });
    if (!record || record.inspectionType !== 'IQC') {
      throw new NotFoundException('来料检验记录不存在');
    }
    return record;
  }

  private assertPending(record: { result: string }) {
    if (record.result !== 'PENDING') {
      throw new BadRequestException(`该来料检验已处理（${record.result}），不能继续修改`);
    }
  }

  async addItem(id: string, dto: IqcItemDto, userId: string) {
    const record = await this.getRecord(id);
    this.assertPending(record);
    if (!dto.itemName?.trim()) {
      throw new BadRequestException('检查项名称不能为空');
    }
    const item = await this.prisma.inspectionItemResult.create({
      data: {
        inspectionRecordId: id,
        itemName: dto.itemName.trim(),
        specification: dto.specification,
        sampleQty: dto.sampleQty,
        measuredValues: dto.measuredValues,
        result: dto.result || 'PENDING',
        remarks: dto.remarks,
      },
    });
    await this.auditService.log(userId, 'ADD_IQC_ITEM', 'InspectionItemResult', item.id, null, dto);
    return item;
  }

  async updateItem(id: string, itemId: string, dto: Partial<IqcItemDto>, userId: string) {
    const record = await this.getRecord(id);
    this.assertPending(record);
    const item = await this.prisma.inspectionItemResult.findUnique({ where: { id: itemId } });
    if (!item || item.inspectionRecordId !== id) {
      throw new NotFoundException('检查项不存在');
    }
    const updated = await this.prisma.inspectionItemResult.update({
      where: { id: itemId },
      data: {
        itemName: dto.itemName,
        specification: dto.specification,
        sampleQty: dto.sampleQty,
        measuredValues: dto.measuredValues,
        result: dto.result,
        remarks: dto.remarks,
      },
    });
    await this.auditService.log(userId, 'UPDATE_IQC_ITEM', 'InspectionItemResult', itemId, item, dto);
    return updated;
  }

  async deleteItem(id: string, itemId: string, userId: string) {
    const record = await this.getRecord(id);
    this.assertPending(record);
    const item = await this.prisma.inspectionItemResult.findUnique({ where: { id: itemId } });
    if (!item || item.inspectionRecordId !== id) {
      throw new NotFoundException('检查项不存在');
    }
    await this.prisma.inspectionItemResult.delete({ where: { id: itemId } });
    await this.auditService.log(userId, 'DELETE_IQC_ITEM', 'InspectionItemResult', itemId, item, null);
    return { success: true };
  }

  /**
   * 完成来料检验：
   * - PASSED 放行入库（批次 INSTOCK）；
   * - FAILED 拒收（批次 REJECTED）并自动生成 NCR；
   * - WAIVED 紧急放行/让步接收，必须填写理由。
   */
  async complete(id: string, dto: CompleteIqcDto, userId: string) {
    const record = await this.getRecord(id);
    this.assertPending(record);

    const result = (dto.result || '').toUpperCase();
    if (!RESULTS.includes(result)) {
      throw new BadRequestException('检验结论仅支持 PASSED / FAILED / WAIVED');
    }
    if (!record.materialLotId) {
      throw new BadRequestException('该来料检验未关联材料批次');
    }
    const lot = await this.prisma.materialLot.findUnique({
      where: { id: record.materialLotId },
      include: { material: true },
    });
    if (!lot) {
      throw new NotFoundException('关联材料批次不存在');
    }
    if (lot.status !== 'PENDING') {
      throw new BadRequestException(`批次当前状态为 ${lot.status}，不在待检状态`);
    }

    // 假冒件防控门禁：要求 CoC 的物料必须已登记并校验通过 CoC 才能合格放行
    if (result === 'PASSED' && lot.material.cocRequired) {
      const coc = await this.prisma.materialCertificate.findFirst({
        where: { lotId: lot.id, certType: 'COC', verified: true },
      });
      if (!coc) {
        throw new BadRequestException(
          `物料 ${lot.material.code} 要求合格证明（CoC），请先登记并校验 CoC 后才能合格放行`,
        );
      }
    }

    const items = record.iqcItems;
    if (result === 'PASSED' && items.some((item) => item.result !== 'PASSED')) {
      throw new BadRequestException('检查项尚未全部判定为合格，不能放行');
    }
    if (result === 'FAILED' && items.length > 0 && !items.some((item) => item.result === 'FAILED')) {
      throw new BadRequestException('判定拒收前，至少需有一个检查项判定为不合格');
    }
    if (result === 'WAIVED' && !dto.waiveReason?.trim()) {
      throw new BadRequestException('紧急放行/让步接收必须填写理由');
    }

    const now = new Date();
    const ncrNo = result === 'FAILED' ? await this.numberingService.generateNcrNo() : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.inspectionRecord.update({
        where: { id },
        data: {
          result,
          remarks: dto.remarks,
          inspectedAt: now,
          inspectorId: userId,
          iqcWaiveReason: result === 'WAIVED' ? dto.waiveReason?.trim() : null,
        },
      });

      if (result === 'WAIVED' && items.length > 0) {
        await tx.inspectionItemResult.updateMany({
          where: { inspectionRecordId: id, result: 'PENDING' },
          data: { result: 'WAIVED' },
        });
      }

      await tx.materialLot.update({
        where: { id: lot.id },
        data: {
          status: result === 'FAILED' ? 'REJECTED' : 'INSTOCK',
          iqcStatus: result,
          releasedAt: result === 'FAILED' ? null : now,
          releasedBy: result === 'FAILED' ? null : userId,
          urgentReleased: result === 'WAIVED',
        },
      });

      if (result === 'FAILED') {
        await tx.nonconformance.create({
          data: {
            ncrNo: ncrNo as string,
            sourceType: 'IQC',
            sourceId: id,
            inspectionRecordId: id,
            description: `来料检验不合格：${lot.material.code} ${lot.material.name}（批次 ${lot.lotNo}）`,
            responsibleDept: '采购部',
            quantity: lot.quantity,
            status: 'OPEN',
          },
        });
      }
    });

    await this.auditService.log(
      userId,
      'COMPLETE_IQC',
      'InspectionRecord',
      id,
      { result: 'PENDING' },
      {
        result,
        lotNo: lot.lotNo,
        lotStatus: result === 'FAILED' ? 'REJECTED' : 'INSTOCK',
        ncrNo,
        waiveReason: dto.waiveReason,
      },
    );

    return this.findIqc(id);
  }
}
