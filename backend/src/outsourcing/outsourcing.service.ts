import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { SupplierApprovalService } from '../common/services/supplier-approval.service';

export interface CreateOutsourcingOrderDto {
  supplierId: string;
  salesOrderId?: string;
  productionOrderId?: string;
  workOrderId?: string;
  description: string;
  estimatedCost: number;
  operationNo?: string;
  plannedQty?: number;
  expectedReturnAt?: string;
  remarks?: string;
}

export interface UpdateOutsourcingOrderDto {
  status?: string;
  actualCost?: number;
  expectedReturnAt?: string;
  sentAt?: string;
  returnedAt?: string;
  remarks?: string;
}

export interface SendOutsourcingOrderDto {
  /** 发出数量，默认取计划数量 */
  sentQty?: number;
  supplierLotNo?: string;
  heatNo?: string;
  remarks?: string;
}

export interface ReturnOutsourcingOrderDto {
  /** 回厂合格数量 */
  returnedQty: number;
  /** 回厂报废数量 */
  scrapQty?: number;
  supplierLotNo?: string;
  heatNo?: string;
  actualCost?: number;
  remarks?: string;
}

export interface CompleteOutsourcingInspectionDto {
  /** 回厂检验结论：合格 / 让步放行 / 不合格 */
  result: 'PASSED' | 'WAIVED' | 'FAILED';
  remarks?: string;
}

export interface UploadDocumentDto {
  outsourcingOrderId: string;
  documentType: string;
  documentNo?: string;
  fileName?: string;
  filePath?: string;
  fileObjectId?: string;
}

