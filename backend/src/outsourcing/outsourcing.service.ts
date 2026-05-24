import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateOutsourcingOrderDto {
  supplierId: string;
  salesOrderId?: string;
  productionOrderId?: string;
  workOrderId?: string;
  processName: string;
  quantity: number;
  expectedReturnAt?: string;
  remarks?: string;
}

export interface UpdateOutsourcingOrderDto {
  status?: string;
  sentAt?: string;
  returnedAt?: string;
  remarks?: string;
}

export interface UploadDocumentDto {
  outsourcingOrderId: string;
  documentType: string;
  fileObjectId?: string;
}

@Injectable()
export class OutsourcingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createOutsourcingOrder(dto: CreateOutsourcingOrderDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    const outsourcingNo = await this.numberingService.generateOutsourcingNo();

    const outsourcingOrder = await this.prisma.outsourcingOrder.create({
      data: {
        outsourcingNo,
        supplierId: dto.supplierId,
        salesOrderId: dto.salesOrderId,
        productionOrderId: dto.productionOrderId,
        workOrderId: dto.workOrderId,
        processName: dto.processName,
        quantity: dto.quantity,
        status: 'CREATED',
        expectedReturnAt: dto.expectedReturnAt ? new Date(dto.expectedReturnAt) : null,
        remarks: dto.remarks,
      },
    });

    const requiredDocuments = await this.getRequiredDocuments(dto.processName);
    for (const docType of requiredDocuments) {
      await this.prisma.outsourcingDocument.create({
        data: {
          outsourcingOrderId: outsourcingOrder.id,
          documentType: docType,
          isRequired: true,
          isUploaded: false,
        },
      });
    }

    await this.auditService.log(
      userId,
      'CREATE_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      outsourcingOrder.id,
      null,
      { outsourcingNo, ...dto },
    );

    return outsourcingOrder;
  }

  private async getRequiredDocuments(processName: string): Promise<string[]> {
    const documentMap: Record<string, string[]> = {
      '热处理': ['热处理报告', '硬度测试报告', '金相报告'],
      '表面处理': ['表面处理报告', '盐雾测试报告'],
      '阳极氧化': ['阳极氧化报告', '膜厚测试报告'],
      '喷涂': ['喷涂报告', '附着力测试报告'],
      '无损检测': ['NDT报告', '检测记录'],
      '特殊清洗': ['清洗验证报告'],
    };
    return documentMap[processName] || ['过程证书'];
  }

  async findOutsourcingOrders(status?: string, supplierId?: string) {
    const where: any = {};
    if (status) where.status = status;
    if (supplierId) where.supplierId = supplierId;

    return this.prisma.outsourcingOrder.findMany({
      where,
      include: {
        supplier: true,
        documents: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOutsourcingOrder(id: string) {
    const outsourcingOrder = await this.prisma.outsourcingOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        documents: true,
      },
    });
    if (!outsourcingOrder) {
      throw new NotFoundException('外协订单不存在');
    }
    return outsourcingOrder;
  }

  async updateOutsourcingOrder(id: string, dto: UpdateOutsourcingOrderDto, userId: string) {
    const outsourcingOrder = await this.prisma.outsourcingOrder.findUnique({ where: { id } });
    if (!outsourcingOrder) {
      throw new NotFoundException('外协订单不存在');
    }

    const oldValue = {
      status: outsourcingOrder.status,
      sentAt: outsourcingOrder.sentAt,
      returnedAt: outsourcingOrder.returnedAt,
    };

    const data: any = {};
    if (dto.status) data.status = dto.status;
    if (dto.sentAt) data.sentAt = new Date(dto.sentAt);
    if (dto.returnedAt) data.returnedAt = new Date(dto.returnedAt);
    if (dto.remarks) data.remarks = dto.remarks;

    const updated = await this.prisma.outsourcingOrder.update({
      where: { id },
      data,
    });

    if (dto.status === 'RETURNED') {
      await this.checkDocumentsComplete(id);
    }

    await this.auditService.log(
      userId,
      'UPDATE_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async uploadDocument(dto: UploadDocumentDto, userId: string) {
    const document = await this.prisma.outsourcingDocument.findFirst({
      where: {
        outsourcingOrderId: dto.outsourcingOrderId,
        documentType: dto.documentType,
      },
    });

    if (document) {
      await this.prisma.outsourcingDocument.update({
        where: { id: document.id },
        data: {
          isUploaded: true,
          fileObjectId: dto.fileObjectId,
          uploadedBy: userId,
          uploadedAt: new Date(),
        },
      });
    } else {
      await this.prisma.outsourcingDocument.create({
        data: {
          outsourcingOrderId: dto.outsourcingOrderId,
          documentType: dto.documentType,
          isRequired: false,
          isUploaded: true,
          fileObjectId: dto.fileObjectId,
          uploadedBy: userId,
          uploadedAt: new Date(),
        },
      });
    }

    await this.auditService.log(
      userId,
      'UPLOAD_OUTSOURCING_DOCUMENT',
      'OutsourcingDocument',
      dto.outsourcingOrderId,
      null,
      dto,
    );

    return this.checkDocumentsComplete(dto.outsourcingOrderId);
  }

  async checkDocumentsComplete(outsourcingOrderId: string) {
    const documents = await this.prisma.outsourcingDocument.findMany({
      where: { outsourcingOrderId },
    });

    const requiredDocuments = documents.filter(d => d.isRequired);
    const uploadedDocuments = documents.filter(d => d.isUploaded);
    const allRequiredUploaded = requiredDocuments.every(d => d.isUploaded);

    return {
      outsourcingOrderId,
      totalRequired: requiredDocuments.length,
      uploadedCount: uploadedDocuments.length,
      allRequiredUploaded,
    };
  }

  async getOutsourcingStatistics() {
    const totalOrders = await this.prisma.outsourcingOrder.count();
    const pendingOrders = await this.prisma.outsourcingOrder.count({ where: { status: 'CREATED' } });
    const sentOrders = await this.prisma.outsourcingOrder.count({ where: { status: 'SENT' } });
    const returnedOrders = await this.prisma.outsourcingOrder.count({ where: { status: 'RETURNED' } });

    return {
      totalOrders,
      pendingOrders,
      sentOrders,
      returnedOrders,
    };
  }
}
