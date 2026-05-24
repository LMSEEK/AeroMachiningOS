import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateInvoiceDto {
  salesOrderId: string;
  amount: number;
}

export interface UpdateInvoiceDto {
  status?: string;
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createInvoice(dto: CreateInvoiceDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id: dto.salesOrderId },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const invoiceNo = await this.numberingService.generateInvoiceNo();

    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNo,
        salesOrderId: dto.salesOrderId,
        amount: dto.amount,
        status: 'CREATED',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_INVOICE',
      'Invoice',
      invoice.id,
      null,
      { invoiceNo, ...dto },
    );

    return invoice;
  }

  async findInvoices(salesOrderId?: string, status?: string) {
    const where: any = {};
    if (salesOrderId) where.salesOrderId = salesOrderId;
    if (status) where.status = status;

    return this.prisma.invoice.findMany({
      where,
      include: { salesOrder: { include: { customer: true } } },
      orderBy: { issuedAt: 'desc' },
    });
  }

  async findInvoice(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: { salesOrder: { include: { customer: true } } },
    });
    if (!invoice) {
      throw new NotFoundException('发票不存在');
    }
    return invoice;
  }

  async updateInvoice(id: string, dto: UpdateInvoiceDto, userId: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id } });
    if (!invoice) {
      throw new NotFoundException('发票不存在');
    }

    const oldValue = { status: invoice.status };

    const data: any = { ...dto };
    if (dto.status === 'ISSUED') {
      data.issuedAt = new Date();
    } else if (dto.status === 'PAID') {
      data.paidAt = new Date();
    }

    const updated = await this.prisma.invoice.update({
      where: { id },
      data,
    });

    await this.auditService.log(
      userId,
      'UPDATE_INVOICE',
      'Invoice',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async calculateSalesOrderCost(salesOrderId: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id: salesOrderId },
      include: { productionOrders: { include: { workOrders: true } } },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const workOrders = salesOrder.productionOrders.flatMap(po => po.workOrders);
    
    let materialCost = 0;
    let machiningCost = 0;
    let outsourcingCost = 0;
    let inspectionCost = 0;
    let scrapCost = 0;

    for (const workOrder of workOrders) {
      const issueTraces = await this.prisma.materialIssueTrace.findMany({
        where: { workOrderId: workOrder.id },
      });
      for (const trace of issueTraces) {
        const lot = await this.prisma.materialLot.findUnique({
          where: { id: trace.materialLotId },
        });
        if (lot) {
          materialCost += Number(trace.quantity) * 100;
        }
      }
      
      machiningCost += Number(workOrder.completedQty) * 50;
      
      if (workOrder.defectQty > 0) {
        scrapCost += workOrder.defectQty * 150;
      }
    }

    const totalCost = materialCost + machiningCost + outsourcingCost + inspectionCost + scrapCost;
    const salesAmount = Number(salesOrder.totalAmount);
    const grossProfit = salesAmount - totalCost;
    const grossMargin = salesAmount > 0 ? (grossProfit / salesAmount) * 100 : 0;

    const existingSummary = await this.prisma.salesOrderCostSummary.findUnique({
      where: { salesOrderId },
    });

    if (existingSummary) {
      await this.prisma.salesOrderCostSummary.update({
        where: { salesOrderId },
        data: {
          materialCost,
          outsourcingCost,
          machiningCost,
          inspectionCost,
          scrapCost,
          totalCost,
          salesAmount,
          grossProfit,
          grossMargin,
          calculatedAt: new Date(),
        },
      });
    } else {
      await this.prisma.salesOrderCostSummary.create({
        data: {
          salesOrderId,
          materialCost,
          outsourcingCost,
          machiningCost,
          inspectionCost,
          scrapCost,
          totalCost,
          salesAmount,
          grossProfit,
          grossMargin,
        },
      });
    }

    await this.auditService.log(
      userId,
      'CALCULATE_COST',
      'SalesOrderCostSummary',
      salesOrderId,
      null,
      { salesOrderId, totalCost, grossProfit, grossMargin },
    );

    return {
      salesOrderId,
      materialCost,
      machiningCost,
      outsourcingCost,
      inspectionCost,
      scrapCost,
      totalCost,
      salesAmount,
      grossProfit,
      grossMargin: grossMargin.toFixed(2),
    };
  }

  async getFinancialReport(startDate?: string, endDate?: string) {
    const where: any = {};
    if (startDate) where.createdAt = { gte: new Date(startDate) };
    if (endDate) where.createdAt = { ...where.createdAt, lte: new Date(endDate) };

    const invoices = await this.prisma.invoice.findMany({ where });
    const salesOrders = await this.prisma.salesOrder.findMany({ where });

    const totalSales = salesOrders.reduce((sum, so) => sum + Number(so.totalAmount), 0);
    const totalInvoiced = invoices.reduce((sum, inv) => sum + Number(inv.amount), 0);
    const totalPaid = invoices
      .filter(inv => inv.status === 'PAID')
      .reduce((sum, inv) => sum + Number(inv.amount), 0);

    const costSummaries = await this.prisma.salesOrderCostSummary.findMany({});
    const totalCost = costSummaries.reduce((sum, cs) => sum + Number(cs.totalCost), 0);
    const totalProfit = costSummaries.reduce((sum, cs) => sum + Number(cs.grossProfit), 0);

    return {
      totalSales: totalSales.toFixed(2),
      totalInvoiced: totalInvoiced.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      totalCost: totalCost.toFixed(2),
      totalProfit: totalProfit.toFixed(2),
      invoiceCount: invoices.length,
      paidCount: invoices.filter(inv => inv.status === 'PAID').length,
    };
  }
}
