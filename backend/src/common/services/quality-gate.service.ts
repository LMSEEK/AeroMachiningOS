import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface WorkOrderReleaseBlockers {
  reportedQty: number;
  plannedQty: number;
  quantityMet: boolean;
  missingKeyCharacteristics: string[];
}

/**
 * 质量放行门禁：统一「关键特性是否检验合格」「报工数量是否达到计划」的判定，
 * 供生产完工、报工自动完工、检验审批与发货放行共用，避免各入口判定口径不一致。
 */
@Injectable()
export class QualityGateService {
  constructor(private readonly prisma: PrismaService) {}

  /** 返回该工单尚未检验合格的关键/重要特性编号 */
  async getMissingKeyCharacteristics(workOrderId: string): Promise<string[]> {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder || workOrder.keyCharacteristicCount === 0) {
      return [];
    }
    const productionOrder = workOrder.productionOrderId
      ? await this.prisma.productionOrder.findUnique({ where: { id: workOrder.productionOrderId } })
      : null;
    if (!productionOrder?.productRevisionId) {
      return [];
    }

    const characteristics = await this.prisma.productCharacteristic.findMany({
      where: {
        productRevisionId: productionOrder.productRevisionId,
        operationNo: workOrder.operationNo,
        status: 'ACTIVE',
        category: { in: ['CRITICAL', 'KEY'] },
      },
    });
    if (characteristics.length === 0) {
      return [];
    }

    // 让步放行：存在 WAIVED 检验记录时不再阻断完工
    const waived = await this.prisma.inspectionRecord.findFirst({
      where: { workOrderId, result: 'WAIVED' },
    });
    if (waived) {
      return [];
    }

    const passedResults = await this.prisma.inspectionCharacteristicResult.findMany({
      where: {
        result: 'PASSED',
        inspectionRecord: { workOrderId, result: { in: ['PASSED', 'WAIVED'] } },
      },
    });
    const passedNos = new Set(passedResults.map((item) => item.characteristicNo));
    return characteristics
      .filter((item) => !passedNos.has(item.characteristicNo))
      .map((item) => item.characteristicNo);
  }

  /** 汇总该工单的完工/放行前置条件 */
  async getReleaseBlockers(workOrderId: string): Promise<WorkOrderReleaseBlockers> {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      return { reportedQty: 0, plannedQty: 0, quantityMet: true, missingKeyCharacteristics: [] };
    }
    const reportedQty = workOrder.goodQty.toNumber() + workOrder.defectQty.toNumber();
    const plannedQty = workOrder.plannedQty.toNumber();
    return {
      reportedQty,
      plannedQty,
      quantityMet: plannedQty <= 0 || reportedQty >= plannedQty,
      missingKeyCharacteristics: await this.getMissingKeyCharacteristics(workOrderId),
    };
  }

  /** 校验销售订单下全部工单是否满足发货/放行条件，返回阻断原因列表 */
  async getShipmentBlockers(salesOrderId: string): Promise<string[]> {
    const workOrders = await this.prisma.workOrder.findMany({
      where: { salesOrderId },
      include: { product: true, productionOrder: true },
      orderBy: { sequenceNo: 'asc' },
    });
    if (workOrders.length === 0) {
      return [];
    }

    const blockers: string[] = [];
    const checkedFaiRevisions = new Set<string>();
    for (const workOrder of workOrders) {
      if (['CANCELLED', 'SCRAPPED'].includes(workOrder.status)) {
        continue;
      }
      if (workOrder.status !== 'COMPLETED') {
        blockers.push(`工单 ${workOrder.workOrderNo} 状态为 ${workOrder.status}，尚未完工`);
        continue;
      }
      if (workOrder.inspectionRequired) {
        const passedInspection = await this.prisma.inspectionRecord.findFirst({
          where: { workOrderId: workOrder.id, result: { in: ['PASSED', 'WAIVED'] } },
        });
        if (!passedInspection) {
          blockers.push(`工单 ${workOrder.workOrderNo} 缺少合格或让步放行的检验记录`);
        }
      }
      const missingKeyCharacteristics = await this.getMissingKeyCharacteristics(workOrder.id);
      if (missingKeyCharacteristics.length > 0) {
        blockers.push(
          `工单 ${workOrder.workOrderNo} 关键特性 ${missingKeyCharacteristics.join('、')} 未检验合格`,
        );
      }

      // AS9102：标记需首件检验的产品，必须有已批准的 FAI 才能发货
      const revisionId = workOrder.productionOrder?.productRevisionId;
      if (workOrder.product?.faiRequired && revisionId && !checkedFaiRevisions.has(revisionId)) {
        checkedFaiRevisions.add(revisionId);
        const approvedFai = await this.prisma.faiReport.findFirst({
          where: { productRevisionId: revisionId, status: 'APPROVED' },
        });
        if (!approvedFai) {
          blockers.push(
            `产品 ${workOrder.product.code} 未完成 AS9102 首件检验（FAI），需先批准 FAI 报告`,
          );
        }
      }
    }

    // 未关闭 NCR 阻断放行（MRB 已处置并关闭后方可交付）
    const workOrderIds = workOrders.map((item) => item.id);
    const openNcrs = await this.prisma.nonconformance.findMany({
      where: { workOrderId: { in: workOrderIds }, status: { not: 'CLOSED' } },
    });
    for (const ncr of openNcrs) {
      blockers.push(`不合格单 ${ncr.ncrNo} 尚未关闭（状态 ${ncr.status}）`);
    }

    // 假冒件/隔离物料阻断：已投入该销售订单工单的批次不得处于隔离或嫌疑状态
    const consumptions = await this.prisma.workOrderLotConsumption.findMany({
      where: { workOrderId: { in: workOrderIds } },
      include: { materialLot: { include: { material: true } } },
    });
    const flaggedLots = new Map<string, string>();
    for (const consumption of consumptions) {
      const lot = consumption.materialLot;
      if (lot && (lot.suspicious || lot.status === 'QUARANTINE')) {
        flaggedLots.set(
          lot.id,
          `批次 ${lot.lotNo}（物料 ${lot.material?.code || '-'}）${lot.suspicious ? '存在假冒件嫌疑' : '处于隔离状态'}`,
        );
      }
    }
    for (const message of flaggedLots.values()) {
      blockers.push(message);
    }

    return blockers;
  }
}
