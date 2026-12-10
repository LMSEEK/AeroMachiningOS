import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { QualityGateService } from '../common/services/quality-gate.service';
import { SignatureService } from '../common/services/signature.service';

export interface InspectionCharacteristicResultDto {
  characteristicId?: string;
  characteristicNo: string;
  name: string;
  requirement?: string;
  measuredValue?: string;
  /** 计量型原始读数（自动按公差判定并用于 SPC） */
  measuredValues?: number[];
  sampleSize?: number;
  gaugeId?: string;
  result?: string;
  /** 以下由服务端判定后回填 */
  meanValue?: number;
  nominalValue?: number;
  lowerLimit?: number;
  upperLimit?: number;
  unit?: string;
  dataType?: string;
  gaugeNo?: string;
  gaugeName?: string;
}

export interface CreateInspectionDto {
  sourceType: string;
  sourceId: string;
  workOrderId?: string;
  inspectionType: string;
  inspectorId?: string;
  remarks?: string;
  characteristicResults?: InspectionCharacteristicResultDto[];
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
  /** 电子签名：通过 PATCH 关闭 NCR 时需二次身份确认 */
  password?: string;
}

export interface MrbDispositionDto {
  disposition: string;
  reason?: string;
  quantity?: number;
  createReworkOrder?: boolean;
  /** 电子签名：操作人登录密码（二次身份确认） */
  password?: string;
}

const MRB_DISPOSITIONS = [
  'REWORK',
  'REPAIR',
  'USE_AS_IS',
  'SCRAP',
  'RETURN_TO_SUPPLIER',
  'REGRADE',
];

