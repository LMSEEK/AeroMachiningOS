import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateInspectionDto {
  sourceType: string;
  sourceId: string;
  workOrderId?: string;
  inspectionType: string;
  inspectorId?: string;
  remarks?: string;
}

export interface CreateDefectDto {
  inspectionRecordId: string;
  defectCode: string;
  description: string;
  quantity: number;
  severity?: string;
}

export interface CreateNonconformanceDto {
  sourceType: string;
  sourceId: string;
  description: string;
  responsibleDept?: string;
}

export interface UpdateNonconformanceDto {
  disposition?: string;
  status?: string;
}

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async createInspection(dto: CreateInspectionDto, userId: string) {
    const inspectionNo = await this.numberingService.generateInspectionNo();

    const inspection = await this.prisma.inspectionRecord.create({
      data: {
        inspectionNo,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        workOrderId: dto.workOrderId,
        inspectionType: dto.inspectionType,
        inspectorId: dto.inspectorId || userId,
        result: 'PENDING',
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_INSPECTION',
      'InspectionRecord',
      inspection.id,
      null,
      { inspectionNo, ...dto },
    );

    return inspection;
  }

  async findInspections(sourceType?: string, sourceId?: string, inspectionType?: string) {
    const where: any = {};
    if (sourceType) where.sourceType = sourceType;
    if (sourceId) where.sourceId = sourceId;
    if (inspectionType) where.inspectionType = inspectionType;

    return this.prisma.inspectionRecord.findMany({
      where,
      include: { workOrder: true, defects: true },
      orderBy: { inspectedAt: 'desc' },
    });
  }

  async findInspection(id: string) {
    const inspection = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { workOrder: true, defects: true },
    });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }
    return inspection;
  }

  async approveInspection(id: string, defects: CreateDefectDto[], userId: string) {
    const inspection = await this.prisma.inspectionRecord.findUnique({ where: { id } });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }

    const hasDefects = defects && defects.length > 0;
    const result = hasDefects ? 'FAILED' : 'PASSED';

    for (const defectDto of defects) {
      await this.prisma.defect.create({
        data: defectDto,
      });
    }

    await this.prisma.inspectionRecord.update({
      where: { id },
      data: { result },
    });

    if (inspection.workOrderId && result === 'PASSED') {
      await this.prisma.workOrder.update({
        where: { id: inspection.workOrderId },
        data: { status: 'COMPLETED' },
      });
    }

    await this.auditService.log(
      userId,
      'APPROVE_INSPECTION',
      'InspectionRecord',
      id,
      { result: inspection.result },
      { result, defectCount: defects?.length || 0 },
    );

    return this.findInspection(id);
  }

  async createNonconformance(dto: CreateNonconformanceDto, userId: string) {
    const ncrNo = `NCR-${Date.now().toString().slice(-8)}`;

    const ncr = await this.prisma.nonconformance.create({
      data: {
        ncrNo,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        description: dto.description,
        responsibleDept: dto.responsibleDept,
        status: 'OPEN',
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_NONCONFORMANCE',
      'Nonconformance',
      ncr.id,
      null,
      { ncrNo, ...dto },
    );

    return ncr;
  }

  async findNonconformances(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.nonconformance.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findNonconformance(id: string) {
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }
    return ncr;
  }

  async updateNonconformance(id: string, dto: UpdateNonconformanceDto, userId: string) {
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }

    const oldValue = {
      disposition: ncr.disposition,
      status: ncr.status,
    };

    const updated = await this.prisma.nonconformance.update({
      where: { id },
      data: {
        ...dto,
        closedAt: dto.status === 'CLOSED' ? new Date() : undefined,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_NONCONFORMANCE',
      'Nonconformance',
      id,
      oldValue,
      dto,
    );

    return updated;
  }
}