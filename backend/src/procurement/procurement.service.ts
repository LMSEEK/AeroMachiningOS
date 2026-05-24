import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreatePurchaseOrderDto {
  supplierId: string;
  requiredDate?: string;
}

export interface CreatePurchaseOrderItemDto {
  purchaseOrderId: string;
  materialId: string;
  quantity: number;
  unitPrice: number;
}

export interface UpdatePurchaseOrderDto {
  requiredDate?: string;
  status?: string;
}

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    const poNo = await this.numberingService.generatePoNo();

    const purchaseOrder = await this.prisma.purchaseOrder.create({
      data: {
        poNo,
        supplierId: dto.supplierId,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        status: 'CREATED',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_PURCHASE_ORDER',
      'PurchaseOrder',
      purchaseOrder.id,
      null,
      { poNo, ...dto },
    );

    return purchaseOrder;
  }

  async findPurchaseOrders(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.purchaseOrder.findMany({
      where,
      include: { supplier: true, items: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPurchaseOrder(id: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { supplier: true, items: true },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    return purchaseOrder;
  }

  async findByPoNo(poNo: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { poNo },
      include: { supplier: true, items: true },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    return purchaseOrder;
  }

  async addPurchaseOrderItem(dto: CreatePurchaseOrderItemDto, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id: dto.purchaseOrderId } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const item = await this.prisma.purchaseOrderItem.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'ADD_PURCHASE_ORDER_ITEM',
      'PurchaseOrderItem',
      item.id,
      null,
      dto,
    );

    return item;
  }

  async updatePurchaseOrder(id: string, dto: UpdatePurchaseOrderDto, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    const oldValue = {
      requiredDate: purchaseOrder.requiredDate,
      status: purchaseOrder.status,
    };

    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        ...dto,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : undefined,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async submitPurchaseOrder(id: string, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'SUBMITTED' },
    });

    await this.auditService.log(
      userId,
      'SUBMIT_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status },
      { status: 'SUBMITTED' },
    );

    return this.findPurchaseOrder(id);
  }

  async receivePurchaseOrder(id: string, items: { itemId: string; receivedQty: number }[], userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    for (const item of items) {
      const poItem = await this.prisma.purchaseOrderItem.findUnique({ where: { id: item.itemId } });
      if (!poItem) {
        throw new NotFoundException(`采购订单行项不存在: ${item.itemId}`);
      }

      const newReceivedQty = poItem.receivedQty.toNumber() + item.receivedQty;
      await this.prisma.purchaseOrderItem.update({
        where: { id: item.itemId },
        data: { receivedQty: newReceivedQty },
      });
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'RECEIVED' },
    });

    await this.auditService.log(
      userId,
      'RECEIVE_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status },
      { status: 'RECEIVED', receivedItems: items },
    );

    return this.findPurchaseOrder(id);
  }
}