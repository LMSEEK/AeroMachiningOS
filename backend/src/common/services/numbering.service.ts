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

    const count = await this.prisma.inspectionRecord.count({
      where: {
        createdAt: {
          gte: new Date(`${y}-${m}-${d}T00:00:00.000Z`),
        },
      },
    });

    return `INS-${y}${m}${d}-${String(count + 1).padStart(4, '0')}`;
  }

  async generateLotNo(materialCode: string, supplierCode: string): Promise<string> {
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

    return `${materialCode}-${supplierCode}-${y}${m}${d}-${String(count + 1).padStart(3, '0')}`;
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
}
