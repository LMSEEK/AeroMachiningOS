import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface SpcQuery {
  characteristicId?: string;
  productRevisionId?: string;
  operationNo?: string;
  from?: string;
  to?: string;
}

/** 子组样本量与 d2/D3/D4 系数（GB/T 4091 / SPC 控制图常数表） */
const D2_TABLE: Record<number, number> = {
  2: 1.128,
  3: 1.693,
  4: 2.059,
  5: 2.326,
  6: 2.534,
  7: 2.704,
  8: 2.847,
  9: 2.97,
  10: 3.078,
};
const D3_TABLE: Record<number, number> = {
  2: 0,
  3: 0,
  4: 0,
  5: 0,
  6: 0,
  7: 0.076,
  8: 0.136,
  9: 0.184,
  10: 0.223,
};
const D4_TABLE: Record<number, number> = {
  2: 3.267,
  3: 2.574,
  4: 2.282,
  5: 2.114,
  6: 2.004,
  7: 1.924,
  8: 1.864,
  9: 1.816,
  10: 1.777,
};

export interface SubgroupPoint {
  index: number;
  inspectionNo: string;
  inspectedAt: string;
  n: number;
  mean: number;
  range: number;
  min: number;
  max: number;
  outOfSpec: boolean;
}

interface RawResultRow {
  measuredValues: string | null;
  meanValue: number | null;
  measuredValue: string | null;
  lowerLimit: number | null;
  upperLimit: number | null;
  createdAt: Date;
  inspectionRecord: { inspectionNo: string; inspectedAt: Date | null } | null;
}

@Injectable()
export class SpcService {
  constructor(private readonly prisma: PrismaService) {}

