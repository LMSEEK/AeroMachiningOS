import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateRfqDto {
  customerId: string;
  subject: string;
  productName: string;
  drawingNo?: string;
  drawingRevision?: string;
  quantity: number;
  requiredDate?: string;
  description?: string;
}

export interface SubmitReviewDto {
  department: string;
  result: string;
  riskLevel?: string;
  comments?: string;
}

export interface UpdateRfqDto {
  subject?: string;
  productName?: string;
  drawingNo?: string;
  drawingRevision?: string;
  quantity?: number;
  requiredDate?: string;
  description?: string;
}

@Injectable()
export class RfqService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateRfqDto, userId: string) {
    const rfqNo = await this.numberingService.generateRfqNo();

    const rfq = await this.prisma.rfq.create({
      data: {
        rfqNo,
        customer: { connect: { id: dto.customerId } },
        subject: dto.subject,
        productName: dto.productName,
        drawingNo: dto.drawingNo,
        drawingRevision: dto.drawingRevision,
        quantity: dto.quantity,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        description: dto.description,
        status: 'CREATED',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_RFQ',
      'Rfq',
      rfq.id,
      null,
      { rfqNo, ...dto },
    );

    return rfq;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.rfq.findMany({
      where,
      include: { customer: true, reviews: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const rfq = await this.prisma.rfq.findUnique({
      where: { id },
      include: { customer: true, reviews: true, quotes: true },
    });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }
    return rfq;
  }

  async findByRfqNo(rfqNo: string) {
    const rfq = await this.prisma.rfq.findUnique({
      where: { rfqNo },
      include: { customer: true, reviews: true },
    });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }
    return rfq;
  }

  async update(id: string, dto: UpdateRfqDto, userId: string) {
    const rfq = await this.prisma.rfq.findUnique({ where: { id } });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }

    const oldValue = {
      subject: rfq.subject,
      productName: rfq.productName,
      drawingNo: rfq.drawingNo,
      drawingRevision: rfq.drawingRevision,
      quantity: rfq.quantity,
      requiredDate: rfq.requiredDate,
      description: rfq.description,
    };

    const updated = await this.prisma.rfq.update({
      where: { id },
      data: {
        ...dto,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : undefined,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_RFQ',
      'Rfq',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async submitReview(rfqId: string, dto: SubmitReviewDto, userId: string) {
    const rfq = await this.prisma.rfq.findUnique({ where: { id: rfqId } });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }

    await this.prisma.rfqReview.create({
      data: {
        rfqId,
        department: dto.department,
        reviewerId: userId,
        result: dto.result,
        riskLevel: dto.riskLevel,
        comments: dto.comments,
      },
    });

    const reviews = await this.prisma.rfqReview.findMany({ where: { rfqId } });
    const reviewComplete = reviews.length >= 4;

    if (reviewComplete) {
      const allApproved = reviews.every(r => r.result === 'APPROVED');
      const newStatus = allApproved ? 'QUOTING' : 'REJECTED';
      await this.prisma.rfq.update({ where: { id: rfqId }, data: { status: newStatus } });
    } else {
      await this.prisma.rfq.update({ where: { id: rfqId }, data: { status: 'REVIEWING' } });
    }

    await this.auditService.log(
      userId,
      'SUBMIT_RFQ_REVIEW',
      'Rfq',
      rfqId,
      { status: rfq.status },
      { status: rfq.status === 'REVIEWING' ? 'REVIEWING' : (reviews.every(r => r.result === 'APPROVED') ? 'QUOTING' : 'REJECTED') },
    );

    return this.findOne(rfqId);
  }

  async completeReview(rfqId: string, userId: string) {
    const rfq = await this.prisma.rfq.findUnique({ where: { id: rfqId } });
    if (!rfq) {
      throw new NotFoundException('RFQ不存在');
    }

    await this.prisma.rfq.update({
      where: { id: rfqId },
      data: { status: 'QUOTING' },
    });

    await this.auditService.log(
      userId,
      'COMPLETE_RFQ_REVIEW',
      'Rfq',
      rfqId,
      { status: rfq.status },
      { status: 'QUOTING' },
    );

    return this.findOne(rfqId);
  }
}
