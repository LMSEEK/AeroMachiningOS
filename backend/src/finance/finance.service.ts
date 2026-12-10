import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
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

export interface PayPayableDto {
  amount: number;
  method?: string;
  remarks?: string;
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

    const taxAmount = Number((dto.amount * 0.13).toFixed(2));
    const totalAmount = Number((dto.amount * 1.13).toFixed(2));

    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNo,
        salesOrderId: dto.salesOrderId,
        amount: dto.amount,
        taxAmount,
        totalAmount,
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
      orderBy: { createdAt: 'desc' },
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
    if (dto.status === 'PAID') {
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

  // ── 应付账款 ──

  async findPayables(status?: string, supplierId?: string) {
    const where: any = {};
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;

    return this.prisma.payable.findMany({
      where,
      include: {
        supplier: true,
        purchaseOrder: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPayable(id: string) {
    const payable = await this.prisma.payable.findUnique({
      where: { id },
      include: {
        supplier: true,
        purchaseOrder: true,
        payments: { orderBy: { paidAt: 'desc' } },
      },
    });
    if (!payable) {
      throw new NotFoundException('应付账款不存在');
    }
    return payable;
  }

  async getPayableStatistics() {
    const payables = await this.prisma.payable.findMany();
    const totalAmount = payables.reduce((sum, p) => sum + Number(p.totalAmount), 0);
    const paidAmount = payables.reduce((sum, p) => sum + Number(p.paidAmount), 0);
    const now = new Date();
    const overdueCount = payables.filter(
      (p) => p.status !== 'PAID' && p.dueDate && p.dueDate < now,
    ).length;

    return {
      totalAmount: totalAmount.toFixed(2),
      paidAmount: paidAmount.toFixed(2),
      outstandingAmount: (totalAmount - paidAmount).toFixed(2),
      payableCount: payables.length,
      unpaidCount: payables.filter((p) => p.status !== 'PAID').length,
      overdueCount,
    };
  }

  /** 登记付款：支持部分付款，付清后状态置 PAID */
  async payPayable(id: string, dto: PayPayableDto, userId: string) {
    const payable = await this.prisma.payable.findUnique({ where: { id } });
    if (!payable) {
      throw new NotFoundException('应付账款不存在');
    }
    if (payable.status === 'PAID') {
      throw new BadRequestException('该应付账款已付清');
    }

    const amount = Number(dto.amount);
    if (!amount || amount <= 0) {
      throw new BadRequestException('付款金额必须大于 0');
    }
    const outstanding = Number(payable.totalAmount) - Number(payable.paidAmount);
    if (amount > outstanding + 1e-6) {
      throw new BadRequestException(`付款金额超出未付余额 ${outstanding.toFixed(2)}`);
    }

    const paymentNo = await this.numberingService.generatePaymentNo();
    const newPaid = Number((Number(payable.paidAmount) + amount).toFixed(2));
    const newStatus = newPaid >= Number(payable.totalAmount) - 1e-6 ? 'PAID' : 'PARTIALLY_PAID';

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          paymentNo,
          payableId: id,
          amount,
          method: dto.method || '电汇',
          remarks: dto.remarks,
        },
      });
      await tx.payable.update({
        where: { id },
        data: { paidAmount: newPaid, status: newStatus },
      });
    });

    await this.auditService.log(
      userId,
      'PAY_PAYABLE',
      'Payable',
      id,
      { paidAmount: Number(payable.paidAmount), status: payable.status },
      { paymentNo, amount, method: dto.method || '电汇', status: newStatus },
    );

    return this.findPayable(id);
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

    const payables = await this.prisma.payable.findMany();
    const totalPayable = payables.reduce((sum, p) => sum + Number(p.totalAmount), 0);
    const totalPayablePaid = payables.reduce((sum, p) => sum + Number(p.paidAmount), 0);

    return {
      totalSales: totalSales.toFixed(2),
      totalInvoiced: totalInvoiced.toFixed(2),
      totalPaid: totalPaid.toFixed(2),
      invoiceCount: invoices.length,
      paidCount: invoices.filter(inv => inv.status === 'PAID').length,
      totalPayable: totalPayable.toFixed(2),
      totalPayablePaid: totalPayablePaid.toFixed(2),
      totalPayableOutstanding: (totalPayable - totalPayablePaid).toFixed(2),
    };
  }
}