  /** 过程能力清单：按特性聚合 Cp/Cpk（组内变差）与 Pp/Ppk（整体变差） */
  async getCapability(query: SpcQuery) {
    const rows = await this.prisma.inspectionCharacteristicResult.findMany({
      where: this.buildWhere(query),
      include: {
        inspectionRecord: { select: { inspectionNo: true, inspectedAt: true } },
        characteristic: {
          select: {
            id: true,
            characteristicNo: true,
            name: true,
            requirement: true,
            category: true,
            dataType: true,
            operationNo: true,
            productRevisionId: true,
            nominalValue: true,
            upperLimit: true,
            lowerLimit: true,
            unit: true,
            sampleSize: true,
            productRevision: {
              select: {
                revisionNo: true,
                product: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const key = row.characteristicId;
      if (!key) continue;
      const list = groups.get(key) || [];
      list.push(row);
      groups.set(key, list);
    }

    const items = Array.from(groups.entries()).map(([characteristicId, groupRows]) =>
      this.analyse(characteristicId, groupRows),
    );

    items.sort((a, b) => {
      const av = a.stats.cpk ?? Number.POSITIVE_INFINITY;
      const bv = b.stats.cpk ?? Number.POSITIVE_INFINITY;
      return av - bv;
    });

    return {
      generatedAt: new Date().toISOString(),
      summary: {
        characteristicCount: items.length,
        sampleCount: items.reduce((sum, item) => sum + item.sampleSize, 0),
        incapableCount: items.filter((item) =>
          ['MARGINAL', 'INCAPABLE'].includes(item.judgement),
        ).length,
        alertCount: items.reduce((sum, item) => sum + item.alerts.length, 0),
      },
      items,
    };
  }

  /** 单特性趋势：子组均值/极差序列 + 控制限，用于控制图 */
  async getTrend(characteristicId: string, query: SpcQuery) {
    const rows = await this.prisma.inspectionCharacteristicResult.findMany({
      where: { ...this.buildWhere(query), characteristicId },
      include: {
        inspectionRecord: { select: { inspectionNo: true, inspectedAt: true } },
        characteristic: {
          select: {
            id: true,
            characteristicNo: true,
            name: true,
            requirement: true,
            category: true,
            dataType: true,
            operationNo: true,
            productRevisionId: true,
            nominalValue: true,
            upperLimit: true,
            lowerLimit: true,
            unit: true,
            sampleSize: true,
            productRevision: {
              select: {
                revisionNo: true,
                product: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (rows.length === 0) {
      const characteristic = await this.prisma.productCharacteristic.findUnique({
        where: { id: characteristicId },
      });
      if (!characteristic) {
        throw new NotFoundException('产品特性不存在');
      }
      return this.analyse(characteristicId, []);
    }

    return this.analyse(characteristicId, rows);
  }

  private buildWhere(query: SpcQuery) {
    const where: any = {
      result: { in: ['PASSED', 'FAILED'] },
      characteristicId: query.characteristicId || { not: null },
    };

    if (query.from || query.to) {
      const inspectedAt: any = {};
      if (query.from) inspectedAt.gte = new Date(query.from);
      if (query.to) {
        const to = new Date(query.to);
        if (!Number.isNaN(to.getTime())) {
          // 日期参数按整天包含
          to.setHours(23, 59, 59, 999);
        }
        inspectedAt.lte = to;
      }
      where.inspectionRecord = { inspectedAt };
    }

    if (query.productRevisionId || query.operationNo) {
      where.characteristic = {};
      if (query.productRevisionId) {
        where.characteristic.productRevisionId = query.productRevisionId;
      }
      if (query.operationNo) {
        where.characteristic.operationNo = query.operationNo;
      }
    }

    return where;
  }

  private parseReadings(row: RawResultRow): number[] {
    let values: number[] = [];
    if (row.measuredValues) {
      try {
        const parsed = JSON.parse(row.measuredValues);
        if (Array.isArray(parsed)) {
          values = parsed.map((value) => Number(value)).filter((value) => Number.isFinite(value));
        }
      } catch {
        values = [];
      }
    }
    if (values.length === 0 && row.meanValue !== null) {
      values = [Number(row.meanValue)];
    }
    if (values.length === 0 && row.measuredValue) {
      values = row.measuredValue
        .split(/[,，;；\s]+/)
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value));
    }
    return values;
  }

  private analyse(characteristicId: string, rows: RawResultRow[]) {
    const characteristic = (rows[0] as any)?.characteristic || null;

    const upperLimit =
      rows.map((row) => row.upperLimit).find((value) => value !== null) ??
      characteristic?.upperLimit ??
      null;
    const lowerLimit =
      rows.map((row) => row.lowerLimit).find((value) => value !== null) ??
      characteristic?.lowerLimit ??
      null;

    const points: { value: number; subgroup: SubgroupPoint }[] = [];
    const subgroups: SubgroupPoint[] = [];
    rows.forEach((row, index) => {
      const values = this.parseReadings(row);
      if (values.length === 0) return;
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      const point: SubgroupPoint = {
        index: index + 1,
        inspectionNo: row.inspectionRecord?.inspectionNo || '',
        inspectedAt: (row.inspectionRecord?.inspectedAt || row.createdAt).toISOString(),
        n: values.length,
        mean: this.round(mean) as number,
        range: this.round(Math.max(...values) - Math.min(...values)) as number,
        min: this.round(Math.min(...values)) as number,
        max: this.round(Math.max(...values)) as number,
        outOfSpec: values.some(
          (value) =>
            (upperLimit !== null && value > upperLimit) ||
            (lowerLimit !== null && value < lowerLimit),
        ),
      };
      subgroups.push(point);
      for (const value of values) {
        points.push({ value, subgroup: point });
      }
    });

    const allValues = points.map((point) => point.value);
    const sampleSize = allValues.length;
    const mean =
      sampleSize > 0 ? allValues.reduce((sum, value) => sum + value, 0) / sampleSize : null;
    const overallVariance =
      sampleSize > 1 && mean !== null
        ? allValues.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (sampleSize - 1)
        : null;
    const stdDev = overallVariance !== null ? Math.sqrt(overallVariance) : null;

    const avgSubgroupSize =
      subgroups.length > 0
        ? subgroups.reduce((sum, item) => sum + item.n, 0) / subgroups.length
        : 0;
    const sizeKey = Math.min(10, Math.max(2, Math.round(avgSubgroupSize) || 2));

    let withinSigma: number | null = null;
    let rangeAvg: number | null = null;
    if (subgroups.length > 0) {
      if (avgSubgroupSize >= 2) {
        rangeAvg = subgroups.reduce((sum, item) => sum + item.range, 0) / subgroups.length;
        withinSigma = rangeAvg / (D2_TABLE[sizeKey] || 1.128);
      } else {
        // 子组为单值时用移动极差估计组内变差
        let mrSum = 0;
        for (let i = 1; i < allValues.length; i++) {
          mrSum += Math.abs(allValues[i] - allValues[i - 1]);
        }
        const mrAvg = allValues.length > 1 ? mrSum / (allValues.length - 1) : 0;
        rangeAvg = mrAvg;
        withinSigma = mrAvg / 1.128;
      }
    }

    const hasBothLimits =
      upperLimit !== null && lowerLimit !== null && upperLimit > lowerLimit;
    const cp =
      hasBothLimits && withinSigma !== null && withinSigma > 0
        ? (upperLimit! - lowerLimit!) / (6 * withinSigma)
        : null;
    const cpk =
      mean !== null && withinSigma !== null && withinSigma > 0
        ? Math.min(
            upperLimit !== null
              ? (upperLimit - mean) / (3 * withinSigma)
              : Number.POSITIVE_INFINITY,
            lowerLimit !== null
              ? (mean - lowerLimit) / (3 * withinSigma)
              : Number.POSITIVE_INFINITY,
          )
        : null;
    const pp =
      hasBothLimits && stdDev !== null && stdDev > 0
        ? (upperLimit! - lowerLimit!) / (6 * stdDev)
        : null;
    const ppk =
      mean !== null && stdDev !== null && stdDev > 0
        ? Math.min(
            upperLimit !== null ? (upperLimit - mean) / (3 * stdDev) : Number.POSITIVE_INFINITY,
            lowerLimit !== null ? (mean - lowerLimit) / (3 * stdDev) : Number.POSITIVE_INFINITY,
          )
        : null;

    const finiteOrNull = (value: number | null) =>
      value === null || !Number.isFinite(value) ? null : value;
    const cpkValue = finiteOrNull(cpk);
    const ppkValue = finiteOrNull(ppk);

    let ucl: number | null = null;
    let lcl: number | null = null;
    let rUcl: number | null = null;
    let rLcl: number | null = null;
    if (mean !== null && withinSigma !== null) {
      const spread =
        avgSubgroupSize >= 2
          ? (3 * withinSigma) / Math.sqrt(avgSubgroupSize)
          : 3 * withinSigma;
      ucl = mean + spread;
      lcl = mean - spread;
    }
    if (rangeAvg !== null) {
      rUcl = (D4_TABLE[sizeKey] || 3.267) * rangeAvg;
      rLcl = (D3_TABLE[sizeKey] || 0) * rangeAvg;
    }

    const outOfControlCount = subgroups.filter(
      (item) => (ucl !== null && item.mean > ucl) || (lcl !== null && item.mean < lcl),
    ).length;
    const outOfSpecCount = subgroups.filter((item) => item.outOfSpec).length;

    const judgement =
      upperLimit === null && lowerLimit === null
        ? 'NO_LIMIT'
        : cpkValue === null
          ? sampleSize < 2
            ? 'INSUFFICIENT'
            : 'NO_VARIATION'
          : cpkValue >= 1.67
            ? 'EXCELLENT'
            : cpkValue >= 1.33
              ? 'CAPABLE'
              : cpkValue >= 1.0
                ? 'MARGINAL'
                : 'INCAPABLE';

    const alerts = this.buildAlerts(
      subgroups,
      mean,
      ucl,
      lcl,
      outOfSpecCount,
      judgement,
      sampleSize,
    );

    return {
      characteristicId,
      characteristicNo: characteristic?.characteristicNo || '',
      name: characteristic?.name || '',
      requirement: characteristic?.requirement || null,
      category: characteristic?.category || null,
      dataType: characteristic?.dataType || 'VARIABLE',
      operationNo: characteristic?.operationNo || null,
      productRevisionId: characteristic?.productRevisionId || null,
      revisionNo: characteristic?.productRevision?.revisionNo || null,
      productCode: characteristic?.productRevision?.product?.code || null,
      productName: characteristic?.productRevision?.product?.name || null,
      unit: characteristic?.unit || null,
      nominalValue: characteristic?.nominalValue ?? null,
      upperLimit,
      lowerLimit,
      sampleSize,
      subgroupCount: subgroups.length,
      stats: {
        mean: this.round(mean),
        stdDev: this.round(stdDev),
        withinSigma: this.round(withinSigma),
        min: sampleSize > 0 ? this.round(Math.min(...allValues)) : null,
        max: sampleSize > 0 ? this.round(Math.max(...allValues)) : null,
        cp: this.round(cp),
        cpk: this.round(cpkValue),
        pp: this.round(pp),
        ppk: this.round(ppkValue),
        rangeAvg: this.round(rangeAvg),
        outOfSpecCount,
        outOfControlCount,
      },
      judgement,
      alerts,
      controlLimits: {
        ucl: this.round(ucl),
        cl: this.round(mean),
        lcl: this.round(lcl),
        rUcl: this.round(rUcl),
        rCl: this.round(rangeAvg),
        rLcl: this.round(rLcl),
      },
      series: subgroups,
    };
  }

  private buildAlerts(
    subgroups: SubgroupPoint[],
    mean: number | null,
    ucl: number | null,
    lcl: number | null,
    outOfSpecCount: number,
    judgement: string,
    sampleSize: number,
  ) {
    const alerts: { code: string; level: 'INFO' | 'WARN' | 'ERROR'; message: string }[] = [];

    if (outOfSpecCount > 0) {
      alerts.push({
        code: 'OUT_OF_SPEC',
        level: 'ERROR',
        message: `${outOfSpecCount} 个子组存在超差读数`,
      });
    }
    const outOfControl = subgroups.filter(
      (item) => (ucl !== null && item.mean > ucl) || (lcl !== null && item.mean < lcl),
    );
    if (outOfControl.length > 0) {
      alerts.push({
        code: 'OUT_OF_CONTROL',
        level: 'ERROR',
        message: `${outOfControl.length} 个子组均值超出控制限（失控）`,
      });
    }
    if (mean !== null) {
      let sameSide = 1;
      for (let i = 1; i < subgroups.length; i++) {
        const prev = subgroups[i - 1].mean - mean;
        const current = subgroups[i].mean - mean;
        if (prev === 0 || current === 0) {
          sameSide = 1;
          continue;
        }
        sameSide = Math.sign(prev) === Math.sign(current) ? sameSide + 1 : 1;
        if (sameSide >= 7) {
          alerts.push({
            code: 'SHIFT_7',
            level: 'WARN',
            message: '连续 7 个子组位于中心线同侧，存在过程偏移',
          });
          break;
        }
      }
      let trend = 1;
      let direction = 0;
      for (let i = 1; i < subgroups.length; i++) {
        const delta = subgroups[i].mean - subgroups[i - 1].mean;
        const sign = delta === 0 ? 0 : Math.sign(delta);
        if (sign !== 0 && sign === direction) {
          trend += 1;
        } else {
          trend = 1;
          direction = sign;
        }
        if (trend >= 6) {
          alerts.push({
            code: 'TREND_6',
            level: 'WARN',
            message: '连续 6 个子组单调变化，存在趋势',
          });
          break;
        }
      }
    }
    if (['MARGINAL', 'INCAPABLE'].includes(judgement)) {
      alerts.push({
        code: 'CAPABILITY_LOW',
        level: judgement === 'INCAPABLE' ? 'ERROR' : 'WARN',
        message: judgement === 'INCAPABLE' ? 'Cpk < 1.00，过程能力不足' : '1.00 ≤ Cpk < 1.33，过程能力临界',
      });
    }
    if (judgement === 'INSUFFICIENT') {
      alerts.push({
        code: 'SAMPLE_SMALL',
        level: 'INFO',
        message: '样本不足（少于 2 个读数），暂无法计算过程能力',
      });
    } else if (sampleSize > 0 && sampleSize < 25) {
      alerts.push({
        code: 'SAMPLE_SMALL',
        level: 'INFO',
        message: `样本量 ${sampleSize} 偏少（建议 ≥ 25），能力指数仅供参考`,
      });
    }

    return alerts;
  }

  private round(value: number | null, digits = 4) {
    if (value === null || !Number.isFinite(value)) return null;
    return Number(value.toFixed(digits));
  }
}
