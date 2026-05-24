import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateProductionOrderDto {
  salesOrderId: string;
  productId?: string;
  productRevisionId?: string;
  plannedQty: number;
  plannedStart?: string;
  plannedEnd?: string;
}

export interface CreateWorkOrderDto {
  productionOrderId: string;
  operationNo: string;
  operationName: string;
  sequenceNo: number;
  equipmentId?: string;
  plannedQty: number;
}

export interface ProductionReportDto {
  workOrderId: string;
  operatorId?: string;
  equipmentId?: string;
  goodQty: number;
  defectQty: number;
  remarks?: string;
}

@Injectable()
export class ProductionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createProductionOrder(dto: CreateProductionOrderDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id: dto.salesOrderId } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const productionNo = await this.numberingService.generateProductionNo(salesOrder.orderNo);

    const productionOrder = await this.prisma.productionOrder.create({
      data: {
        productionNo,
        salesOrderId: dto.salesOrderId,
        productId: dto.productId,
        productRevisionId: dto.productRevisionId,
        plannedQty: dto.plannedQty,
        plannedStart: dto.plannedStart ? new Date(dto.plannedStart) : null,
        plannedEnd: dto.plannedEnd ? new Date(dto.plannedEnd) : null,
        status: 'CREATED',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_PRODUCTION_ORDER',
      'ProductionOrder',
      productionOrder.id,
      null,
      { productionNo, ...dto },
    );

    return productionOrder;
  }

  async findProductionOrders(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.productionOrder.findMany({
      where,
      include: {
        salesOrder: { include: { customer: true } },
        workOrders: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findProductionOrder(id: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({
      where: { id },
      include: {
        salesOrder: { include: { customer: true } },
        workOrders: true,
      },
    });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }
    return productionOrder;
  }

  async releaseProductionOrder(id: string, userId: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({ where: { id } });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }

    await this.prisma.productionOrder.update({
      where: { id },
      data: { status: 'RELEASED', actualStart: new Date() },
    });

    await this.auditService.log(
      userId,
      'RELEASE_PRODUCTION_ORDER',
      'ProductionOrder',
      id,
      { status: productionOrder.status },
      { status: 'RELEASED' },
    );

    return this.findProductionOrder(id);
  }

  async createWorkOrder(dto: CreateWorkOrderDto, userId: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({ where: { id: dto.productionOrderId } });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }

    const workOrderNo = await this.numberingService.generateWorkOrderNo(productionOrder.productionNo, dto.sequenceNo);

    const workOrder = await this.prisma.workOrder.create({
      data: {
        workOrderNo,
        productionOrderId: dto.productionOrderId,
        salesOrderId: productionOrder.salesOrderId,
        productId: productionOrder.productId || '',
        operationNo: dto.operationNo,
        operationName: dto.operationName,
        sequenceNo: dto.sequenceNo,
        quantity: dto.plannedQty,
        equipmentId: dto.equipmentId,
        plannedQty: dto.plannedQty,
        status: 'CREATED',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_WORK_ORDER',
      'WorkOrder',
      workOrder.id,
      null,
      { workOrderNo, ...dto },
    );

    return workOrder;
  }

  async findWorkOrders(productionOrderId?: string, status?: string) {
    const where: any = {};
    if (productionOrderId) where.productionOrderId = productionOrderId;
    if (status) where.status = status;

    return this.prisma.workOrder.findMany({
      where,
      include: {
        productionOrder: { include: { salesOrder: { include: { customer: true } } } },
        equipment: true,
      },
      orderBy: { sequenceNo: 'asc' },
    });
  }

  async findWorkOrder(id: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id },
      include: {
        productionOrder: { include: { salesOrder: { include: { customer: true } } } },
        equipment: true,
        reports: true,
      },
    });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    return workOrder;
  }

  async dispatchWorkOrder(id: string, operatorId: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: 'DISPATCHED', operatorId },
    });

    await this.auditService.log(
      userId,
      'DISPATCH_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'DISPATCHED', operatorId },
    );

    return this.findWorkOrder(id);
  }

  async startWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: 'RUNNING', startedAt: new Date() },
    });

    await this.auditService.log(
      userId,
      'START_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'RUNNING' },
    );

    return this.findWorkOrder(id);
  }

  async completeWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date(), completedQty: workOrder.plannedQty },
    });

    await this.auditService.log(
      userId,
      'COMPLETE_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'COMPLETED' },
    );

    return this.findWorkOrder(id);
  }

  async reportProduction(dto: ProductionReportDto, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: dto.workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    const report = await this.prisma.productionReport.create({
      data: {
        workOrderId: dto.workOrderId,
        operatorId: dto.operatorId,
        equipmentId: dto.equipmentId,
        goodQty: dto.goodQty,
        defectQty: dto.defectQty,
        remarks: dto.remarks,
      },
    });

    const newGoodQty = workOrder.goodQty.toNumber() + dto.goodQty;
    const newDefectQty = workOrder.defectQty.toNumber() + dto.defectQty;

    await this.prisma.workOrder.update({
      where: { id: dto.workOrderId },
      data: { goodQty: newGoodQty, defectQty: newDefectQty },
    });

    await this.auditService.log(
      userId,
      'PRODUCTION_REPORT',
      'ProductionReport',
      report.id,
      null,
      dto,
    );

    return report;
  }
}
