import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateQuoteDto {
  rfqId: string;
  materialCost?: number;
  machiningCost?: number;
  outsourcingCost?: number;
  inspectionCost?: number;
  toolingCost?: number;
  overheadCost?: number;
  profit?: number;
}

export interface UpdateQuoteDto {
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

    const totalAmount = (dto.materialCost || 0) + (dto.machiningCost || 0) + 
                       (dto.outsourcingCost || 0) + (dto.inspectionCost || 0) + 
                       (dto.toolingCost || 0) + (dto.overheadCost || 0) + (dto.profit || 0);

    const quote = await this.prisma.quote.create({
      data: {
        quoteNo,
        rfqId: dto.rfqId,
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
      include: { rfq: { include: { customer: true } } },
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

    const totalAmount = (dto.materialCost ?? quote.materialCost.toNumber()) + 
                       (dto.machiningCost ?? quote.machiningCost.toNumber()) + 
                       (dto.outsourcingCost ?? quote.outsourcingCost.toNumber()) + 
                       (dto.inspectionCost ?? quote.inspectionCost.toNumber()) + 
                       (dto.toolingCost ?? quote.toolingCost.toNumber()) + 
                       (dto.overheadCost ?? quote.overheadCost.toNumber()) + 
                       (dto.profit ?? quote.profit.toNumber());

    const updated = await this.prisma.quote.update({
      where: { id },
      data: {
        ...dto,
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
}