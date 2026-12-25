import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/services/audit.service';
import { SupplierApprovalService } from '../../common/services/supplier-approval.service';
import { NumberingService } from '../../common/services/numbering.service';

const APPROVAL_SOURCES = ['NADCAP', 'CUSTOMER', 'INTERNAL'];
const REQUALIFICATION_METHODS = [
  'FURNACE_TUS',
  'SOLUTION_ANALYSIS',
  'NDT_PERSONNEL',
  'EQUIPMENT',
  'OTHER',
];

export interface CreateSupplierDto {
  code: string;
  name: string;
  type?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  status?: string;
  isTemporary?: boolean;
}

export interface UpdateSupplierDto {
  name?: string;
  type?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  status?: string;
  isTemporary?: boolean;
}

export interface CreateSupplierApprovalDto {
  approvalType?: string;
  scope: string;
  specification?: string;
  approvalBody?: string;
  approvalSource?: string;
  customerName?: string;
  certificateNo?: string;
  validFrom?: string;
  validUntil?: string;
  requalificationCycleDays?: number | null;
  remarks?: string;
}

export interface UpdateSupplierApprovalDto {
  specification?: string;
  approvalBody?: string;
  approvalSource?: string;
  customerName?: string;
  certificateNo?: string;
  validFrom?: string;
  validUntil?: string;
  requalificationCycleDays?: number | null;
  status?: string;
  remarks?: string;
}

export interface RequalifyApprovalDto {
  method: string;
  performedAt?: string;
  result: string;
  certificateNo?: string;
  performedBy?: string;
  nextDueAt?: string;
  remarks?: string;
}

export interface CreateScarDto {
  sourceType?: string;
  sourceRef?: string;
  title: string;
  description: string;
  severity?: string;
  containment?: string;
  dueDate?: string;
  remarks?: string;
}

