import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { SignatureService } from '../common/services/signature.service';

export interface CreateFaiDto {
  workOrderId?: string;
  productRevisionId?: string;
  faiType?: string;
  reason?: string;
  lotNo?: string;
  serialNo?: string;
  previousFaiId?: string;
  remarks?: string;
}

export interface UpdateFaiDto {
  faiType?: string;
  reason?: string;
  lotNo?: string;
  serialNo?: string;
  previousFaiId?: string;
  remarks?: string;
}

export interface FaiCharacteristicDto {
  characteristicNo: string;
  name: string;
  requirement?: string;
  category?: string;
  operationNo?: string;
  sampleQty?: number;
}

export interface UpdateFaiCharacteristicDto {
  measuredValues?: string;
  result?: string;
  remarks?: string;
  sampleQty?: number;
}

export interface FaiProcessDto {
  processType?: string;
  name: string;
  specification?: string;
  supplierName?: string;
  certificateNo?: string;
  result?: string;
  remarks?: string;
}

const FAI_TYPES = ['FULL', 'PARTIAL', 'DELTA'];
const FAI_RESULTS = ['PENDING', 'PASSED', 'FAILED'];

/**
 * AS9102 首件检验（FAI）：
 * Form 1 报告头信息、Form 2 材料/特殊过程、Form 3 特性逐项实测；
 * 提交前要求全部特性已判定，批准前不允许存在不合格项。
 */
