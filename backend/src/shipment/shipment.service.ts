import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateShipmentDto {
  salesOrderId: string;
  logisticsNo?: string;
  remarks?: string;
}

export interface UpdateShipmentDto {
  status?: string;
  logisticsNo?: string;
  remarks?: string;
}

@Injectable()
export class ShipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createShipment(dto: CreateShipmentDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id: dto.salesOrderId },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const shipmentNo = await this.numberingService.generateShipmentNo();

    const shipment = await this.prisma.shipment.create({
      data: {
        shipmentNo,
        salesOrderId: dto.salesOrderId,
        status: 'READY',
        logisticsNo: dto.logisticsNo,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_SHIPMENT',
      'Shipment',
      shipment.id,
      null,
      { shipmentNo, ...dto },
    );

    return shipment;
  }

  async findShipments(salesOrderId?: string, status?: string) {
    const where: any = {};
    if (salesOrderId) where.salesOrderId = salesOrderId;
    if (status) where.status = status;

    return this.prisma.shipment.findMany({
      where,
      include: { salesOrder: { include: { customer: true } } },
      orderBy: { shippedAt: 'desc' },
    });
  }

  async findShipment(id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: { salesOrder: { include: { customer: true } } },
    });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    return shipment;
  }

  async updateShipment(id: string, dto: UpdateShipmentDto, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }

    const oldValue = {
      status: shipment.status,
      logisticsNo: shipment.logisticsNo,
    };

    const data: any = { ...dto };
    if (dto.status === 'SHIPPED') {
      data.shippedAt = new Date();
    } else if (dto.status === 'SIGNED') {
      data.signedAt = new Date();
    }

    const updated = await this.prisma.shipment.update({
      where: { id },
      data,
    });

    await this.auditService.log(
      userId,
      'UPDATE_SHIPMENT',
      'Shipment',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async deleteShipment(id: string, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }

    if (shipment.status !== 'READY') {
      throw new Error('只能删除待发货状态的发货单');
    }

    await this.prisma.shipment.delete({ where: { id } });

    await this.auditService.log(
      userId,
      'DELETE_SHIPMENT',
      'Shipment',
      id,
      { shipmentNo: shipment.shipmentNo },
      null,
    );

    return { success: true };
  }
}
