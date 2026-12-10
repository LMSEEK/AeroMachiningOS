import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateGaugeDto {
  gaugeNo: string;
  name: string;
  type: string;
  model?: string;
  manufacturer?: string;
  range?: string;
  accuracy?: string;
  location?: string;
  calibrationCycleDays?: number;
  nextCalibrationAt?: string;
  custodianId?: string;
  remarks?: string;
}

export interface UpdateGaugeDto {
  name?: string;
  type?: string;
  model?: string;
  manufacturer?: string;
  range?: string;
  accuracy?: string;
  location?: string;
  calibrationCycleDays?: number;
  nextCalibrationAt?: string;
  custodianId?: string;
  remarks?: string;
  status?: string;
}

export interface CalibrateGaugeDto {
  result?: string;
  calibratedAt?: string;
  certificateNo?: string;
  calibratedBy?: string;
  cost?: number;
  remarks?: string;
}

const CALIBRATION_RESULTS = ['PASSED', 'FAILED', 'LIMITED'];
const GAUGE_STATUSES = ['ACTIVE', 'OUT_OF_SERVICE', 'SCRAPPED'];
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class GaugesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  private parseDate(value: string | undefined, label: string): Date | null {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException(`${label}格式不正确`);
    }
    return d;
  }

  async create(dto: CreateGaugeDto, userId: string) {
    if (!dto.gaugeNo?.trim() || !dto.name?.trim() || !dto.type?.trim()) {
      throw new BadRequestException('量具编号、名称、类型不能为空');
    }

    const existing = await this.prisma.gauge.findUnique({
      where: { gaugeNo: dto.gaugeNo.trim() },
    });
    if (existing) {
      throw new ConflictException('量具编号已存在');
    }

    const cycle = dto.calibrationCycleDays ?? 365;
    if (!Number.isInteger(cycle) || cycle <= 0) {
      throw new BadRequestException('校准周期必须为正整数天');
    }

    const parsedNext = this.parseDate(dto.nextCalibrationAt, '下次校准日期');
    const nextCalibrationAt = parsedNext || new Date(Date.now() + cycle * DAY_MS);

    const gauge = await this.prisma.gauge.create({
      data: {
        gaugeNo: dto.gaugeNo.trim(),
        name: dto.name.trim(),
        type: dto.type.trim(),
        model: dto.model,
        manufacturer: dto.manufacturer,
        range: dto.range,
        accuracy: dto.accuracy,
        location: dto.location,
        calibrationCycleDays: cycle,
        nextCalibrationAt,
        custodianId: dto.custodianId || null,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_GAUGE',
      'Gauge',
      gauge.id,
      null,
      { gaugeNo: gauge.gaugeNo, name: gauge.name, nextCalibrationAt },
    );

    return gauge;
  }

  async findAll(status?: string, keyword?: string) {
    const where: any = {};
    if (status) where.status = status;
    if (keyword?.trim()) {
      const kw = keyword.trim();
      where.OR = [{ gaugeNo: { contains: kw } }, { name: { contains: kw } }];
    }

    return this.prisma.gauge.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** 校准到期/逾期的量具 */
  async findOverdue() {
    return this.prisma.gauge.findMany({
      where: {
        status: { not: 'SCRAPPED' },
        nextCalibrationAt: { lte: new Date() },
      },
      orderBy: { nextCalibrationAt: 'asc' },
    });
  }

  async findOne(id: string) {
    const gauge = await this.prisma.gauge.findUnique({
      where: { id },
      include: { records: { orderBy: { calibratedAt: 'desc' } } },
    });
    if (!gauge) {
      throw new NotFoundException('量具不存在');
    }
    return gauge;
  }

  async update(id: string, dto: UpdateGaugeDto, userId: string) {
    const gauge = await this.prisma.gauge.findUnique({ where: { id } });
    if (!gauge) {
      throw new NotFoundException('量具不存在');
    }

    const data: any = { ...dto };

    if (dto.calibrationCycleDays !== undefined) {
      const cycle = Number(dto.calibrationCycleDays);
      if (!Number.isInteger(cycle) || cycle <= 0) {
        throw new BadRequestException('校准周期必须为正整数天');
      }
      data.calibrationCycleDays = cycle;
      const base = gauge.lastCalibratedAt || new Date();
      data.nextCalibrationAt = new Date(base.getTime() + cycle * DAY_MS);
    }

    if (dto.nextCalibrationAt) {
      data.nextCalibrationAt = this.parseDate(dto.nextCalibrationAt, '下次校准日期');
    }

    if (dto.status && !GAUGE_STATUSES.includes(dto.status)) {
      throw new BadRequestException(`量具状态不合法：${dto.status}`);
    }

    const updated = await this.prisma.gauge.update({ where: { id }, data });

    await this.auditService.log(
      userId,
      'UPDATE_GAUGE',
      'Gauge',
      id,
      { name: gauge.name, status: gauge.status, nextCalibrationAt: gauge.nextCalibrationAt },
      dto,
    );

    return updated;
  }

  /** 执行校准：生成校准记录并顺延下次校准日期 */
  async calibrate(id: string, dto: CalibrateGaugeDto, userId: string) {
    const gauge = await this.prisma.gauge.findUnique({ where: { id } });
    if (!gauge) {
      throw new NotFoundException('量具不存在');
    }

    const result = dto.result || 'PASSED';
    if (!CALIBRATION_RESULTS.includes(result)) {
      throw new BadRequestException(`校准结果不合法：${result}`);
    }

    if (dto.cost !== undefined && dto.cost !== null && Number(dto.cost) < 0) {
      throw new BadRequestException('校准费用不能为负数');
    }

    const calibratedAt = this.parseDate(dto.calibratedAt, '校准日期') || new Date();
    const recordNo = await this.numberingService.generateCalibrationRecordNo();
    const nextCalibrationAt = new Date(
      calibratedAt.getTime() + gauge.calibrationCycleDays * DAY_MS,
    );
    const status = result === 'FAILED' ? 'OUT_OF_SERVICE' : 'ACTIVE';

    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.calibrationRecord.create({
        data: {
          recordNo,
          gaugeId: id,
          calibratedAt,
          result,
          certificateNo: dto.certificateNo,
          calibratedBy: dto.calibratedBy,
          cost: dto.cost !== undefined && dto.cost !== null ? dto.cost : null,
          remarks: dto.remarks,
        },
      });

      await tx.gauge.update({
        where: { id },
        data: { lastCalibratedAt: calibratedAt, nextCalibrationAt, status },
      });

      return created;
    });

    await this.auditService.log(
      userId,
      'CALIBRATE_GAUGE',
      'CalibrationRecord',
      record.id,
      null,
      { recordNo, gaugeId: id, result, nextCalibrationAt },
    );

    return record;
  }

  async findCalibrationRecords(gaugeId: string) {
    const gauge = await this.prisma.gauge.findUnique({ where: { id: gaugeId } });
    if (!gauge) {
      throw new NotFoundException('量具不存在');
    }
    return this.prisma.calibrationRecord.findMany({
      where: { gaugeId },
      orderBy: { calibratedAt: 'desc' },
    });
  }

  /** 报废（软删除） */
  async scrap(id: string, userId: string) {
    const gauge = await this.prisma.gauge.findUnique({ where: { id } });
    if (!gauge) {
      throw new NotFoundException('量具不存在');
    }

    await this.prisma.gauge.update({
      where: { id },
      data: { status: 'SCRAPPED' },
    });

    await this.auditService.log(
      userId,
      'SCRAP_GAUGE',
      'Gauge',
      id,
      { status: gauge.status },
      { status: 'SCRAPPED' },
    );

    return { message: '量具已报废' };
  }
}
