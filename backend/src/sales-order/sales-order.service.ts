import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateSalesOrderDto {
  customerId: string;
  customerPoNo?: string;
  productId?: string;
  productRevisionId?: string;
  quantity: number;
  unitPrice: number;
  requiredDate: string;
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
        requiredDate: new Date(dto.requiredDate),
        paymentTerms: dto.paymentTerms,
        deliveryAddress: dto.deliveryAddress,
        status: 'CREATED',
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
      data: { status: 'REVIEWING' },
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
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    await this.prisma.salesOrder.update({
      where: { id },
      data: { status: 'RELEASED' },
    });

    await this.auditService.log(
      userId,
      'RELEASE_SALES_ORDER',
      'SalesOrder',
      id,
      { status: salesOrder.status },
      { status: 'RELEASED' },
    );

    return this.findOne(id);
  }

  async closeOrder(id: string, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    await this.prisma.salesOrder.update({
      where: { id },
      data: { status: 'CLOSED' },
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