export interface UpdateScarDto {
  status?: string;
  containment?: string;
  rootCause?: string;
  correctiveAction?: string;
  preventiveAction?: string;
  effectiveness?: string;
  dueDate?: string | null;
  remarks?: string;
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly supplierApprovalService: SupplierApprovalService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateSupplierDto, userId: string) {
    const existing = await this.prisma.supplier.findUnique({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException('供应商编码已存在');
    }

    const supplier = await this.prisma.supplier.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'CREATE_SUPPLIER',
      'Supplier',
      supplier.id,
      null,
      dto,
    );

    return supplier;
  }

  async findAll(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.supplier.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      include: { purchaseOrders: true, outsourcingOrders: true },
    });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    return supplier;
  }

  async findByCode(code: string) {
    const supplier = await this.prisma.supplier.findUnique({
      where: { code },
    });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    return supplier;
  }

  async update(id: string, dto: UpdateSupplierDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    const oldValue = {
      name: supplier.name,
      type: supplier.type,
      contactName: supplier.contactName,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      status: supplier.status,
    };

    const updated = await this.prisma.supplier.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log(
      userId,
      'UPDATE_SUPPLIER',
      'Supplier',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  async delete(id: string, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }

    await this.prisma.supplier.update({
      where: { id },
      data: { status: 'INACTIVE' },
    });

    await this.auditService.log(
      userId,
      'DELETE_SUPPLIER',
      'Supplier',
      id,
      { code: supplier.code, name: supplier.name },
      null,
    );

    return { message: '供应商已禁用' };
  }

  async findApprovals(supplierId: string) {
    await this.ensureSupplier(supplierId);
    return this.prisma.supplierApproval.findMany({
      where: { supplierId },
      orderBy: [{ approvalType: 'asc' }, { validUntil: 'desc' }],
    });
  }

  async createApproval(supplierId: string, dto: CreateSupplierApprovalDto, userId: string) {
    const supplier = await this.ensureSupplier(supplierId);
    if (!dto.scope?.trim()) {
      throw new BadRequestException('批准范围不能为空');
    }
    if (!['ASL', 'PROCESS'].includes(dto.approvalType || 'ASL')) {
      throw new BadRequestException('批准类型只能是 ASL 或 PROCESS');
    }
    const approvalSource = dto.approvalSource || 'INTERNAL';
    if (!APPROVAL_SOURCES.includes(approvalSource)) {
      throw new BadRequestException('批准来源只能是 NADCAP、CUSTOMER 或 INTERNAL');
    }
    if (approvalSource === 'CUSTOMER' && !dto.customerName?.trim()) {
      throw new BadRequestException('客户批准必须填写客户名称');
    }
    const cycle = this.parseRequalificationCycle(dto.requalificationCycleDays);
    const validFrom = dto.validFrom ? new Date(dto.validFrom) : null;
    const validUntil = dto.validUntil ? new Date(dto.validUntil) : null;
    if (validFrom && Number.isNaN(validFrom.getTime())) {
      throw new BadRequestException('生效日期格式不正确');
    }
    if (validUntil && Number.isNaN(validUntil.getTime())) {
      throw new BadRequestException('到期日期格式不正确');
    }
    if (validFrom && validUntil && validUntil < validFrom) {
      throw new BadRequestException('批准有效期截止时间不能早于开始时间');
    }
    const nextRequalificationAt = this.addDays(validFrom || new Date(), cycle);

    const approval = await this.prisma.supplierApproval.create({
      data: {
        supplierId,
        approvalType: dto.approvalType || 'ASL',
        scope: dto.scope.trim(),
        specification: dto.specification,
        approvalBody: dto.approvalBody,
        approvalSource,
        customerName: dto.customerName?.trim() || null,
        certificateNo: dto.certificateNo,
        validFrom,
        validUntil,
        requalificationCycleDays: cycle,
        nextRequalificationAt,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_SUPPLIER_APPROVAL',
      'SupplierApproval',
      approval.id,
      null,
      { supplierCode: supplier.code, ...dto },
    );

    return approval;
  }

  async updateApproval(id: string, dto: UpdateSupplierApprovalDto, userId: string) {
    const approval = await this.prisma.supplierApproval.findUnique({ where: { id } });
    if (!approval) {
      throw new NotFoundException('供应商批准记录不存在');
    }
    const validFrom = dto.validFrom ? new Date(dto.validFrom) : approval.validFrom;
    const validUntil = dto.validUntil ? new Date(dto.validUntil) : approval.validUntil;
    if (validFrom && Number.isNaN(validFrom.getTime())) {
      throw new BadRequestException('生效日期格式不正确');
    }
    if (validUntil && Number.isNaN(validUntil.getTime())) {
      throw new BadRequestException('到期日期格式不正确');
    }
    if (validFrom && validUntil && validUntil < validFrom) {
      throw new BadRequestException('批准有效期截止时间不能早于开始时间');
    }
    if (dto.status && !['ACTIVE', 'SUSPENDED', 'REVOKED'].includes(dto.status)) {
      throw new BadRequestException('批准状态只能是 ACTIVE、SUSPENDED 或 REVOKED');
    }
    const approvalSource = dto.approvalSource ?? approval.approvalSource;
    if (!APPROVAL_SOURCES.includes(approvalSource)) {
      throw new BadRequestException('批准来源只能是 NADCAP、CUSTOMER 或 INTERNAL');
    }
    const customerName =
      dto.customerName !== undefined ? dto.customerName?.trim() || null : approval.customerName;
    if (approvalSource === 'CUSTOMER' && !customerName) {
      throw new BadRequestException('客户批准必须填写客户名称');
    }
    const cycle =
      dto.requalificationCycleDays !== undefined
        ? this.parseRequalificationCycle(dto.requalificationCycleDays)
        : approval.requalificationCycleDays;
    const requalificationBase = approval.lastRequalifiedAt || validFrom || new Date();
    const nextRequalificationAt =
      dto.requalificationCycleDays !== undefined || dto.validFrom !== undefined
        ? this.addDays(requalificationBase, cycle)
        : approval.nextRequalificationAt;

    const updated = await this.prisma.supplierApproval.update({
      where: { id },
      data: {
        specification: dto.specification,
        approvalBody: dto.approvalBody,
        approvalSource,
        customerName,
        certificateNo: dto.certificateNo,
        validFrom: validFrom || undefined,
        validUntil: validUntil || undefined,
        requalificationCycleDays: cycle,
        nextRequalificationAt,
        status: dto.status,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_SUPPLIER_APPROVAL',
      'SupplierApproval',
      id,
      { status: approval.status, validUntil: approval.validUntil },
      dto,
    );

    return updated;
  }

  /** 特殊过程再确认：合格则恢复有效并重置到期日，不合格则暂停批准 */
  async requalifyApproval(id: string, dto: RequalifyApprovalDto, userId: string) {
    const approval = await this.prisma.supplierApproval.findUnique({
      where: { id },
      include: { supplier: { select: { code: true } } },
    });
    if (!approval) {
      throw new NotFoundException('供应商批准记录不存在');
    }
    if (approval.status === 'REVOKED') {
      throw new BadRequestException('已撤销的批准不能再确认，请重新新增批准');
    }
    if (!REQUALIFICATION_METHODS.includes(dto.method)) {
      throw new BadRequestException(
        `再确认方式只能是 ${REQUALIFICATION_METHODS.join('、')}`,
      );
    }
    if (!['PASSED', 'FAILED'].includes(dto.result)) {
      throw new BadRequestException('再确认结果只能是 PASSED 或 FAILED');
    }
    const performedAt = dto.performedAt ? new Date(dto.performedAt) : new Date();
    if (Number.isNaN(performedAt.getTime())) {
      throw new BadRequestException('再确认日期格式不正确');
    }
    let nextDueAt: Date | null;
    if (dto.nextDueAt) {
      nextDueAt = new Date(dto.nextDueAt);
      if (Number.isNaN(nextDueAt.getTime())) {
        throw new BadRequestException('下次到期日期格式不正确');
      }
    } else {
      nextDueAt = this.addDays(performedAt, approval.requalificationCycleDays);
    }

    const recordNo = await this.numberingService.generateRequalificationNo();
    const [record] = await this.prisma.$transaction([
      this.prisma.processRequalification.create({
        data: {
          approvalId: id,
          recordNo,
          method: dto.method,
          performedAt,
          result: dto.result,
          certificateNo: dto.certificateNo,
          performedBy: dto.performedBy,
          nextDueAt,
          remarks: dto.remarks,
        },
      }),
      this.prisma.supplierApproval.update({
        where: { id },
        data: {
          lastRequalifiedAt: performedAt,
          nextRequalificationAt: nextDueAt,
          status: dto.result === 'PASSED' ? 'ACTIVE' : 'SUSPENDED',
        },
      }),
    ]);

    await this.auditService.log(
      userId,
      'REQUALIFY_SUPPLIER_APPROVAL',
      'SupplierApproval',
      id,
      { status: approval.status, nextRequalificationAt: approval.nextRequalificationAt },
      { recordNo, ...dto, nextDueAt, statusAfter: dto.result === 'PASSED' ? 'ACTIVE' : 'SUSPENDED' },
    );

    return record;
  }

  async findRequalifications(approvalId: string) {
    const approval = await this.prisma.supplierApproval.findUnique({
      where: { id: approvalId },
    });
    if (!approval) {
      throw new NotFoundException('供应商批准记录不存在');
    }
    return this.prisma.processRequalification.findMany({
      where: { approvalId },
      orderBy: { performedAt: 'desc' },
    });
  }

  async revokeApproval(id: string, userId: string) {
    const approval = await this.prisma.supplierApproval.findUnique({ where: { id } });
    if (!approval) {
      throw new NotFoundException('供应商批准记录不存在');
    }

    await this.prisma.supplierApproval.update({
      where: { id },
      data: { status: 'REVOKED' },
    });

    await this.auditService.log(
      userId,
      'REVOKE_SUPPLIER_APPROVAL',
      'SupplierApproval',
      id,
      { status: approval.status },
      { status: 'REVOKED' },
    );

    return { message: '批准已撤销' };
  }

  async findExpiringApprovals(days?: number) {
    return this.supplierApprovalService.findExpiringApprovals(days ? Number(days) : 30);
  }

  /** 供应商绩效：外协准时率 + IQC 合格率 + NCR/开放 SCAR 扣分 */
  async findPerformance() {
    const suppliers = await this.prisma.supplier.findMany({ orderBy: { code: 'asc' } });
    const now = Date.now();
    const items = [];
    for (const supplier of suppliers) {
      items.push(await this.computePerformance(supplier, now));
    }
    items.sort((a, b) => a.score - b.score);
    return { generatedAt: new Date().toISOString(), items };
  }

  /** 单个供应商绩效与 SCAR 明细 */
  async findSupplierPerformance(id: string) {
    const supplier = await this.ensureSupplier(id);
    const performance = await this.computePerformance(supplier, Date.now());
    const scars = await this.prisma.scar.findMany({
      where: { supplierId: id },
      include: { supplier: true },
      orderBy: { createdAt: 'desc' },
    });
    return { ...performance, scars };
  }

  private async computePerformance(
    supplier: { id: string; code: string; name: string; type: string | null; status: string },
    now: number,
  ) {
    const [outsourcingOrders, inspections, scars] = await Promise.all([
      this.prisma.outsourcingOrder.findMany({ where: { supplierId: supplier.id } }),
      this.prisma.inspectionRecord.findMany({ where: { supplierId: supplier.id } }),
      this.prisma.scar.findMany({ where: { supplierId: supplier.id } }),
    ]);

    const returnedOrders = outsourcingOrders.filter((order) => order.returnedAt);
    const onTimeOrders = returnedOrders.filter(
      (order) =>
        order.expectedReturnAt &&
        order.returnedAt &&
        new Date(order.returnedAt).getTime() <= new Date(order.expectedReturnAt).getTime(),
    );
    const onTimeRate = returnedOrders.length ? onTimeOrders.length / returnedOrders.length : null;

    const judged = inspections.filter((record) =>
      ['PASSED', 'FAILED', 'WAIVED'].includes(record.result),
    );
    const passed = judged.filter((record) => ['PASSED', 'WAIVED'].includes(record.result));
    const iqcPassRate = judged.length ? passed.length / judged.length : null;

    const inspectionIds = inspections.map((record) => record.id);
    const ncrCount = inspectionIds.length
      ? await this.prisma.nonconformance.count({
          where: { inspectionRecordId: { in: inspectionIds } },
        })
      : 0;

    const openScars = scars.filter((scar) => scar.status !== 'CLOSED');
    const overdueScars = openScars.filter(
      (scar) => scar.dueDate && new Date(scar.dueDate).getTime() < now,
    );

    const onTimeScore = onTimeRate === null ? 30 : onTimeRate * 40;
    const qualityScore = iqcPassRate === null ? 30 : iqcPassRate * 40;
    const issueScore = Math.max(0, 20 - ncrCount * 4 - openScars.length * 3);
    const score = Math.round((onTimeScore + qualityScore + issueScore) * 10) / 10;
    const rating = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D';
    const rate = (value: number | null) =>
      value === null ? null : Number((value * 100).toFixed(1));

    return {
      supplierId: supplier.id,
      supplierCode: supplier.code,
      supplierName: supplier.name,
      supplierType: supplier.type,
      supplierStatus: supplier.status,
      outsourcing: {
        total: outsourcingOrders.length,
        returned: returnedOrders.length,
        onTime: onTimeOrders.length,
        onTimeRate: rate(onTimeRate),
      },
      iqc: {
        total: inspections.length,
        judged: judged.length,
        passed: passed.length,
        passRate: rate(iqcPassRate),
      },
      ncrCount,
      scar: {
        total: scars.length,
        open: openScars.length,
        overdue: overdueScars.length,
      },
      score,
      rating,
    };
  }

  async findScars(supplierId?: string, status?: string) {
    return this.prisma.scar.findMany({
      where: {
        ...(supplierId ? { supplierId } : {}),
        ...(status ? { status } : {}),
      },
      include: { supplier: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createScar(supplierId: string, dto: CreateScarDto, userId: string) {
    await this.ensureSupplier(supplierId);
    if (!dto.title?.trim() || !dto.description?.trim()) {
      throw new BadRequestException('SCAR 标题与问题描述不能为空');
    }
    const scarNo = await this.numberingService.generateScarNo();
    const scar = await this.prisma.scar.create({
      data: {
        scarNo,
        supplierId,
        sourceType: dto.sourceType || 'IQC',
        sourceRef: dto.sourceRef,
        title: dto.title.trim(),
        description: dto.description.trim(),
        severity: dto.severity || 'MAJOR',
        containment: dto.containment,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        issuedBy: userId,
        remarks: dto.remarks,
      },
      include: { supplier: true },
    });

    await this.auditService.log(
      userId,
      'CREATE_SCAR',
      'Scar',
      scar.id,
      null,
      { scarNo, supplierId, title: scar.title, severity: scar.severity },
    );

    return scar;
  }

  async updateScar(scarId: string, dto: UpdateScarDto, userId: string) {
    const scar = await this.prisma.scar.findUnique({ where: { id: scarId } });
    if (!scar) {
      throw new NotFoundException('SCAR 不存在');
    }

    const data: any = {};
    const fields: (keyof UpdateScarDto)[] = [
      'containment',
      'rootCause',
      'correctiveAction',
      'preventiveAction',
      'effectiveness',
      'remarks',
    ];
    for (const field of fields) {
      if (dto[field] !== undefined) {
        data[field] = dto[field];
      }
    }
    if (dto.dueDate !== undefined) {
      data.dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    }

    if (dto.status) {
      if (!['OPEN', 'SUBMITTED', 'VERIFIED', 'CLOSED'].includes(dto.status)) {
        throw new BadRequestException('SCAR 状态无效');
      }
      data.status = dto.status;
      if (dto.status === 'SUBMITTED') {
        if (!(dto.rootCause ?? scar.rootCause) || !(dto.correctiveAction ?? scar.correctiveAction)) {
          throw new BadRequestException('提交 SCAR 前必须填写根因分析与纠正措施');
        }
        data.submittedAt = new Date();
      }
      if (dto.status === 'VERIFIED') {
        if (!(dto.effectiveness ?? scar.effectiveness)) {
          throw new BadRequestException('验证 SCAR 前必须填写有效性结论');
        }
        data.verifiedAt = new Date();
        data.verifiedBy = userId;
      }
      if (dto.status === 'CLOSED') {
        if (!(dto.effectiveness ?? scar.effectiveness)) {
          data.effectiveness = 'EFFECTIVE';
        }
        data.closedAt = new Date();
      }
    }

    const updated = await this.prisma.scar.update({
      where: { id: scarId },
      data,
      include: { supplier: true },
    });

    await this.auditService.log(
      userId,
      'UPDATE_SCAR',
      'Scar',
      scarId,
      { status: scar.status, effectiveness: scar.effectiveness },
      { status: updated.status, effectiveness: updated.effectiveness },
    );

    return updated;
  }

  private parseRequalificationCycle(value?: number | null) {
    if (value === undefined || value === null || value === ('' as any)) return null;
    const cycle = Number(value);
    if (!Number.isInteger(cycle) || cycle <= 0) {
      throw new BadRequestException('再确认周期必须为大于 0 的整数天数');
    }
    return cycle;
  }

  private addDays(base: Date, days?: number | null) {
    if (!days) return null;
    return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private async ensureSupplier(supplierId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    return supplier;
  }
}