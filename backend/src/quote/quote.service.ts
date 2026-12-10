import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateQuoteDto {
  rfqId: string;
  productId?: string;
  quantity?: number;
  unitPrice?: number;
  validUntil?: string;
  materialCost?: number;
  machiningCost?: number;
  outsourcingCost?: number;
  inspectionCost?: number;
  toolingCost?: number;
  overheadCost?: number;
  profit?: number;
}

export interface UpdateQuoteDto {
  productId?: string;
  quantity?: number;
  unitPrice?: number;
  validUntil?: string;
  materialCost?: number;
  machiningCost?: number;
  outsourcingCost?: number;
  inspectionCost?: number;
  toolingCost?: number;
  overheadCost?: number;
  profit?: number;
  status?: string;
}

@Injectable()
export class QuoteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateQuoteDto, userId: string) {
    const rfq = await this.prisma.rfq.findUnique({ where: { id: dto.rfqId } });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }

    const quoteNo = await this.numberingService.generateQuoteNo();

    const quantity = dto.quantity ?? Number(rfq.quantity);
    const unitPrice = dto.unitPrice || 0;
    const costTotal = (dto.materialCost || 0) + (dto.machiningCost || 0) +
                      (dto.outsourcingCost || 0) + (dto.inspectionCost || 0) +
                      (dto.toolingCost || 0) + (dto.overheadCost || 0) + (dto.profit || 0);
    // 优先使用「单价 × 数量」作为报价总额；未填单价时回退为成本加成合计
    const totalAmount = unitPrice > 0 ? unitPrice * quantity : costTotal;

    const quote = await this.prisma.quote.create({
      data: {
        quoteNo,
        rfqId: dto.rfqId,
        productId: dto.productId || null,
        quantity,
        unitPrice,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        materialCost: dto.materialCost || 0,
        machiningCost: dto.machiningCost || 0,
        outsourcingCost: dto.outsourcingCost || 0,
        inspectionCost: dto.inspectionCost || 0,
        toolingCost: dto.toolingCost || 0,
        overheadCost: dto.overheadCost || 0,
        profit: dto.profit || 0,
        totalAmount,
        status: 'DRAFT',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_QUOTE',
      'Quote',
      quote.id,
      null,
      { quoteNo, ...dto, totalAmount },
    );

    await this.prisma.rfq.update({ where: { id: dto.rfqId }, data: { status: 'QUOTED' } });

    return quote;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.quote.findMany({
      where,
      include: {
        rfq: { include: { customer: true } },
        salesOrders: { select: { id: true, orderNo: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id },
      include: { rfq: { include: { customer: true, reviews: true } } },
    });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }
    return quote;
  }

  async findByQuoteNo(quoteNo: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { quoteNo },
      include: { rfq: { include: { customer: true } } },
    });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }
    return quote;
  }

  async update(id: string, dto: UpdateQuoteDto, userId: string) {
    const quote = await this.prisma.quote.findUnique({ where: { id } });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }

    const oldValue = {
      materialCost: quote.materialCost,
      machiningCost: quote.machiningCost,
      outsourcingCost: quote.outsourcingCost,
      inspectionCost: quote.inspectionCost,
      toolingCost: quote.toolingCost,
      overheadCost: quote.overheadCost,
      profit: quote.profit,
      totalAmount: quote.totalAmount,
      status: quote.status,
    };

    const quantity = dto.quantity ?? quote.quantity.toNumber();
    const unitPrice = dto.unitPrice ?? quote.unitPrice.toNumber();
    const costTotal = (dto.materialCost ?? quote.materialCost.toNumber()) +
                      (dto.machiningCost ?? quote.machiningCost.toNumber()) +
                      (dto.outsourcingCost ?? quote.outsourcingCost.toNumber()) +
                      (dto.inspectionCost ?? quote.inspectionCost.toNumber()) +
                      (dto.toolingCost ?? quote.toolingCost.toNumber()) +
                      (dto.overheadCost ?? quote.overheadCost.toNumber()) +
                      (dto.profit ?? quote.profit.toNumber());
    const totalAmount = unitPrice > 0 ? unitPrice * quantity : costTotal;

    const updated = await this.prisma.quote.update({
      where: { id },
      data: {
        ...dto,
        quantity,
        unitPrice,
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        totalAmount,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_QUOTE',
      'Quote',
      id,
      oldValue,
      { ...dto, totalAmount },
    );

    return updated;
  }

  async submitQuote(id: string, userId: string) {
    const quote = await this.prisma.quote.findUnique({ where: { id } });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }
    if (quote.status !== 'DRAFT') {
      throw new BadRequestException('仅草稿状态的报价可以提交');
    }

    await this.prisma.quote.update({
      where: { id },
      data: { status: 'SUBMITTED' },
    });

    await this.auditService.log(
      userId,
      'SUBMIT_QUOTE',
      'Quote',
      id,
      { status: quote.status },
      { status: 'SUBMITTED' },
    );

    return this.findOne(id);
  }

  async approveQuote(id: string, userId: string) {
    const quote = await this.prisma.quote.findUnique({ where: { id } });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }
    if (quote.status !== 'SUBMITTED') {
      throw new BadRequestException('仅已提交状态的报价可以审批');
    }

    await this.prisma.quote.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    await this.auditService.log(
      userId,
      'APPROVE_QUOTE',
      'Quote',
      id,
      { status: quote.status },
      { status: 'APPROVED' },
    );

    return this.findOne(id);
  }

  async convertToSalesOrder(quoteId: string, userId: string, overrides?: {
    customerPoNo?: string;
    requiredDate?: string;
    paymentTerms?: string;
    deliveryAddress?: string;
  }) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        rfq: { include: { customer: true } },
        salesOrders: true,
      },
    });
    if (!quote) {
      throw new NotFoundException('报价不存在');
    }

    if (!['APPROVED', 'SUBMITTED'].includes(quote.status)) {
      throw new BadRequestException(`报价状态为 ${quote.status}，只有 APPROVED 或 SUBMITTED 状态可转销售订单`);
    }

    if (quote.salesOrders.length > 0) {
      const existing = quote.salesOrders[0];
      return {
        success: true,
        message: '该报价已存在关联销售订单',
        salesOrder: existing,
        skipped: true,
      };
    }

    const orderNo = await this.numberingService.generateOrderNo(quote.rfq.customer.code);
    const totalAmount = quote.totalAmount.toNumber();

    const salesOrder = await this.prisma.salesOrder.create({
      data: {
        orderNo,
        customerId: quote.rfq.customerId,
        customerPoNo: overrides?.customerPoNo,
        productId: quote.productId,
        quantity: quote.quantity,
        unitPrice: quote.unitPrice,
        totalAmount,
        quoteId,
        requiredDate: overrides?.requiredDate ? new Date(overrides.requiredDate) : null,
        paymentTerms: overrides?.paymentTerms,
        deliveryAddress: overrides?.deliveryAddress,
        status: 'CREATED',
      },
      include: { customer: true, quote: true },
    });

    if (quote.status === 'APPROVED') {
      await this.prisma.rfq.update({ where: { id: quote.rfqId }, data: { status: 'WON' } });
    }

    await this.auditService.log(
      userId,
      'CONVERT_QUOTE_TO_SALES_ORDER',
      'SalesOrder',
      salesOrder.id,
      null,
      { quoteId, orderNo, totalAmount },
    );

    return {
      success: true,
      message: `已从报价 ${quote.quoteNo} 创建销售订单 ${orderNo}`,
      salesOrder,
      skipped: false,
    };
  }
}