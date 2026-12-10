import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  async generateRfqNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const count = await this.prisma.rfq.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-${d}T00:00:00.000Z`),
        },
      },
    });

    return `RFQ-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  async generateQuoteNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const count = await this.prisma.quote.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-${d}T00:00:00.000Z`),
        },
      },
    });

    return `QUO-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  async generateOrderNo(customerCode: string): Promise<string> {
    const date = new Date();
    const y = date.getFullYear().toString().slice(-2);

    const count = await this.prisma.salesOrder.count({
      where: {
        createdAt: {
          gte: new Date(`${date.getFullYear()}-01-01T00:00:00.000Z`),
        },
      },
    });

    return `${customerCode}-${y}-${String(count + 1).padStart(4, '0')}`;
  }

  async generatePoNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');

    const count = await this.prisma.purchaseOrder.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-01T00:00:00.000Z`),
        },
      },
    });

    return `PO-${y}${m}-${String(count + 1).padStart(4, '0')}`;
  }

  async generateProductionNo(orderNo: string): Promise<string> {
    const count = await this.prisma.productionOrder.count({
      where: {
        salesOrder: { orderNo },
      },
    });

    return `${orderNo}-PR-${String(count + 1).padStart(2, '0')}`;
  }

  async generateWorkOrderNo(productionNo: string, sequenceNo: number): Promise<string> {
    return `${productionNo}-OP${String(sequenceNo).padStart(2, '0')}`;
  }

  async generateInspectionNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const key = `INS-${y}${m}${d}`;

    // 计数器原子递增，避免 count-then-check 在并发下生成重复单号
    for (let attempt = 0; attempt < 10; attempt++) {
      const seq = await this.nextSequence(key);
      const candidateNo = `${key}-${String(seq).padStart(4, '0')}`;

      // 计数器启用前的历史单号已占用时直接跳过
      const existing = await this.prisma.inspectionRecord.findUnique({
        where: { inspectionNo: candidateNo },
      });

      if (!existing) {
        return candidateNo;
      }
    }

    throw new Error('无法生成唯一的检验单号');
  }

  /** 序列计数器原子递增，按业务前缀+周期分键 */
  private async nextSequence(key: string): Promise<number> {
    const counter = await this.prisma.sequenceCounter.upsert({
      where: { key },
      create: { key, value: 1 },
      update: { value: { increment: 1 } },
    });
    return counter.value;
  }

  /** 不合格品单号 NCR-YYYYMMDD-### */
  async generateNcrNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.nonconformance.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `NCR-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 假冒件嫌疑报告单号 SPR-YYYYMMDD-### */
  async generateSprNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.suspiciousPartReport.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `SPR-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  async generateLotNo(materialCode: string, supplierCode: string, offset = 0): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const count = await this.prisma.materialLot.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-${d}T00:00:00.000Z`),
        },
      },
    });

    return `${materialCode}-${supplierCode}-${y}${m}${d}-${String(count + 1 + offset).padStart(3, '0')}`;
  }

  /** 库存流水号，type 如 IN / OUT */
  async generateTransactionNo(type: string, offset = 0): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.inventoryTransaction.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `TXN-${type}-${y}${m}${d}-${String(count + 1 + offset).padStart(3, '0')}`;
  }

  async generateShipmentNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.shipment.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `SHP-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 产品合格证明（CoC）编号 COC-YYYYMMDD-### */
  async generateShipmentCocNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.shipmentDocument.count({
      where: { docType: 'COC', createdAt: { gte: today, lt: tomorrow } },
    });

    return `COC-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  async generateInvoiceNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');

    const monthStart = new Date(`${y}-${m}-01T00:00:00.000Z`);
    const nextMonthStart = new Date(monthStart.getTime() + 32 * 24 * 60 * 60 * 1000);

    const count = await this.prisma.invoice.count({
      where: {
        createdAt: {
          gte: monthStart,
          lt: nextMonthStart,
        },
      },
    });

    return `INV-${y}${m}-${String(count + 1).padStart(4, '0')}`;
  }

  /** 应付单号 AP-YYYYMM-#### */
  async generatePayableNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');

    const monthStart = new Date(`${y}-${m}-01T00:00:00.000Z`);
    const nextMonthStart = new Date(monthStart.getTime() + 32 * 24 * 60 * 60 * 1000);

    const count = await this.prisma.payable.count({
      where: {
        createdAt: {
          gte: monthStart,
          lt: nextMonthStart,
        },
      },
    });

    return `AP-${y}${m}-${String(count + 1).padStart(4, '0')}`;
  }

  /** 付款单号 PAY-YYYYMMDD-### */
  async generatePaymentNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.payment.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `PAY-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 盘点单号 ST-YYYYMMDD-### */
  async generateStocktakeNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.stocktake.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `ST-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 保养计划单号 MP-YYYYMM-#### */
  async generateMaintenancePlanNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');

    const count = await this.prisma.maintenancePlan.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-01T00:00:00.000Z`),
        },
      },
    });

    return `MP-${y}${m}-${String(count + 1).padStart(4, '0')}`;
  }

  /** 保养记录单号 MNT-YYYYMMDD-### */
  async generateMaintenanceRecordNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.maintenanceRecord.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `MNT-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 量具校准记录单号 CAL-YYYYMMDD-### */
  async generateCalibrationRecordNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.calibrationRecord.count({
      where: {
        createdAt: {
          gte: today,
          lt: tomorrow,
        },
      },
    });

    return `CAL-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  async generateOutsourcingNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const count = await this.prisma.outsourcingOrder.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-${d}T00:00:00.000Z`),
        },
      },
    });

    return `OUT-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 首件检验报告编号 FAI-YYYYMMDD-### */
  async generateFaiNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.faiReport.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `FAI-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 工程变更单编号 ECN-YYYYMMDD-### */
  async generateEcnNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.engineeringChange.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `ECN-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 特殊过程再确认记录编号 RQ-YYYYMMDD-### */
  async generateRequalificationNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.processRequalification.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `RQ-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 供应商纠正措施要求单号 SCAR-YYYYMMDD-### */
  async generateScarNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    const today = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

    const count = await this.prisma.scar.count({
      where: { createdAt: { gte: today, lt: tomorrow } },
    });

    return `SCAR-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
  }

  /** 批量生成产品序列号 SN-<产品编码>-YYYYMMDD-#### */
  async generateSerialNos(productCode: string, quantity: number): Promise<string[]> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const prefix = `SN-${productCode}-${y}${m}${d}-`;

    const existing = await this.prisma.productUnit.findMany({
      where: { serialNo: { startsWith: prefix } },
      select: { serialNo: true },
    });
    const used = new Set(existing.map((item) => item.serialNo));
    let seq = existing.length;
    const serialNos: string[] = [];
    while (serialNos.length < quantity) {
      seq += 1;
      const candidate = `${prefix}${String(seq).padStart(4, '0')}`;
      if (!used.has(candidate)) {
        serialNos.push(candidate);
        used.add(candidate);
      }
    }
    return serialNos;
  }

  async generateRoutingNo(): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');

    const count = await this.prisma.routing.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-01T00:00:00.000Z`),
        },
      },
    });

    return `RT-${y}${m}-${String(count + 1).padStart(4, '0')}`;
  }
}