/** 必须说明理由的处置方式（让步/返修/降级需 MRB 论证） */
const REASON_REQUIRED = ['USE_AS_IS', 'REPAIR', 'REGRADE'];

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly qualityGate: QualityGateService,
    private readonly signatureService: SignatureService,
  ) {}

  async createInspection(dto: CreateInspectionDto, userId: string) {
    const inspectionNo = await this.numberingService.generateInspectionNo();

    let operationNo: string | undefined;
    if (dto.workOrderId) {
      const workOrder = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
      });
      if (!workOrder) {
        throw new NotFoundException('工单不存在');
      }
      operationNo = workOrder.operationNo;
      await this.validateCharacteristicResults(dto, workOrder);
    } else if (dto.characteristicResults?.length) {
      await this.applyStructuredJudgementByCharacteristicId(dto.characteristicResults);
      this.validateCharacteristicResultFields(dto.characteristicResults);
    }

    const inspection = await this.prisma.inspectionRecord.create({
      data: {
        inspectionNo,
        sourceType: dto.sourceType,
        sourceId: dto.sourceId,
        workOrderId: dto.workOrderId,
        operationNo,
        inspectionType: dto.inspectionType,
        inspectorId: dto.inspectorId || userId,
        result: 'PENDING',
        remarks: dto.remarks,
        characteristicResults: dto.characteristicResults?.length
          ? {
              create: dto.characteristicResults.map((item) => ({
                characteristicId: item.characteristicId,
                characteristicNo: item.characteristicNo,
                name: item.name,
                requirement: item.requirement,
                measuredValue: item.measuredValue,
                measuredValues: item.measuredValues?.length
                  ? JSON.stringify(item.measuredValues)
                  : null,
                meanValue: item.meanValue ?? null,
                nominalValue: item.nominalValue ?? null,
                lowerLimit: item.lowerLimit ?? null,
                upperLimit: item.upperLimit ?? null,
                unit: item.unit ?? null,
                dataType: item.dataType ?? null,
                sampleSize: item.sampleSize ?? null,
                gaugeId: item.gaugeId ?? null,
                gaugeNo: item.gaugeNo ?? null,
                gaugeName: item.gaugeName ?? null,
                result: item.result,
              })),
            }
          : undefined,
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

    return this.findInspection(inspection.id);
  }

  /** 校验特性结果的基础字段：编号/名称必填、不得重复 */
  private validateCharacteristicBasicFields(results: InspectionCharacteristicResultDto[]) {
    const seen = new Set<string>();
    for (const item of results) {
      if (!item.characteristicNo?.trim() || !item.name?.trim()) {
        throw new BadRequestException('特性编号与特性名称不能为空');
      }
      if (seen.has(item.characteristicNo)) {
        throw new BadRequestException(`特性 ${item.characteristicNo} 重复提交`);
      }
      seen.add(item.characteristicNo);
    }
  }

  /** 校验特性必须明确判定为合格或不合格 */
  private validateCharacteristicResultFields(results: InspectionCharacteristicResultDto[]) {
    this.validateCharacteristicBasicFields(results);
    for (const item of results) {
      if (!['PASSED', 'FAILED'].includes(item.result || '')) {
        throw new BadRequestException(`特性 ${item.characteristicNo} 必须明确判定为合格或不合格`);
      }
    }
  }

  /** 从结构化读数或文本实测值中解析数值读数 */
  private parseReadings(item: InspectionCharacteristicResultDto): number[] {
    if (Array.isArray(item.measuredValues) && item.measuredValues.length > 0) {
      return item.measuredValues
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value));
    }
    const raw = String(item.measuredValue ?? '').trim();
    if (!raw) {
      return [];
    }
    return raw
      .split(/[,，;；\s]+/)
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value));
  }

  /**
   * 按工程特性的公差自动判定：填写公差上下限的计量型特性，
   * 服务端校验样本量并回填量具快照，判定结果以服务端计算为准。
   */
  private async applyStructuredJudgement(
    item: InspectionCharacteristicResultDto,
    defined: {
      id: string;
      nominalValue: number | null;
      lowerLimit: number | null;
      upperLimit: number | null;
      unit: string | null;
      sampleSize: number | null;
      dataType: string;
      gaugeId: string | null;
    },
  ) {
    const dataType = defined.dataType || 'VARIABLE';
    item.dataType = dataType;
    item.nominalValue = defined.nominalValue ?? undefined;
    item.lowerLimit = defined.lowerLimit ?? undefined;
    item.upperLimit = defined.upperLimit ?? undefined;
    item.unit = defined.unit ?? undefined;
    item.sampleSize = defined.sampleSize ?? item.sampleSize;

    const gaugeId = item.gaugeId || defined.gaugeId || undefined;
    if (gaugeId) {
      const gauge = await this.prisma.gauge.findUnique({ where: { id: gaugeId } });
      if (!gauge) {
        throw new BadRequestException(`特性 ${item.characteristicNo} 指定的量具不存在`);
      }
      if (gauge.status !== 'ACTIVE') {
        throw new BadRequestException(`量具 ${gauge.gaugeNo} 状态为 ${gauge.status}，不可用于检验`);
      }
      if (gauge.nextCalibrationAt && gauge.nextCalibrationAt.getTime() < Date.now()) {
        throw new BadRequestException(`量具 ${gauge.gaugeNo} 校准已过期，不可用于检验`);
      }
      item.gaugeId = gauge.id;
      item.gaugeNo = gauge.gaugeNo;
      item.gaugeName = gauge.name;
    }

    const hasLimits = defined.lowerLimit !== null || defined.upperLimit !== null;
    if (dataType !== 'VARIABLE' || !hasLimits) {
      return;
    }

    const readings = this.parseReadings(item);
    if (readings.length === 0) {
      throw new BadRequestException(`特性 ${item.characteristicNo} 必须录入至少一个实测读数`);
    }
    const expected = defined.sampleSize;
    if (expected && readings.length !== expected) {
      throw new BadRequestException(
        `特性 ${item.characteristicNo} 要求样本量 ${expected}，实际录入 ${readings.length} 个读数`,
      );
    }

    const lower = defined.lowerLimit;
    const upper = defined.upperLimit;
    const outOfSpec = readings.some(
      (value) => (lower !== null && value < lower) || (upper !== null && value > upper),
    );
    const mean = readings.reduce((sum, value) => sum + value, 0) / readings.length;

    item.measuredValues = readings;
    item.meanValue = Number(mean.toFixed(6));
    item.measuredValue = String(Number(mean.toFixed(4)));
    item.result = outOfSpec ? 'FAILED' : 'PASSED';
  }

  /** 无工单场景：按 characteristicId 获取定义并按公差自动判定 */
  private async applyStructuredJudgementByCharacteristicId(
    results: InspectionCharacteristicResultDto[],
  ) {
    const ids = Array.from(
      new Set(results.map((item) => item.characteristicId).filter((id): id is string => !!id)),
    );
    if (ids.length === 0) {
      return;
    }
    const definitions = await this.prisma.productCharacteristic.findMany({
      where: { id: { in: ids } },
    });
    const definitionMap = new Map(definitions.map((item) => [item.id, item]));
    for (const item of results) {
      const defined = item.characteristicId ? definitionMap.get(item.characteristicId) : null;
      if (defined) {
        await this.applyStructuredJudgement(item, defined);
      }
    }
  }

  /**
   * 校验检验单中的特性来自该工单工序的工程特性清单，
   * 关键/重要特性必须录入实测值且全部覆盖，避免“默认合格”或漏检。
   */
  private async validateCharacteristicResults(
    dto: CreateInspectionDto,
    workOrder: { operationNo: string; productionOrderId: string | null },
  ) {
    const results = dto.characteristicResults || [];
    if (results.length === 0) {
      return;
    }
    this.validateCharacteristicBasicFields(results);

    const productionOrder = workOrder.productionOrderId
      ? await this.prisma.productionOrder.findUnique({ where: { id: workOrder.productionOrderId } })
      : null;
    const revisionId = productionOrder?.productRevisionId;
    if (!revisionId) {
      this.validateCharacteristicResultFields(results);
      return;
    }

    const definedCharacteristics = await this.prisma.productCharacteristic.findMany({
      where: {
        productRevisionId: revisionId,
        operationNo: workOrder.operationNo,
        status: 'ACTIVE',
      },
    });
    if (definedCharacteristics.length === 0) {
      this.validateCharacteristicResultFields(results);
      return;
    }

    for (const item of results) {
      const defined = item.characteristicId
        ? definedCharacteristics.find((characteristic) => characteristic.id === item.characteristicId)
        : definedCharacteristics.find(
            (characteristic) => characteristic.characteristicNo === item.characteristicNo,
          );
      if (!defined) {
        throw new BadRequestException(`特性 ${item.characteristicNo} 不属于该工单工序的特性清单`);
      }
      if (defined.characteristicNo !== item.characteristicNo) {
        throw new BadRequestException(
          `特性编号 ${item.characteristicNo} 与工程特性 ${defined.characteristicNo} 不一致`,
        );
      }

      // 结构化特性：按公差自动判定并回填量具/样本量快照
      await this.applyStructuredJudgement(item, defined);

      const measuredByReadings =
        item.dataType === 'VARIABLE' &&
        (defined.lowerLimit !== null || defined.upperLimit !== null) &&
        (item.measuredValues?.length || 0) > 0;
      if (
        defined.category !== 'GENERAL' &&
        !measuredByReadings &&
        !item.measuredValue?.trim()
      ) {
        throw new BadRequestException(`关键/重要特性 ${item.characteristicNo} 必须录入实测值`);
      }
    }

    this.validateCharacteristicResultFields(results);

    const submittedNos = new Set(results.map((item) => item.characteristicNo));
    const missing = definedCharacteristics.filter(
      (item) => ['CRITICAL', 'KEY'].includes(item.category) && !submittedNos.has(item.characteristicNo),
    );
    if (missing.length > 0) {
      throw new BadRequestException(
        `检验单必须覆盖该工序全部关键/重要特性，缺少：${missing
          .map((item) => item.characteristicNo)
          .join('、')}`,
      );
    }
  }

  /**
   * 关键特性 SPC 统计：基于检验特性结果的原始读数计算 Cp/Cpk、Pp/Ppk 与控制图。
   */
  async getSpcForCharacteristic(characteristicId: string) {
    const characteristic = await this.prisma.productCharacteristic.findUnique({
      where: { id: characteristicId },
    });
    if (!characteristic) {
      throw new NotFoundException('产品特性不存在');
    }

    const results = await this.prisma.inspectionCharacteristicResult.findMany({
      where: {
        characteristicId,
        result: { in: ['PASSED', 'FAILED'] },
      },
      include: { inspectionRecord: { select: { inspectionNo: true, inspectedAt: true } } },
      orderBy: { createdAt: 'asc' },
    });

    const readings: { seq: number; value: number; inspectionNo: string; measuredAt: string }[] = [];
    for (const record of results) {
      let values: number[] = [];
      if (record.measuredValues) {
        try {
          const parsed = JSON.parse(record.measuredValues);
          if (Array.isArray(parsed)) {
            values = parsed.map((value) => Number(value)).filter((value) => Number.isFinite(value));
          }
        } catch {
          values = [];
        }
      }
      if (values.length === 0 && record.meanValue !== null) {
        values = [Number(record.meanValue)];
      }
      if (values.length === 0 && record.measuredValue) {
        values = record.measuredValue
          .split(/[,，;；\s]+/)
          .map((value) => Number(value))
          .filter((value) => Number.isFinite(value));
      }
      for (const value of values) {
        readings.push({
          seq: readings.length + 1,
          value,
          inspectionNo: record.inspectionRecord?.inspectionNo || '',
          measuredAt: (record.inspectionRecord?.inspectedAt || record.createdAt).toISOString(),
        });
      }
    }

    const n = readings.length;
    const values = readings.map((item) => item.value);
    const mean = n > 0 ? values.reduce((sum, value) => sum + value, 0) / n : null;
    const variance =
      n > 1 && mean !== null
        ? values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1)
        : null;
    const stdDev = variance !== null ? Math.sqrt(variance) : null;

    const upperLimit = characteristic.upperLimit;
    const lowerLimit = characteristic.lowerLimit;
    const hasBothLimits = upperLimit !== null && lowerLimit !== null && upperLimit > lowerLimit;
    const cp =
      hasBothLimits && stdDev !== null && stdDev > 0
        ? (upperLimit! - lowerLimit!) / (6 * stdDev)
        : null;
    const cpk =
      mean !== null && stdDev !== null && stdDev > 0
        ? Math.min(
            upperLimit !== null ? (upperLimit - mean) / (3 * stdDev) : Number.POSITIVE_INFINITY,
            lowerLimit !== null ? (mean - lowerLimit) / (3 * stdDev) : Number.POSITIVE_INFINITY,
          )
        : null;

    const ucl = mean !== null && stdDev !== null ? mean + 3 * stdDev : null;
    const lcl = mean !== null && stdDev !== null ? mean - 3 * stdDev : null;

    const points = readings.map((item) => ({
      ...item,
      outOfSpec:
        (upperLimit !== null && item.value > upperLimit) ||
        (lowerLimit !== null && item.value < lowerLimit),
      outOfControl:
        (ucl !== null && item.value > ucl) || (lcl !== null && item.value < lcl),
    }));

    const round = (value: number | null, digits = 4) =>
      value === null || !Number.isFinite(value) ? null : Number(value.toFixed(digits));

    return {
      characteristic: {
        id: characteristic.id,
        characteristicNo: characteristic.characteristicNo,
        name: characteristic.name,
        category: characteristic.category,
        dataType: characteristic.dataType,
        nominalValue: characteristic.nominalValue,
        upperLimit,
        lowerLimit,
        unit: characteristic.unit,
        sampleSize: characteristic.sampleSize,
      },
      sampleCount: n,
      stats: {
        mean: round(mean),
        stdDev: round(stdDev),
        min: n > 0 ? round(Math.min(...values)) : null,
        max: n > 0 ? round(Math.max(...values)) : null,
        cp: round(cp),
        cpk: cpk === null ? null : round(Number.isFinite(cpk) ? cpk : null),
        pp: round(cp),
        ppk: cpk === null ? null : round(Number.isFinite(cpk) ? cpk : null),
        outOfSpecCount: points.filter((item) => item.outOfSpec).length,
        outOfControlCount: points.filter((item) => item.outOfControl).length,
      },
      controlLimits: {
        ucl: round(ucl),
        cl: round(mean),
        lcl: round(lcl),
      },
      readings: points,
    };
  }

  async findInspections(sourceType?: string, sourceId?: string, inspectionType?: string) {
    const where: any = {};
    if (sourceType) where.sourceType = sourceType;
    if (sourceId) where.sourceId = sourceId;
    if (inspectionType) {
      where.inspectionType = inspectionType;
    } else {
      // 来料检验在独立 IQC 页签展示，避免混入生产检验列表
      where.inspectionType = { not: 'IQC' };
    }

    return this.prisma.inspectionRecord.findMany({
      where,
      include: { workOrder: true, defects: true, characteristicResults: true },
      orderBy: { inspectedAt: 'desc' },
    });
  }

  async findInspection(id: string) {
    const inspection = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { workOrder: true, defects: true, characteristicResults: true },
    });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }
    return inspection;
  }

  async approveInspection(id: string, defects: CreateDefectDto[], userId: string, password?: string) {
    const { username } = await this.signatureService.verify(userId, password);
    const signedAt = new Date();
    const inspection = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { workOrder: true, characteristicResults: true },
    });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }
    if (inspection.result !== 'PENDING') {
      throw new BadRequestException(`检验单已处理（${inspection.result}），不能重复审批`);
    }

    const pendingCharacteristics = (inspection.characteristicResults || []).filter(
      (item) => item.result === 'PENDING',
    );
    if (pendingCharacteristics.length > 0) {
      throw new BadRequestException(
        `特性 ${pendingCharacteristics.map((item) => item.characteristicNo).join('、')} 尚未判定，不能审批`,
      );
    }

    const failedCharacteristics = (inspection.characteristicResults || []).filter(
      (item) => item.result === 'FAILED',
    );
    const hasDefects = (defects && defects.length > 0) || failedCharacteristics.length > 0;
    const result = hasDefects ? 'FAILED' : 'PASSED';

    for (const defectDto of defects) {
      await this.prisma.defect.create({
        data: {
          inspectionRecordId: id,
          defectCode: defectDto.defectCode,
          description: defectDto.description,
          quantity: defectDto.quantity,
          severity: defectDto.severity,
        },
      });
    }

    await this.prisma.inspectionRecord.update({
      where: { id },
      data: { result, inspectedAt: new Date() },
    });

    const completion = {
      autoCompleted: false,
      blockedByQuantity: false,
      missingKeyCharacteristics: [] as string[],
      message: result === 'PASSED' ? '检验合格' : '检验不通过',
    };

    const workOrderId = inspection.workOrderId;
    if (workOrderId && inspection.workOrder) {
      const workOrder = inspection.workOrder;
      const woStatus = workOrder.status;
      const canTransition = ['RUNNING', 'QC_HOLD', 'PAUSED'].includes(woStatus);

      if (result === 'PASSED') {
        // 复用统一放行门禁：数量达标 + 关键特性全部合格，任一不满足都不得自动完工
        const blockers = await this.qualityGate.getReleaseBlockers(workOrderId);
        const canComplete = blockers.quantityMet && blockers.missingKeyCharacteristics.length === 0;

        if (canComplete && canTransition) {
          await this.prisma.workOrder.update({
            where: { id: workOrderId },
            data: {
              status: 'COMPLETED',
              completedAt: new Date(),
              actualEnd: new Date(),
            },
          });

          await this.auditService.log(
            userId,
            'INSPECTION_PASS_COMPLETE_WORK_ORDER',
            'WorkOrder',
            workOrderId,
            { status: woStatus },
            { status: 'COMPLETED', reason: '检验通过自动完工' },
          );
          completion.autoCompleted = true;
          completion.message = '检验合格，工单已自动完工';
        } else if (!canComplete && canTransition) {
          const reasons: string[] = [];
          if (!blockers.quantityMet) {
            reasons.push(
              `累计报工 ${blockers.reportedQty} 未达到计划数量 ${blockers.plannedQty}`,
            );
          }
          if (blockers.missingKeyCharacteristics.length > 0) {
            reasons.push(`关键特性 ${blockers.missingKeyCharacteristics.join('、')} 未判定合格`);
          }
          completion.blockedByQuantity = !blockers.quantityMet;
          completion.missingKeyCharacteristics = blockers.missingKeyCharacteristics;
          completion.message = `检验合格，但${reasons.join('；')}，工单未完工`;

          if (woStatus === 'QC_HOLD') {
            await this.prisma.workOrder.update({
              where: { id: workOrderId },
              data: { status: 'RUNNING' },
            });
          }

          await this.auditService.log(
            userId,
            'INSPECTION_PASS_NOT_COMPLETE',
            'WorkOrder',
            workOrderId,
            { status: woStatus },
            {
              status: woStatus === 'QC_HOLD' ? 'RUNNING' : woStatus,
              reason: completion.message,
              missingKeyCharacteristics: blockers.missingKeyCharacteristics,
            },
          );
        }
      } else if (result === 'FAILED') {
        if (woStatus !== 'QC_HOLD' && woStatus !== 'COMPLETED' && woStatus !== 'SCRAPPED') {
          await this.prisma.workOrder.update({
            where: { id: workOrderId },
            data: { status: 'QC_HOLD' },
          });

          await this.auditService.log(
            userId,
            'INSPECTION_FAIL_HOLD_WORK_ORDER',
            'WorkOrder',
            workOrderId,
            { status: woStatus },
            { status: 'QC_HOLD', reason: `检验不通过，缺陷数: ${defects.length}` },
          );
        }

        const defectQty = (defects || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
        await this.prisma.nonconformance.create({
          data: {
            ncrNo: `NCR-${Date.now().toString().slice(-8)}`,
            sourceType: 'INSPECTION',
            sourceId: inspection.id,
            workOrderId: inspection.workOrderId,
            inspectionRecordId: inspection.id,
            description: `检验不通过 (${inspection.inspectionType})，${defects?.length || 0} 个缺陷，${failedCharacteristics.length} 项特性不合格`,
            quantity: defectQty > 0 ? defectQty : Number(workOrder.quantity),
            status: 'OPEN',
          },
        });
        completion.message = '检验不通过，工单已转入质量扣留并生成 NCR';
      }

      if (result === 'PASSED') {
        await this.closeReworkNcrIfAny(workOrderId, inspection.id, userId);
      }
    }

    await this.auditService.log(
      userId,
      'APPROVE_INSPECTION',
      'InspectionRecord',
      id,
      { result: inspection.result },
      { result, defectCount: defects?.length || 0 },
      null,
      { signedBy: username, signedAt },
    );

    const updated = await this.findInspection(id);
    return { ...updated, completion };
  }

  async waiveInspection(id: string, remarks: string, userId: string, password?: string) {
    const { username } = await this.signatureService.verify(userId, password);
    const signedAt = new Date();
    const inspection = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { workOrder: true },
    });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }
    if (!remarks?.trim()) {
      throw new BadRequestException('让步放行必须填写理由');
    }

    await this.prisma.inspectionRecord.update({
      where: { id },
      data: { result: 'WAIVED', inspectedAt: new Date(), remarks },
    });

    if (inspection.workOrderId && inspection.workOrder) {
      const woStatus = inspection.workOrder.status;
      if (woStatus === 'QC_HOLD') {
        await this.prisma.workOrder.update({
          where: { id: inspection.workOrderId },
          data: {
            status: 'COMPLETED',
            completedAt: new Date(),
            actualEnd: new Date(),
          },
        });

        await this.auditService.log(
          userId,
          'WAIVE_INSPECTION_RELEASE_HOLD',
          'WorkOrder',
          inspection.workOrderId,
          { status: woStatus },
          { status: 'COMPLETED', reason: '让步放行' },
        );
      }
    }

    if (inspection.workOrderId) {
      await this.closeReworkNcrIfAny(inspection.workOrderId, id, userId);
    }

    await this.auditService.log(
      userId,
      'WAIVE_INSPECTION',
      'InspectionRecord',
      id,
      { result: inspection.result },
      { result: 'WAIVED', remarks },
      null,
      { signedBy: username, signedAt },
    );

    return this.findInspection(id);
  }

  async rejectInspection(id: string, remarks: string, userId: string) {
    const inspection = await this.prisma.inspectionRecord.findUnique({
      where: { id },
      include: { workOrder: true },
    });
    if (!inspection) {
      throw new NotFoundException('检验记录不存在');
    }

    await this.prisma.inspectionRecord.update({
      where: { id },
      data: { result: 'REWORK', inspectedAt: new Date(), remarks },
    });

    if (inspection.workOrderId && inspection.workOrder) {
      const woStatus = inspection.workOrder.status;
      if (woStatus === 'QC_HOLD') {
        await this.prisma.workOrder.update({
          where: { id: inspection.workOrderId },
          data: { status: 'RUNNING' },
        });

        await this.auditService.log(
          userId,
          'REJECT_INSPECTION_RESUME_WORK_ORDER',
          'WorkOrder',
          inspection.workOrderId,
          { status: woStatus },
          { status: 'RUNNING', reason: '返工放行' },
        );
      }
    }

    await this.auditService.log(
      userId,
      'REJECT_INSPECTION',
      'InspectionRecord',
      id,
      { result: inspection.result },
      { result: 'REWORK', remarks },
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

  /** 补齐 NCR 关联的源工单、返工工单、复检记录，供前端直接展示 */
  private async enrichNonconformances(ncrs: any[]) {
    const reworkIds = Array.from(new Set(ncrs.map((n) => n.reworkOrderId).filter((id): id is string => !!id)));
    const inspectionIds = Array.from(
      new Set(ncrs.map((n) => n.reinspectionId).filter((id): id is string => !!id)),
    );
    const sourceWoIds = Array.from(
      new Set(ncrs.map((n) => n.workOrderId).filter((id): id is string => !!id)),
    );

    const [reworkOrders, reinspections, sourceWorkOrders] = await Promise.all([
      reworkIds.length
        ? this.prisma.workOrder.findMany({ where: { id: { in: reworkIds } } })
        : Promise.resolve([]),
      inspectionIds.length
        ? this.prisma.inspectionRecord.findMany({ where: { id: { in: inspectionIds } } })
        : Promise.resolve([]),
      sourceWoIds.length
        ? this.prisma.workOrder.findMany({ where: { id: { in: sourceWoIds } } })
        : Promise.resolve([]),
    ]);

    const reworkMap = new Map(reworkOrders.map((item) => [item.id, item]));
    const inspectionMap = new Map(reinspections.map((item) => [item.id, item]));
    const sourceMap = new Map(sourceWorkOrders.map((item) => [item.id, item]));

    return ncrs.map((ncr) => ({
      ...ncr,
      reworkWorkOrder: ncr.reworkOrderId ? reworkMap.get(ncr.reworkOrderId) || null : null,
      reinspection: ncr.reinspectionId ? inspectionMap.get(ncr.reinspectionId) || null : null,
      sourceWorkOrder: ncr.workOrderId ? sourceMap.get(ncr.workOrderId) || null : null,
    }));
  }

  async findNonconformances(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    const ncrs = await this.prisma.nonconformance.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return this.enrichNonconformances(ncrs);
  }

  async findNonconformance(id: string) {
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }
    const [enriched] = await this.enrichNonconformances([ncr]);
    return enriched;
  }

  /**
   * MRB 处置：返工/返修自动创建返工工单；让步/返修/降级必须填写评审理由。
   * 处置后 NCR 进入 DISPOSITIONED，需复检合格或满足关闭条件才可关闭。
   */
  async disposeNonconformance(id: string, dto: MrbDispositionDto, userId: string) {
    const { username } = await this.signatureService.verify(userId, dto.password);
    const signedAt = new Date();
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }
    if (ncr.status === 'CLOSED') {
      throw new BadRequestException('已关闭的 NCR 不能重新处置');
    }
    if (!MRB_DISPOSITIONS.includes(dto.disposition)) {
      throw new BadRequestException('无效的 MRB 处置方式');
    }

    const reason = (dto.reason || '').trim();
    if (REASON_REQUIRED.includes(dto.disposition) && !reason) {
      throw new BadRequestException('让步接收、返修或降级使用必须填写 MRB 评审理由');
    }

    const qty = dto.quantity === undefined ? Number(ncr.quantity) : Number(dto.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new BadRequestException('不合格处置数量必须大于 0');
    }
    if (Number(ncr.quantity) > 0 && qty > Number(ncr.quantity) + 1e-6) {
      throw new BadRequestException(`处置数量不能超过不合格数量 ${ncr.quantity}`);
    }

    let reworkOrder: any = null;
    if (['REWORK', 'REPAIR'].includes(dto.disposition) && !ncr.reworkOrderId) {
      if (dto.createReworkOrder !== false) {
        reworkOrder = await this.createReworkWorkOrder(ncr, qty, userId);
      }
    }

    const updated = await this.prisma.nonconformance.update({
      where: { id },
      data: {
        disposition: dto.disposition,
        dispositionReason: reason || null,
        quantity: qty,
        status: 'DISPOSITIONED',
        mrbApprovedBy: userId,
        mrbApprovedAt: new Date(),
        reworkOrderId: reworkOrder?.id ?? ncr.reworkOrderId ?? null,
      },
    });

    await this.auditService.log(
      userId,
      'MRB_DISPOSITION',
      'Nonconformance',
      id,
      { disposition: ncr.disposition, status: ncr.status, quantity: ncr.quantity },
      {
        disposition: dto.disposition,
        reason,
        quantity: qty,
        reworkOrderNo: reworkOrder?.workOrderNo || null,
      },
      null,
      { signedBy: username, signedAt },
    );

    return this.findNonconformance(updated.id);
  }

  /** 为返工/返修 NCR 创建返工工单，继承源工单产品/路线/设备信息 */
  private async createReworkWorkOrder(ncr: any, quantity: number, userId: string) {
    if (!ncr.workOrderId) {
      throw new BadRequestException('NCR 未关联源工单，无法自动创建返工工单');
    }
    const source = await this.prisma.workOrder.findUnique({
      where: { id: ncr.workOrderId },
      include: { productionOrder: true },
    });
    if (!source) {
      throw new NotFoundException('NCR 关联的源工单不存在');
    }
    if (['CANCELLED', 'SCRAPPED'].includes(source.status)) {
      throw new BadRequestException('源工单已取消或报废，不能创建返工工单');
    }

    const baseNo = source.productionOrder?.productionNo || source.workOrderNo;
    const suffix = ncr.ncrNo.replace(/[^0-9]/g, '').slice(-6);
    let workOrderNo = `${baseNo}-RW-${suffix}`;
    let attempt = 1;
    while (await this.prisma.workOrder.findUnique({ where: { workOrderNo } })) {
      workOrderNo = `${baseNo}-RW-${suffix}-${attempt}`;
      attempt += 1;
    }

    const reworkOrder = await this.prisma.workOrder.create({
      data: {
        workOrderNo,
        productionOrderId: source.productionOrderId,
        salesOrderId: source.salesOrderId,
        productId: source.productId,
        operationNo: `${source.operationNo}-RW`,
        operationName: `返工/返修（${ncr.ncrNo}）`,
        routingId: source.routingId,
        operationId: source.operationId,
        workCenter: source.workCenter,
        standardHours: source.standardHours,
        inspectionRequired: true,
        isKeyOperation: false,
        isSpecialProcess: source.isSpecialProcess,
        keyCharacteristicCount: source.keyCharacteristicCount,
        sequenceNo: source.sequenceNo,
        quantity,
        plannedQty: quantity,
        status: 'CREATED',
        materialLotId: source.materialLotId,
        equipmentId: source.equipmentId,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_REWORK_WORK_ORDER',
      'WorkOrder',
      reworkOrder.id,
      null,
      { workOrderNo, ncrNo: ncr.ncrNo, sourceWorkOrderNo: source.workOrderNo, quantity },
    );

    return reworkOrder;
  }

  /** 返工/返修复检合格或让步放行后，自动关闭对应 NCR 并完结返工工单 */
  private async closeReworkNcrIfAny(workOrderId: string, inspectionId: string, userId: string) {
    const ncr = await this.prisma.nonconformance.findFirst({
      where: { reworkOrderId: workOrderId, status: { not: 'CLOSED' } },
    });
    if (!ncr) {
      return;
    }

    await this.prisma.nonconformance.update({
      where: { id: ncr.id },
      data: {
        reinspectionId: inspectionId,
        status: 'CLOSED',
        closedAt: new Date(),
        closedBy: userId,
      },
    });

    const reworkOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (reworkOrder && !['COMPLETED', 'SCRAPPED', 'CANCELLED'].includes(reworkOrder.status)) {
      await this.prisma.workOrder.update({
        where: { id: workOrderId },
        data: { status: 'COMPLETED', completedAt: new Date(), actualEnd: new Date() },
      });
      await this.auditService.log(
        userId,
        'REWORK_WORK_ORDER_COMPLETED',
        'WorkOrder',
        workOrderId,
        { status: reworkOrder.status },
        { status: 'COMPLETED', reason: `复检合格关闭 NCR ${ncr.ncrNo}` },
      );
    }

    // 返工闭环后解除源工单的质量扣留，由其按正常门禁完工/放行
    if (ncr.workOrderId) {
      const source = await this.prisma.workOrder.findUnique({ where: { id: ncr.workOrderId } });
      if (source?.status === 'QC_HOLD') {
        await this.prisma.workOrder.update({
          where: { id: source.id },
          data: { status: 'RUNNING' },
        });
        await this.auditService.log(
          userId,
          'REWORK_NCR_RELEASE_SOURCE_WORK_ORDER',
          'WorkOrder',
          source.id,
          { status: 'QC_HOLD' },
          { status: 'RUNNING', reason: `返工复检合格关闭 NCR ${ncr.ncrNo}` },
        );
      }
    }

    await this.auditService.log(
      userId,
      'NCR_AUTO_CLOSED_REINSPECTION',
      'Nonconformance',
      ncr.id,
      { status: ncr.status },
      { status: 'CLOSED', inspectionId },
    );
  }

  /**
   * 关闭 NCR：返工/返修必须有合格或让步放行的复检记录；
   * 让步接收必须已有 MRB 批准；报废/退货/降级在处置后可关闭。
   */
  async closeNonconformance(id: string, remarks: string | undefined, userId: string, password?: string) {
    const { username } = await this.signatureService.verify(userId, password);
    const signedAt = new Date();
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }
    if (ncr.status === 'CLOSED') {
      throw new BadRequestException('NCR 已关闭');
    }
    if (!ncr.disposition) {
      throw new BadRequestException('必须先完成 MRB 处置才能关闭 NCR');
    }
    if (!ncr.mrbApprovedAt) {
      throw new BadRequestException('NCR 缺少 MRB 批准记录，不能关闭');
    }

    if (['REWORK', 'REPAIR'].includes(ncr.disposition)) {
      if (!ncr.reworkOrderId) {
        throw new BadRequestException('返工/返修 NCR 未关联返工工单，不能关闭');
      }
      if (!ncr.reinspectionId) {
        throw new BadRequestException('返工/返修后必须完成复检才能关闭 NCR');
      }
      const reinspection = await this.prisma.inspectionRecord.findUnique({
        where: { id: ncr.reinspectionId },
      });
      if (!reinspection || !['PASSED', 'WAIVED'].includes(reinspection.result)) {
        throw new BadRequestException('复检尚未合格或让步放行，不能关闭 NCR');
      }
    }

    const updated = await this.prisma.nonconformance.update({
      where: { id },
      data: { status: 'CLOSED', closedAt: new Date(), closedBy: userId },
    });

    await this.auditService.log(
      userId,
      'CLOSE_NONCONFORMANCE',
      'Nonconformance',
      id,
      { status: ncr.status },
      { status: 'CLOSED', disposition: ncr.disposition, remarks: (remarks || '').trim() },
      null,
      { signedBy: username, signedAt },
    );

    return this.findNonconformance(updated.id);
  }

  async updateNonconformance(id: string, dto: UpdateNonconformanceDto, userId: string) {
    const ncr = await this.prisma.nonconformance.findUnique({ where: { id } });
    if (!ncr) {
      throw new NotFoundException('不合格记录不存在');
    }
    if (ncr.status === 'CLOSED') {
      throw new BadRequestException('已关闭的 NCR 不能修改');
    }
    if (dto.disposition && dto.disposition !== ncr.disposition) {
      throw new BadRequestException('处置方式请通过 MRB 处置接口提交');
    }
    if (dto.status === 'CLOSED') {
      return this.closeNonconformance(id, undefined, userId, dto.password);
    }
    if (dto.status && !['OPEN', 'IN_REVIEW', 'DISPOSITIONED'].includes(dto.status)) {
      throw new BadRequestException('无效的 NCR 状态');
    }

    const oldValue = {
      disposition: ncr.disposition,
      status: ncr.status,
    };

    const updated = await this.prisma.nonconformance.update({
      where: { id },
      data: { status: dto.status },
    });

    await this.auditService.log(
      userId,
      'UPDATE_NONCONFORMANCE',
      'Nonconformance',
      id,
      oldValue,
      { status: dto.status },
    );

    return updated;
  }
}