@Injectable()
export class FaiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly signatureService: SignatureService,
  ) {}

  async create(dto: CreateFaiDto, userId: string) {
    let productId: string;
    let productRevisionId: string | null | undefined = dto.productRevisionId;
    let productionOrderId: string | null = null;
    let salesOrderId: string | null = null;
    let workOrder: any = null;

    if (dto.workOrderId) {
      workOrder = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
        include: { productionOrder: true },
      });
      if (!workOrder) {
        throw new NotFoundException('工单不存在');
      }
      productId = workOrder.productId;
      productionOrderId = workOrder.productionOrderId;
      salesOrderId = workOrder.salesOrderId;
      productRevisionId =
        workOrder.productionOrder?.productRevisionId || dto.productRevisionId || null;
    } else {
      if (!dto.productRevisionId) {
        throw new BadRequestException('必须选择工单或产品版本');
      }
      const revision = await this.prisma.productRevision.findUnique({
        where: { id: dto.productRevisionId },
      });
      if (!revision) {
        throw new NotFoundException('产品版本不存在');
      }
      productId = revision.productId;
    }

    const faiType = dto.faiType || 'FULL';
    if (!FAI_TYPES.includes(faiType)) {
      throw new BadRequestException('FAI 类型仅支持 FULL / PARTIAL / DELTA');
    }

    const faiNo = await this.numberingService.generateFaiNo();

    // Form 3：自动带出该版本的工程特性清单
    const characteristics = productRevisionId
      ? await this.prisma.productCharacteristic.findMany({
          where: { productRevisionId, status: 'ACTIVE' },
          orderBy: [{ operationNo: 'asc' }, { characteristicNo: 'asc' }],
        })
      : [];

    // Form 2：自动带出路线中的特殊过程
    let processRows: any[] = [];
    if (workOrder?.routingId) {
      const operations = await this.prisma.operation.findMany({
        where: { routingId: workOrder.routingId, isSpecialProcess: true },
        orderBy: { sequenceNo: 'asc' },
      });
      processRows = operations.map((op) => ({
        processType: 'SPECIAL_PROCESS',
        name: `${op.operationNo} ${op.name}`,
        specification: op.specialProcessType || op.processApprovalNo || undefined,
        result: 'PENDING',
      }));
    }

    const report = await this.prisma.faiReport.create({
      data: {
        faiNo,
        productId,
        productRevisionId,
        workOrderId: dto.workOrderId,
        productionOrderId,
        salesOrderId,
        lotNo: dto.lotNo,
        serialNo: dto.serialNo,
        faiType,
        reason: dto.reason,
        previousFaiId: dto.previousFaiId,
        remarks: dto.remarks,
        status: 'DRAFT',
        preparedById: userId,
        preparedAt: new Date(),
        characteristics: characteristics.length
          ? {
              create: characteristics.map((item) => ({
                characteristicId: item.id,
                characteristicNo: item.characteristicNo,
                name: item.name,
                requirement: item.requirement,
                category: item.category,
                operationNo: item.operationNo,
                result: 'PENDING',
              })),
            }
          : undefined,
        processes: processRows.length ? { create: processRows } : undefined,
      },
      include: {
        product: true,
        productRevision: true,
        workOrder: true,
        characteristics: true,
        processes: true,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_FAI',
      'FaiReport',
      report.id,
      null,
      { faiNo, faiType, workOrderId: dto.workOrderId, productRevisionId, characteristicCount: characteristics.length },
    );

    return report;
  }

  async findAll(status?: string, productId?: string, workOrderId?: string) {
    const where: any = {};
    if (status) where.status = status;
    if (productId) where.productId = productId;
    if (workOrderId) where.workOrderId = workOrderId;

    const reports = await this.prisma.faiReport.findMany({
      where,
      include: {
        product: true,
        productRevision: true,
        workOrder: true,
        _count: { select: { characteristics: true, processes: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return this.fillUserNames(reports);
  }

  async findOne(id: string) {
    const report = await this.prisma.faiReport.findUnique({
      where: { id },
      include: {
        product: true,
        productRevision: {
          include: {
            documents: { where: { type: 'DRAWING' } },
          },
        },
        workOrder: {
          include: {
            salesOrder: {
              include: { customer: true },
            },
          },
        },
        characteristics: {
          orderBy: [{ operationNo: 'asc' }, { characteristicNo: 'asc' }],
        },
        processes: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!report) {
      throw new NotFoundException('FAI 报告不存在');
    }
    const [filled] = await this.fillUserNames([report]);
    return filled;
  }

  /** 查询某产品版本是否已具备批准的 FAI，供发货门禁与前端提示 */
  async checkRequirement(productRevisionId: string) {
    const revision = await this.prisma.productRevision.findUnique({
      where: { id: productRevisionId },
      include: { product: true },
    });
    if (!revision) {
      throw new NotFoundException('产品版本不存在');
    }
    const approved = await this.prisma.faiReport.findFirst({
      where: { productRevisionId, status: 'APPROVED' },
      orderBy: { approvedAt: 'desc' },
    });
    return {
      productRevisionId,
      productCode: revision.product.code,
      revisionNo: revision.revisionNo,
      faiRequired: revision.product.faiRequired,
      approved: !!approved,
      approvedFaiNo: approved?.faiNo || null,
      approvedAt: approved?.approvedAt || null,
    };
  }

  /**
   * FaiReport.preparedById / approvedById 是普通 String?（schema 无 @relation），
   * Prisma include 无法直接 join User 表。此方法收集所有 UUID，一次 findMany 批量查，
   * 然后遍历映射 displayName → preparedByName / approvedByName。
   */
  private async fillUserNames<T extends { preparedById?: string | null; approvedById?: string | null }>(
    reports: T[],
  ): Promise<(T & { preparedByName: string | null; approvedByName: string | null })[]> {
    const ids = [...new Set(
      reports.flatMap((r) => [r.preparedById, r.approvedById]).filter((id): id is string => !!id),
    )];
    const userMap = new Map<string, string>();
    if (ids.length > 0) {
      const users = await this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, displayName: true },
      });
      users.forEach((u) => userMap.set(u.id, u.displayName));
    }
    return reports.map((r) => ({
      ...r,
      preparedByName: r.preparedById ? userMap.get(r.preparedById) ?? null : null,
      approvedByName: r.approvedById ? userMap.get(r.approvedById) ?? null : null,
    }));
  }

  private async getDraftReport(id: string) {
    const report = await this.prisma.faiReport.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException('FAI 报告不存在');
    }
    if (!['DRAFT', 'REJECTED'].includes(report.status)) {
      throw new BadRequestException('仅草稿或驳回状态的 FAI 报告可以修改');
    }
    return report;
  }

  async update(id: string, dto: UpdateFaiDto, userId: string) {
    const report = await this.getDraftReport(id);
    if (dto.faiType && !FAI_TYPES.includes(dto.faiType)) {
      throw new BadRequestException('FAI 类型仅支持 FULL / PARTIAL / DELTA');
    }

    const updated = await this.prisma.faiReport.update({
      where: { id },
      data: dto,
      include: { product: true, productRevision: true, workOrder: true },
    });

    await this.auditService.log(userId, 'UPDATE_FAI', 'FaiReport', id, { status: report.status }, dto);
    return updated;
  }

  async updateCharacteristic(
    reportId: string,
    characteristicId: string,
    dto: UpdateFaiCharacteristicDto,
    userId: string,
  ) {
    await this.getDraftReport(reportId);
    const item = await this.prisma.faiCharacteristic.findUnique({ where: { id: characteristicId } });
    if (!item || item.faiReportId !== reportId) {
      throw new NotFoundException('FAI 特性不存在');
    }
    if (dto.result && !FAI_RESULTS.includes(dto.result)) {
      throw new BadRequestException('特性判定仅支持 PENDING / PASSED / FAILED');
    }

    const nextResult = dto.result || item.result;
    const measuredValues = dto.measuredValues !== undefined ? dto.measuredValues : item.measuredValues;
    if (nextResult !== 'PENDING' && ['CRITICAL', 'KEY'].includes(item.category) && !measuredValues?.trim()) {
      throw new BadRequestException(`关键/重要特性 ${item.characteristicNo} 判定前必须录入实测值`);
    }

    const updated = await this.prisma.faiCharacteristic.update({
      where: { id: characteristicId },
      data: {
        measuredValues: dto.measuredValues,
        result: dto.result,
        remarks: dto.remarks,
        sampleQty: dto.sampleQty,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_FAI_CHARACTERISTIC',
      'FaiCharacteristic',
      characteristicId,
      { result: item.result, measuredValues: item.measuredValues },
      dto,
    );
    return updated;
  }

  async addCharacteristic(reportId: string, dto: FaiCharacteristicDto, userId: string) {
    await this.getDraftReport(reportId);
    if (!dto.characteristicNo?.trim() || !dto.name?.trim()) {
      throw new BadRequestException('特性编号与名称不能为空');
    }
    const existing = await this.prisma.faiCharacteristic.findFirst({
      where: { faiReportId: reportId, characteristicNo: dto.characteristicNo.trim() },
    });
    if (existing) {
      throw new BadRequestException(`特性 ${dto.characteristicNo} 已存在`);
    }

    const created = await this.prisma.faiCharacteristic.create({
      data: {
        faiReportId: reportId,
        characteristicNo: dto.characteristicNo.trim(),
        name: dto.name.trim(),
        requirement: dto.requirement,
        category: dto.category || 'GENERAL',
        operationNo: dto.operationNo,
        sampleQty: dto.sampleQty || 1,
        result: 'PENDING',
      },
    });

    await this.auditService.log(userId, 'ADD_FAI_CHARACTERISTIC', 'FaiCharacteristic', created.id, null, dto);
    return created;
  }

  async deleteCharacteristic(reportId: string, characteristicId: string, userId: string) {
    await this.getDraftReport(reportId);
    const item = await this.prisma.faiCharacteristic.findUnique({ where: { id: characteristicId } });
    if (!item || item.faiReportId !== reportId) {
      throw new NotFoundException('FAI 特性不存在');
    }
    await this.prisma.faiCharacteristic.delete({ where: { id: characteristicId } });
    await this.auditService.log(userId, 'DELETE_FAI_CHARACTERISTIC', 'FaiCharacteristic', characteristicId, item, null);
    return { success: true };
  }

  async addProcess(reportId: string, dto: FaiProcessDto, userId: string) {
    await this.getDraftReport(reportId);
    if (!dto.name?.trim()) {
      throw new BadRequestException('过程名称不能为空');
    }
    const created = await this.prisma.faiProcess.create({
      data: {
        faiReportId: reportId,
        processType: dto.processType || 'SPECIAL_PROCESS',
        name: dto.name.trim(),
        specification: dto.specification,
        supplierName: dto.supplierName,
        certificateNo: dto.certificateNo,
        result: dto.result || 'PENDING',
        remarks: dto.remarks,
      },
    });
    await this.auditService.log(userId, 'ADD_FAI_PROCESS', 'FaiProcess', created.id, null, dto);
    return created;
  }

  async updateProcess(
    reportId: string,
    processId: string,
    dto: Partial<FaiProcessDto>,
    userId: string,
  ) {
    await this.getDraftReport(reportId);
    const item = await this.prisma.faiProcess.findUnique({ where: { id: processId } });
    if (!item || item.faiReportId !== reportId) {
      throw new NotFoundException('FAI 过程记录不存在');
    }
    if (dto.result && !FAI_RESULTS.includes(dto.result)) {
      throw new BadRequestException('过程判定仅支持 PENDING / PASSED / FAILED');
    }
    const updated = await this.prisma.faiProcess.update({ where: { id: processId }, data: dto });
    await this.auditService.log(userId, 'UPDATE_FAI_PROCESS', 'FaiProcess', processId, item, dto);
    return updated;
  }

  async deleteProcess(reportId: string, processId: string, userId: string) {
    await this.getDraftReport(reportId);
    const item = await this.prisma.faiProcess.findUnique({ where: { id: processId } });
    if (!item || item.faiReportId !== reportId) {
      throw new NotFoundException('FAI 过程记录不存在');
    }
    await this.prisma.faiProcess.delete({ where: { id: processId } });
    await this.auditService.log(userId, 'DELETE_FAI_PROCESS', 'FaiProcess', processId, item, null);
    return { success: true };
  }

  /** 提交 FAI：特性必须全部判定，关键/重要特性必须有实测值 */
  async submit(id: string, userId: string) {
    const report = await this.prisma.faiReport.findUnique({
      where: { id },
      include: { characteristics: true, processes: true },
    });
    if (!report) {
      throw new NotFoundException('FAI 报告不存在');
    }
    if (!['DRAFT', 'REJECTED'].includes(report.status)) {
      throw new BadRequestException('仅草稿或驳回状态的 FAI 可以提交');
    }
    if (report.characteristics.length === 0) {
      throw new BadRequestException('FAI 至少需要一条特性记录');
    }
    const pending = report.characteristics.filter((item) => item.result === 'PENDING');
    if (pending.length > 0) {
      throw new BadRequestException(
        `特性 ${pending.map((item) => item.characteristicNo).join('、')} 尚未判定`,
      );
    }
    const missingActuals = report.characteristics.filter(
      (item) => ['CRITICAL', 'KEY'].includes(item.category) && !item.measuredValues?.trim(),
    );
    if (missingActuals.length > 0) {
      throw new BadRequestException(
        `关键/重要特性 ${missingActuals.map((item) => item.characteristicNo).join('、')} 缺少实测值`,
      );
    }
    const pendingProcesses = report.processes.filter((item) => item.result === 'PENDING');
    if (pendingProcesses.length > 0) {
      throw new BadRequestException(
        `过程 ${pendingProcesses.map((item) => item.name).join('、')} 尚未确认符合性`,
      );
    }

    const updated = await this.prisma.faiReport.update({
      where: { id },
      data: { status: 'SUBMITTED', preparedById: userId, preparedAt: new Date(), rejectReason: null },
    });

    await this.auditService.log(userId, 'SUBMIT_FAI', 'FaiReport', id, { status: report.status }, { status: 'SUBMITTED' });
    return this.findOne(updated.id);
  }

  /** 批准 FAI：不允许存在不合格或未判定特性/过程 */
  async approve(id: string, userId: string, password?: string) {
    const { username } = await this.signatureService.verify(userId, password);
    const signedAt = new Date();
    const report = await this.prisma.faiReport.findUnique({
      where: { id },
      include: { characteristics: true, processes: true },
    });
    if (!report) {
      throw new NotFoundException('FAI 报告不存在');
    }
    if (report.status !== 'SUBMITTED') {
      throw new BadRequestException('仅已提交的 FAI 报告可以批准');
    }
    const failed = report.characteristics.filter((item) => item.result === 'FAILED');
    if (failed.length > 0) {
      throw new BadRequestException(
        `存在不合格特性 ${failed.map((item) => item.characteristicNo).join('、')}，不能批准 FAI`,
      );
    }
    const pending = report.characteristics.filter((item) => item.result !== 'PASSED');
    if (pending.length > 0) {
      throw new BadRequestException('仍有特性未判定合格，不能批准 FAI');
    }
    const failedProcesses = report.processes.filter((item) => item.result !== 'PASSED');
    if (failedProcesses.length > 0) {
      throw new BadRequestException(
        `过程 ${failedProcesses.map((item) => item.name).join('、')} 未确认合格，不能批准 FAI`,
      );
    }

    const updated = await this.prisma.faiReport.update({
      where: { id },
      data: { status: 'APPROVED', approvedById: userId, approvedAt: new Date() },
    });

    await this.auditService.log(
      userId,
      'APPROVE_FAI',
      'FaiReport',
      id,
      { status: report.status },
      { status: 'APPROVED' },
      null,
      { signedBy: username, signedAt },
    );
    return this.findOne(updated.id);
  }

  async reject(id: string, reason: string, userId: string) {
    const report = await this.prisma.faiReport.findUnique({ where: { id } });
    if (!report) {
      throw new NotFoundException('FAI 报告不存在');
    }
    if (report.status !== 'SUBMITTED') {
      throw new BadRequestException('仅已提交的 FAI 报告可以驳回');
    }
    if (!reason?.trim()) {
      throw new BadRequestException('驳回 FAI 必须填写原因');
    }

    const updated = await this.prisma.faiReport.update({
      where: { id },
      data: { status: 'REJECTED', rejectReason: reason.trim(), approvedById: null, approvedAt: null },
    });

    await this.auditService.log(userId, 'REJECT_FAI', 'FaiReport', id, { status: report.status }, { status: 'REJECTED', reason });
    return this.findOne(updated.id);
  }
}
