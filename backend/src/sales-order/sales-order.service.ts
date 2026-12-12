import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import {
  SALES_ORDER_STATUS,
  PRODUCTION_ORDER_STATUS,
  WORK_ORDER_STATUS,
} from '../common/constants/status.constants';

export interface CreateSalesOrderDto {
  customerId: string;
  customerPoNo?: string;
  productId?: string;
  productRevisionId?: string;
  quantity: number;
  unitPrice: number;
  requiredDate?: string;
  paymentTerms?: string;
  deliveryAddress?: string;
}

export interface UpdateSalesOrderDto {
  customerPoNo?: string;
  productId?: string;
  productRevisionId?: string;
  quantity?: number;
  unitPrice?: number;
  requiredDate?: string;
  paymentTerms?: string;
  deliveryAddress?: string;
  status?: string;
}

@Injectable()
export class SalesOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateSalesOrderDto, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) {
      throw new NotFoundException('客户不存在');
    }

    const orderNo = await this.numberingService.generateOrderNo(customer.code);
    const totalAmount = dto.quantity * dto.unitPrice;

    const salesOrder = await this.prisma.salesOrder.create({
      data: {
        orderNo,
        customerId: dto.customerId,
        customerPoNo: dto.customerPoNo,
        productId: dto.productId,
        productRevisionId: dto.productRevisionId,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        totalAmount,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        paymentTerms: dto.paymentTerms,
        deliveryAddress: dto.deliveryAddress,
        status: SALES_ORDER_STATUS.CREATED,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_SALES_ORDER',
      'SalesOrder',
      salesOrder.id,
      null,
      { orderNo, ...dto, totalAmount },
    );

    return salesOrder;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.salesOrder.findMany({
      where,
      include: {
        customer: true,
        workOrders: true,
        shipments: true,
        invoices: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        workOrders: true,
        shipments: true,
        invoices: true,
      },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }
    return salesOrder;
  }

  async findByOrderNo(orderNo: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { orderNo },
      include: { customer: true },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }
    return salesOrder;
  }

  async update(id: string, dto: UpdateSalesOrderDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const oldValue = {
      customerPoNo: salesOrder.customerPoNo,
      productId: salesOrder.productId,
      productRevisionId: salesOrder.productRevisionId,
      quantity: salesOrder.quantity,
      unitPrice: salesOrder.unitPrice,
      totalAmount: salesOrder.totalAmount,
      requiredDate: salesOrder.requiredDate,
      paymentTerms: salesOrder.paymentTerms,
      deliveryAddress: salesOrder.deliveryAddress,
      status: salesOrder.status,
    };

    const quantity = dto.quantity ?? salesOrder.quantity.toNumber();
    const unitPrice = dto.unitPrice ?? salesOrder.unitPrice.toNumber();
    const totalAmount = quantity * unitPrice;

    const updated = await this.prisma.salesOrder.update({
      where: { id },
      data: {
        ...dto,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : undefined,
        totalAmount,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_SALES_ORDER',
      'SalesOrder',
      id,
      oldValue,
      { ...dto, totalAmount },
    );

    return updated;
  }

  async submitReview(id: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    await this.prisma.salesOrder.update({
      where: { id },
      data: { status: SALES_ORDER_STATUS.REVIEWING },
    });

    await this.auditService.log(
      userId,
      'SUBMIT_SALES_ORDER_REVIEW',
      'SalesOrder',
      id,
      { status: salesOrder.status },
      { status: 'REVIEWING' },
    );

    return this.findOne(id);
  }

  async releaseOrder(id: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id },
      include: {
        product: true,
        productRevision: {
          include: {
            routings: {
              where: { status: 'RELEASED' },
              include: { operations: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    await this.prisma.salesOrder.update({
      where: { id },
      data: { status: SALES_ORDER_STATUS.RELEASED },
    });

    await this.auditService.log(
      userId,
      'RELEASE_SALES_ORDER',
      'SalesOrder',
      id,
      { status: salesOrder.status },
      { status: 'RELEASED' },
    );

    const generationResult = await this.generateProductionFromRouting(id, userId);

    return {
      ...(await this.findOne(id)),
      productionGeneration: generationResult,
    };
  }

  async generateProductionFromRouting(salesOrderId: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id: salesOrderId },
      include: {
        product: true,
        productRevision: {
          include: {
            routings: {
              where: { status: 'RELEASED' },
              include: { operations: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        productionOrders: true,
      },
    });

    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    if (salesOrder.productionOrders.length > 0) {
      return {
        success: true,
        message: '该订单已存在生产订单，跳过自动生成',
        productionOrder: salesOrder.productionOrders[0],
        workOrders: [],
        skipped: true,
      };
    }

    if (!salesOrder.productRevision?.routings || salesOrder.productRevision.routings.length === 0) {
      if (!salesOrder.productId) {
        return {
          success: false,
          message: '订单未关联产品，无法生成生产订单',
          productionOrder: null,
          workOrders: [],
          skipped: true,
        };
      }

      const productionNo = await this.numberingService.generateProductionNo(salesOrder.orderNo);
      const productionOrder = await this.prisma.productionOrder.create({
        data: {
          productionNo,
          salesOrderId,
          productId: salesOrder.productId,
          productRevisionId: salesOrder.productRevisionId,
          plannedQty: salesOrder.quantity,
          status: PRODUCTION_ORDER_STATUS.CREATED,
        },
      });

      await this.auditService.log(
        userId,
        'AUTO_CREATE_PRODUCTION_ORDER',
        'ProductionOrder',
        productionOrder.id,
        null,
        { productionNo, salesOrderId, reason: 'NO_ROUTING_MANUAL_CREATE' },
      );

      return {
        success: true,
        message: '已创建生产订单（无工艺路线，请手动创建工单）',
        productionOrder,
        workOrders: [],
        skipped: false,
      };
    }

    const routing = salesOrder.productRevision.routings[0];
    const productionNo = await this.numberingService.generateProductionNo(salesOrder.orderNo);
    const keyCharacteristics = await this.prisma.productCharacteristic.findMany({
      where: {
        productRevisionId: salesOrder.productRevisionId,
        status: 'ACTIVE',
        category: { in: ['CRITICAL', 'KEY'] },
      },
    });

    const result = await this.prisma.$transaction(async (tx) => {
      const productionOrder = await tx.productionOrder.create({
        data: {
          productionNo,
          salesOrderId,
          productId: salesOrder.productId,
          productRevisionId: salesOrder.productRevisionId,
          plannedQty: salesOrder.quantity,
          status: PRODUCTION_ORDER_STATUS.CREATED,
        },
      });

      const workOrders = [];
      const sortedOperations = routing.operations.sort((a, b) => a.sequenceNo.toNumber() - b.sequenceNo.toNumber());

      for (const operation of sortedOperations) {
        const sequenceInt = Math.round(operation.sequenceNo.toNumber());
        const workOrderNo = await this.numberingService.generateWorkOrderNo(productionNo, sequenceInt);

        const workOrder = await tx.workOrder.create({
          data: {
            workOrderNo,
            productionOrderId: productionOrder.id,
            salesOrderId,
            productId: salesOrder.productId || '',
            operationNo: operation.operationNo,
            operationName: operation.name,
            routingId: routing.id,
            operationId: operation.id,
            workCenter: operation.workCenter,
            standardHours: operation.standardHours,
            inspectionRequired: operation.inspectionRequired ?? false,
            isKeyOperation: operation.isKeyOperation ?? false,
            isSpecialProcess: operation.isSpecialProcess ?? false,
            keyCharacteristicCount: keyCharacteristics.filter(
              (item) => item.operationNo === operation.operationNo,
            ).length,
            sequenceNo: operation.sequenceNo,
            quantity: salesOrder.quantity,
            plannedQty: salesOrder.quantity,
            isOutsourcing: operation.isOutsourcing ?? false,
            status: WORK_ORDER_STATUS.CREATED,
          },
        });

        workOrders.push(workOrder);
      }

      return { productionOrder, workOrders };
    });

    await this.auditService.log(
      userId,
      'AUTO_GENERATE_PRODUCTION_FROM_ROUTING',
      'ProductionOrder',
      result.productionOrder.id,
      null,
      {
        productionNo,
        salesOrderId,
        routingNo: routing.routingNo,
        workOrderCount: result.workOrders.length,
        operationNos: result.workOrders.map((wo) => wo.operationNo),
      },
    );

    for (const wo of result.workOrders) {
      await this.auditService.log(
        userId,
        'AUTO_CREATE_WORK_ORDER',
        'WorkOrder',
        wo.id,
        null,
        { workOrderNo: wo.workOrderNo, productionNo },
      );
    }

    return {
      success: true,
      message: `已从工艺路线 ${routing.routingNo} 自动生成生产订单 + ${result.workOrders.length} 个工单`,
      productionOrder: result.productionOrder,
      workOrders: result.workOrders,
      routingNo: routing.routingNo,
      operationCount: result.workOrders.length,
      skipped: false,
    };
  }

  async closeOrder(id: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    await this.prisma.salesOrder.update({
      where: { id },
      data: { status: SALES_ORDER_STATUS.CLOSED },
    });

    await this.auditService.log(
      userId,
      'CLOSE_SALES_ORDER',
      'SalesOrder',
      id,
      { status: salesOrder.status },
      { status: 'CLOSED' },
    );

    return this.findOne(id);
  }
}
