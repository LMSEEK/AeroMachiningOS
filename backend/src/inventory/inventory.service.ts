import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { Decimal } from '@prisma/client/runtime/library';

export interface CreateMaterialLotDto {
  materialId: string;
  supplierId?: string;
  heatNo?: string;
  certificateNo?: string;
  quantity: number;
}

export interface UpdateMaterialLotDto {
  quantity?: number;
  availableQty?: number;
  status?: string;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createLot(dto: CreateMaterialLotDto, userId: string) {
    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const supplierCode = dto.supplierId ? (await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } }))?.code : 'UNKNOWN';
    const lotNo = await this.numberingService.generateLotNo(material.code, supplierCode);

    const lot = await this.prisma.materialLot.create({
      data: {
        lotNo,
        materialId: dto.materialId,
        supplierId: dto.supplierId,
        heatNo: dto.heatNo,
        certificateNo: dto.certificateNo,
        quantity: dto.quantity,
        availableQty: dto.quantity,
        status: 'PENDING_INSPECTION',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_MATERIAL_LOT',
      'MaterialLot',
      lot.id,
      null,
      { lotNo, ...dto },
    );

    return lot;
  }

  async findLots(materialId?: string, status?: string) {
    const where: any = {};
    if (materialId) where.materialId = materialId;
    if (status) where.status = status;

    return this.prisma.materialLot.findMany({
      where,
      include: { material: true },
      orderBy: { receivedDate: 'desc' },
    });
  }

  async findLot(id: string) {
    const lot = await this.prisma.materialLot.findUnique({
      where: { id },
      include: { material: true },
    });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }
    return lot;
  }

  async updateLot(id: string, dto: UpdateMaterialLotDto, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }

    const oldValue = {
      quantity: lot.quantity,
      availableQty: lot.availableQty,
      status: lot.status,
    };

    const updated = await this.prisma.materialLot.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_MATERIAL_LOT',
      'MaterialLot',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async approveLot(id: string, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }

    await this.prisma.materialLot.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    await this.auditService.log(
      userId,
      'APPROVE_MATERIAL_LOT',
      'MaterialLot',
      id,
      { status: lot.status },
      { status: 'APPROVED' },
    );

    return this.findLot(id);
  }

  async issueMaterial(lotId: string, quantity: number, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id: lotId } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }

    if (lot.availableQty.toNumber() < quantity) {
      throw new NotFoundException('可用数量不足');
    }

    const newAvailableQty = lot.availableQty.toNumber() - quantity;

    await this.prisma.materialLot.update({
      where: { id: lotId },
      data: { availableQty: newAvailableQty },
    });

    await this.auditService.log(
      userId,
      'ISSUE_MATERIAL',
      'MaterialLot',
      lotId,
      { availableQty: lot.availableQty },
      { availableQty: newAvailableQty, issuedQty: quantity },
    );

    return this.findLot(lotId);
  }

  async returnMaterial(lotId: string, quantity: number, userId: string) {
    const lot = await this.prisma.materialLot.findUnique({ where: { id: lotId } });
    if (!lot) {
      throw new NotFoundException('批次不存在');
    }

    const newAvailableQty = lot.availableQty.toNumber() + quantity;

    await this.prisma.materialLot.update({
      where: { id: lotId },
      data: { availableQty: newAvailableQty },
    });

    await this.auditService.log(
      userId,
      'RETURN_MATERIAL',
      'MaterialLot',
      lotId,
      { availableQty: lot.availableQty },
      { availableQty: newAvailableQty, returnedQty: quantity },
    );

    return this.findLot(lotId);
  }

  async getInventorySummary() {
    const summary = await this.prisma.materialLot.aggregate({
      _sum: { quantity: true, availableQty: true },
      where: { status: 'APPROVED' },
    });

    const materialStats = await this.prisma.materialLot.groupBy({
      by: ['materialId'],
      _sum: { quantity: true, availableQty: true },
      where: { status: 'APPROVED' },
    });

    return {
      totalQuantity: summary._sum.quantity || 0,
      totalAvailable: summary._sum.availableQty || 0,
      materialStats,
    };
  }
}