@Injectable()
export class OutsourcingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly supplierApprovalService: SupplierApprovalService,
  ) {}

  /** 按文本关键字识别特殊过程类型 */
  private matchProcessType(text?: string | null): string | null {
    const keywords = ['热处理', '表面处理', '阳极氧化', '喷涂', '无损检测', '特殊清洗'];
    const content = text || '';
    return keywords.find((keyword) => content.includes(keyword)) || null;
  }

  /** 解析外协涉及的特殊过程类型：优先取工单工序，其次按描述关键字识别 */
  private async resolveProcessType(
    workOrderId?: string | null,
    description?: string | null,
  ): Promise<string | null> {
    if (workOrderId) {
      const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
      if (workOrder?.operationId) {
        const operation = await this.prisma.operation.findUnique({
          where: { id: workOrder.operationId },
        });
        if (operation?.specialProcessType) {
          return operation.specialProcessType;
        }
      }
    }
    return this.matchProcessType(description);
  }

  /** 选取外协批准供应商：优先工序指定，其次按有效过程/ASL 批准自动匹配 */
  private async resolveApprovedSupplier(
    supplierId: string | null | undefined,
    processType: string | null,
    operationLabel: string,
  ) {
    if (supplierId) {
      await this.supplierApprovalService.assertProcessApproved(supplierId, processType);
      const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
      if (!supplier) {
        throw new NotFoundException('外协工序指定的供应商不存在');
      }
      return supplier;
    }

    const now = new Date();
    const where: any = {
      status: 'ACTIVE',
      supplier: { status: 'ACTIVE' },
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
        { OR: [{ validUntil: null }, { validUntil: { gte: now } }] },
      ],
    };
    if (processType) {
      where.approvalType = 'PROCESS';
      where.scope = { in: [processType, '*'] };
    } else {
      where.approvalType = { in: ['ASL', 'PROCESS'] };
    }

    const approval = await this.prisma.supplierApproval.findFirst({
      where,
      include: { supplier: true },
      orderBy: [{ validUntil: 'desc' }, { createdAt: 'desc' }],
    });
    if (!approval) {
      throw new BadRequestException(
        `外协工序 ${operationLabel} 未找到有效的批准供应商（${
          processType ? `过程 ${processType} 批准` : 'ASL 批准'
        }），请先在供应商批准中维护`,
      );
    }
    return approval.supplier;
  }

  /**
   * 派工时为外协工单创建外协订单（幂等）。
   * 供应商必须处于批准有效期内，特殊过程需对应过程批准。
   */
  async ensureOutsourcingOrderForWorkOrder(workOrderId: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    const existing = await this.prisma.outsourcingOrder.findFirst({ where: { workOrderId } });
    if (existing) {
      return existing;
    }

    const operation = workOrder.operationId
      ? await this.prisma.operation.findUnique({ where: { id: workOrder.operationId } })
      : null;
    const processType =
      operation?.specialProcessType || this.matchProcessType(operation?.name || workOrder.operationName);
    const operationLabel = `${workOrder.workOrderNo} · ${workOrder.operationNo} ${workOrder.operationName}`;

    const supplier = await this.resolveApprovedSupplier(
      operation?.outsourcingSupplierId,
      processType,
      operationLabel,
    );

    const plannedQty = Number(workOrder.plannedQty) || Number(workOrder.quantity) || 0;
    const unitPrice = operation?.outsourcingPrice ? Number(operation.outsourcingPrice) : 0;
    const estimatedCost = Number((plannedQty * unitPrice).toFixed(2));
    const orderNo = await this.numberingService.generateOutsourcingNo();

    const outsourcingOrder = await this.prisma.outsourcingOrder.create({
      data: {
        orderNo,
        supplierId: supplier.id,
        description: `工序 ${workOrder.operationNo} ${workOrder.operationName} 外协加工`,
        estimatedCost,
        status: 'CREATED',
        operationNo: workOrder.operationNo,
        processType,
        plannedQty,
        workOrderId: workOrder.id,
        salesOrderId: workOrder.salesOrderId || null,
        productionOrderId: workOrder.productionOrderId || null,
      },
    });

    await this.createRequiredDocuments(outsourcingOrder.id, processType);

    await this.auditService.log(
      userId,
      'CREATE_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      outsourcingOrder.id,
      null,
      {
        orderNo,
        workOrderId,
        supplierId: supplier.id,
        processType,
        plannedQty,
        reason: 'DISPATCH_OUTSOURCING_WORK_ORDER',
      },
    );

    return outsourcingOrder;
  }

  async createOutsourcingOrder(dto: CreateOutsourcingOrderDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    // 供应商批准门禁：特殊过程需过程批准（NADCAP/客户），通用外协需 ASL 覆盖
    const processType = await this.resolveProcessType(dto.workOrderId, dto.description);
    await this.supplierApprovalService.assertProcessApproved(dto.supplierId, processType);

    const orderNo = await this.numberingService.generateOutsourcingNo();

    const outsourcingOrder = await this.prisma.outsourcingOrder.create({
      data: {
        orderNo,
        supplierId: dto.supplierId,
        description: dto.description,
        estimatedCost: dto.estimatedCost,
        status: 'CREATED',
        operationNo: dto.operationNo || null,
        processType,
        plannedQty: dto.plannedQty ?? 0,
        // 自动关联销售订单 / 生产订单 / 外协工序工单
        workOrderId: dto.workOrderId || null,
        salesOrderId: dto.salesOrderId || null,
        productionOrderId: dto.productionOrderId || null,
        expectedReturnAt: dto.expectedReturnAt ? new Date(dto.expectedReturnAt) : null,
        remarks: dto.remarks || null,
      },
    });

    await this.createRequiredDocuments(outsourcingOrder.id, processType || dto.description);

    await this.auditService.log(
      userId,
      'CREATE_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      outsourcingOrder.id,
      null,
      { orderNo, ...dto },
    );

    return outsourcingOrder;
  }

  /** 按过程类型生成必需文件清单 */
  private async createRequiredDocuments(outsourcingOrderId: string, processName?: string | null) {
    const requiredDocuments = await this.getRequiredDocuments(processName || '');
    for (const docType of requiredDocuments) {
      await this.prisma.outsourcingDocument.create({
        data: {
          outsourcingOrderId,
          documentType: docType,
          documentNo: `DOC-${outsourcingOrderId.substring(0, 8)}-${docType.substring(0, 4)}`,
          fileName: '',
          filePath: '',
          isRequired: true,
          isUploaded: false,
        },
      });
    }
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
        workOrder: { select: { id: true, workOrderNo: true, operationName: true, status: true } },
        salesOrder: { select: { id: true, orderNo: true } },
        productionOrder: { select: { id: true, productionNo: true } },
        inspectionRecord: {
          select: { id: true, inspectionNo: true, inspectionType: true, result: true, inspectedAt: true, remarks: true },
        },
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
        workOrder: { select: { id: true, workOrderNo: true, operationName: true, status: true } },
        salesOrder: { select: { id: true, orderNo: true } },
        productionOrder: { select: { id: true, productionNo: true } },
        inspectionRecord: {
          select: { id: true, inspectionNo: true, inspectionType: true, result: true, inspectedAt: true, remarks: true },
        },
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
      description: outsourcingOrder.description,
    };

    const data: any = {};
    if (dto.status) data.status = dto.status;
    if (dto.status === 'SENT') {
      const processType = await this.resolveProcessType(
        outsourcingOrder.workOrderId,
        outsourcingOrder.description,
      );
      await this.supplierApprovalService.assertProcessApproved(
        outsourcingOrder.supplierId,
        processType,
      );
    }
    if (dto.actualCost !== undefined) data.actualCost = dto.actualCost;
    if (dto.expectedReturnAt) data.expectedReturnAt = new Date(dto.expectedReturnAt);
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

  /** 发外协：CREATED/PENDING -> SENT，登记发出数量与供应商批次 */
  async sendOutsourcingOrder(id: string, dto: SendOutsourcingOrderDto, userId: string) {
    const order = await this.prisma.outsourcingOrder.findUnique({
      where: { id },
      include: { workOrder: { select: { plannedQty: true, quantity: true } } },
    });
    if (!order) {
      throw new NotFoundException('外协订单不存在');
    }
    if (!['CREATED', 'PENDING'].includes(order.status)) {
      throw new BadRequestException('仅待发外协的订单可以发出');
    }

    const plannedQty =
      Number(order.plannedQty) ||
      Number(order.workOrder?.plannedQty) ||
      Number(order.workOrder?.quantity) ||
      0;
    const sentQty = dto.sentQty !== undefined ? Number(dto.sentQty) : plannedQty;
    if (!Number.isFinite(sentQty) || sentQty <= 0) {
      throw new BadRequestException('发出数量必须大于 0');
    }
    if (plannedQty > 0 && sentQty > plannedQty) {
      throw new BadRequestException(`发出数量 ${sentQty} 不能大于计划数量 ${plannedQty}`);
    }

    // 发外前再次校验供应商批准（可能在创建后过期或被撤销）
    const processType = await this.resolveProcessType(order.workOrderId, order.description);
    await this.supplierApprovalService.assertProcessApproved(order.supplierId, processType);

    const data: any = {
      status: 'SENT',
      sentAt: new Date(),
      sentQty,
      plannedQty: plannedQty || sentQty,
    };
    if (dto.supplierLotNo) data.supplierLotNo = dto.supplierLotNo;
    if (dto.heatNo) data.heatNo = dto.heatNo;
    if (dto.remarks) data.remarks = dto.remarks;

    await this.prisma.outsourcingOrder.update({ where: { id }, data });

    await this.auditService.log(
      userId,
      'SEND_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      id,
      { status: order.status },
      { status: 'SENT', sentQty, supplierLotNo: dto.supplierLotNo, heatNo: dto.heatNo },
    );

    return this.findOutsourcingOrder(id);
  }

  /**
   * 外协回厂：SENT -> RETURNED，登记回厂/报废数量与批次，并创建回厂检验记录。
   * 强制文件齐套检查：必需文件未全部上传时拒绝回厂。
   */
  async returnOutsourcingOrder(id: string, dto: ReturnOutsourcingOrderDto, userId: string) {
    const order = await this.prisma.outsourcingOrder.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException('外协订单不存在');
    }
    if (order.status !== 'SENT') {
      throw new BadRequestException('仅已发出的外协订单可以登记回厂');
    }

    const returnedQty = Number(dto.returnedQty);
    if (!Number.isFinite(returnedQty) || returnedQty <= 0) {
      throw new BadRequestException('回厂数量必须大于 0');
    }
    const scrapQty = dto.scrapQty !== undefined ? Number(dto.scrapQty) : 0;
    if (!Number.isFinite(scrapQty) || scrapQty < 0) {
      throw new BadRequestException('报废数量不能为负数');
    }
    const sentQty = Number(order.sentQty);
    if (sentQty > 0 && returnedQty + scrapQty > sentQty) {
      throw new BadRequestException(
        `回厂数量 ${returnedQty} + 报废数量 ${scrapQty} 不能大于发出数量 ${sentQty}`,
      );
    }

    const check = await this.checkDocumentsComplete(id);
    if (!check.allRequiredUploaded) {
      throw new BadRequestException(
        `外协文件未齐套：已上传 ${check.uploadedCount}/${check.totalRequired} 份必需文件，请补齐后再回厂`,
      );
    }

    const inspectionNo = await this.numberingService.generateInspectionNo();
    const inspection = await this.prisma.inspectionRecord.create({
      data: {
        inspectionNo,
        sourceType: 'OUTSOURCING',
        sourceId: order.id,
        workOrderId: order.workOrderId,
        operationNo: order.operationNo,
        inspectionType: 'OUTSOURCING_RETURN',
        inspectorId: userId,
        result: 'PENDING',
        remarks: `外协回厂检验 ${order.orderNo}`,
      },
    });

    await this.prisma.outsourcingOrder.update({
      where: { id },
      data: {
        status: 'RETURNED',
        returnedAt: new Date(),
        returnedQty,
        scrapQty,
        supplierLotNo: dto.supplierLotNo || order.supplierLotNo,
        heatNo: dto.heatNo || order.heatNo,
        actualCost: dto.actualCost ?? order.actualCost,
        remarks: dto.remarks || order.remarks,
        inspectionRecordId: inspection.id,
        inspectionResult: 'PENDING',
      },
    });

    await this.auditService.log(
      userId,
      'RETURN_OUTSOURCING_ORDER',
      'OutsourcingOrder',
      id,
      { status: order.status },
      {
        status: 'RETURNED',
        returnedQty,
        scrapQty,
        inspectionNo,
        actualCost: dto.actualCost,
      },
    );

    return this.findOutsourcingOrder(id);
  }

  /** 完成外协回厂检验：合格/让步放行可继续流转，不合格转拒收 */
  async completeReturnInspection(
    id: string,
    dto: CompleteOutsourcingInspectionDto,
    userId: string,
  ) {
    const order = await this.prisma.outsourcingOrder.findUnique({ where: { id } });
    if (!order) {
      throw new NotFoundException('外协订单不存在');
    }
    if (!['RETURNED', 'REJECTED'].includes(order.status)) {
      throw new BadRequestException('仅已回厂的外协订单可以登记回厂检验结论');
    }
    if (!order.inspectionRecordId) {
      throw new BadRequestException('该外协订单缺少回厂检验记录，无法登记结论');
    }
    if (!['PENDING', 'FAILED'].includes(order.inspectionResult || 'PENDING')) {
      throw new BadRequestException('该外协回厂检验已完成，不可重复登记');
    }
    if (!['PASSED', 'WAIVED', 'FAILED'].includes(dto.result)) {
      throw new BadRequestException('检验结论必须为合格、让步放行或不合格');
    }

    await this.prisma.inspectionRecord.update({
      where: { id: order.inspectionRecordId },
      data: {
        result: dto.result,
        inspectedAt: new Date(),
        remarks: dto.remarks || undefined,
      },
    });

    await this.prisma.outsourcingOrder.update({
      where: { id },
      data: {
        inspectionResult: dto.result,
        status: dto.result === 'FAILED' ? 'REJECTED' : 'RETURNED',
      },
    });

    await this.auditService.log(
      userId,
      'COMPLETE_OUTSOURCING_INSPECTION',
      'OutsourcingOrder',
      id,
      { inspectionResult: order.inspectionResult },
      { inspectionResult: dto.result, remarks: dto.remarks },
    );

    return this.findOutsourcingOrder(id);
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
          fileName: dto.fileName || document.fileName,
          filePath: dto.filePath || document.filePath,
          documentNo: dto.documentNo || document.documentNo,
          uploadedBy: userId,
          uploadedAt: new Date(),
        },
      });
    } else {
      await this.prisma.outsourcingDocument.create({
        data: {
          outsourcingOrderId: dto.outsourcingOrderId,
          documentType: dto.documentType,
          documentNo: dto.documentNo || `DOC-${dto.outsourcingOrderId.substring(0, 8)}-${Date.now()}`,
          fileName: dto.fileName || 'uploaded_file',
          filePath: dto.filePath || '/uploads/',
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
