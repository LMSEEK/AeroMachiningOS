import { BadRequestException, NotFoundException } from '@nestjs/common';
import { QualityService } from './quality.service';

/** 构造 service 及依赖 mock */
function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateInspectionNo: jest.fn().mockResolvedValue('INS-20260101-0001') };
  const qualityGate = {
    getReleaseBlockers: jest.fn().mockResolvedValue({
      quantityMet: true,
      missingKeyCharacteristics: [],
      reportedQty: 10,
      plannedQty: 10,
    }),
  };
  const signatureService = { verify: jest.fn().mockResolvedValue({ username: 'tester' }) };
  const svc = new QualityService(
    prisma as any,
    auditService as any,
    numberingService as any,
    qualityGate as any,
    signatureService as any,
  );
  return { svc, auditService, numberingService, qualityGate, signatureService };
}

const INSPECTION = {
  id: 'ins1',
  inspectionNo: 'INS-0001',
  sourceType: 'PROCESS',
  sourceId: 'wo1',
  workOrderId: 'wo1',
  operationNo: 'OP20',
  inspectionType: 'PROCESS',
  result: 'PENDING',
  remarks: null,
  workOrder: { id: 'wo1', status: 'RUNNING', quantity: 10 },
  characteristicResults: [{ id: 'r1', result: 'PASSED', characteristicNo: 'KC-01' }],
  defects: [],
};

describe('QualityService', () => {
  describe('createInspection', () => {
    it('工单存在时按工单工序创建检验记录', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({ id: 'wo1', operationNo: 'OP20', productionOrderId: null }),
        },
        inspectionRecord: {
          create: jest.fn().mockResolvedValue(INSPECTION),
          findUnique: jest.fn().mockResolvedValue(INSPECTION),
        },
      };
      const { svc, auditService } = makeService(prisma);

      const dto = { sourceType: 'PROCESS', sourceId: 'wo1', workOrderId: 'wo1', inspectionType: 'PROCESS' };
      const result = await svc.createInspection(dto, 'u1');

      expect(result.id).toBe('ins1');
      expect(prisma.inspectionRecord.create).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith('u1', 'CREATE_INSPECTION', 'InspectionRecord', 'ins1', null, expect.anything());
    });

    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        workOrder: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);

      const dto = { sourceType: 'PROCESS', sourceId: 'x', workOrderId: 'x', inspectionType: 'PROCESS' };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无工单且特性未判定时抛 BadRequestException', async () => {
      const prisma: any = {
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS',
        sourceId: 'x',
        inspectionType: 'PROCESS',
        characteristicResults: [{ characteristicNo: 'KC-01', name: '孔径' }],
      };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow(BadRequestException);
    });

    it('特性编号重复时抛 BadRequestException', async () => {
      const prisma: any = { productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) } };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS',
        sourceId: 'x',
        inspectionType: 'PROCESS',
        characteristicResults: [
          { characteristicNo: 'KC-01', name: '孔径', result: 'PASSED' },
          { characteristicNo: 'KC-01', name: '孔径2', result: 'PASSED' },
        ],
      };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow('重复提交');
    });

    it('按 characteristicId 获取定义并自动按公差判定', async () => {
      const definition = {
        id: 'c1',
        characteristicNo: 'KC-01',
        name: '孔径',
        nominalValue: 10,
        lowerLimit: 9,
        upperLimit: 11,
        unit: 'mm',
        sampleSize: 2,
        dataType: 'VARIABLE',
        gaugeId: null,
      };
      const prisma: any = {
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([definition]) },
        inspectionRecord: {
          create: jest.fn().mockResolvedValue(INSPECTION),
          findUnique: jest.fn().mockResolvedValue(INSPECTION),
        },
      };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS',
        sourceId: 'x',
        inspectionType: 'PROCESS',
        characteristicResults: [
          { characteristicId: 'c1', characteristicNo: 'KC-01', name: '孔径', measuredValues: [10, 10.5] },
        ],
      };
      const result = await svc.createInspection(dto, 'u1');
      expect(result.id).toBe('ins1');

      const createData = prisma.inspectionRecord.create.mock.calls[0][0].data;
      const char = createData.characteristicResults.create[0];
      expect(char.result).toBe('PASSED');
      expect(char.meanValue).toBe(10.25);
    });

    it('样本量不匹配时抛 BadRequestException', async () => {
      const definition = {
        id: 'c1', characteristicNo: 'KC-01', name: '孔径', nominalValue: 10,
        lowerLimit: 9, upperLimit: 11, unit: 'mm', sampleSize: 3, dataType: 'VARIABLE', gaugeId: null,
      };
      const prisma: any = { productCharacteristic: { findMany: jest.fn().mockResolvedValue([definition]) } };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS', sourceId: 'x', inspectionType: 'PROCESS',
        characteristicResults: [
          { characteristicId: 'c1', characteristicNo: 'KC-01', name: '孔径', measuredValues: [10, 10.5] },
        ],
      };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow('样本量');
    });

    it('量具不存在时抛 BadRequestException', async () => {
      const definition = {
        id: 'c1', characteristicNo: 'KC-01', name: '孔径', nominalValue: 10,
        lowerLimit: 9, upperLimit: 11, unit: 'mm', sampleSize: 2, dataType: 'VARIABLE', gaugeId: 'g1',
      };
      const prisma: any = {
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([definition]) },
        gauge: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS', sourceId: 'x', inspectionType: 'PROCESS',
        characteristicResults: [
          { characteristicId: 'c1', characteristicNo: 'KC-01', name: '孔径', measuredValues: [10, 10.5] },
        ],
      };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow('量具不存在');
    });

    it('量具校准已过期时抛 BadRequestException', async () => {
      const definition = {
        id: 'c1', characteristicNo: 'KC-01', name: '孔径', nominalValue: 10,
        lowerLimit: 9, upperLimit: 11, unit: 'mm', sampleSize: 2, dataType: 'VARIABLE', gaugeId: 'g1',
      };
      const prisma: any = {
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([definition]) },
        gauge: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'g1', gaugeNo: 'G-01', name: '卡尺', status: 'ACTIVE',
            nextCalibrationAt: new Date('2020-01-01T00:00:00.000Z'),
          }),
        },
      };
      const { svc } = makeService(prisma);

      const dto = {
        sourceType: 'PROCESS', sourceId: 'x', inspectionType: 'PROCESS',
        characteristicResults: [
          { characteristicId: 'c1', characteristicNo: 'KC-01', name: '孔径', measuredValues: [10, 10.5] },
        ],
      };
      await expect(svc.createInspection(dto, 'u1')).rejects.toThrow('校准已过期');
    });
  });

  describe('getSpcForCharacteristic', () => {
    it('特性不存在时抛 NotFoundException', async () => {
      const prisma: any = { productCharacteristic: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.getSpcForCharacteristic('missing')).rejects.toThrow(NotFoundException);
    });

    it('按原始读数计算 Cp/Cpk 与均值', async () => {
      const characteristic = {
        id: 'c1', characteristicNo: 'KC-01', name: '孔径', category: 'CRITICAL',
        dataType: 'VARIABLE', nominalValue: 10, upperLimit: 11, lowerLimit: 9, unit: 'mm', sampleSize: 2,
      };
      const results = Array.from({ length: 4 }, () => ({
        characteristicId: 'c1',
        measuredValues: JSON.stringify([10, 10.5]),
        meanValue: null,
        measuredValue: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        inspectionRecord: { inspectionNo: 'INS-1', inspectedAt: new Date('2026-01-01T00:00:00.000Z') },
      }));
      const prisma: any = {
        productCharacteristic: { findUnique: jest.fn().mockResolvedValue(characteristic) },
        inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue(results) },
      };
      const { svc } = makeService(prisma);

      const result = await svc.getSpcForCharacteristic('c1');
      expect(result.sampleCount).toBe(8);
      expect(result.stats.mean).toBe(10.25);
      expect(result.stats.min).toBe(10);
      expect(result.stats.max).toBe(10.5);
    });

    it('无读数时样本数为 0', async () => {
      const characteristic = {
        id: 'c1', characteristicNo: 'KC-01', name: '孔径', category: 'CRITICAL',
        dataType: 'VARIABLE', nominalValue: 10, upperLimit: 11, lowerLimit: 9, unit: 'mm', sampleSize: 2,
      };
      const prisma: any = {
        productCharacteristic: { findUnique: jest.fn().mockResolvedValue(characteristic) },
        inspectionCharacteristicResult: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      const result = await svc.getSpcForCharacteristic('c1');
      expect(result.sampleCount).toBe(0);
      expect(result.stats.mean).toBeNull();
    });
  });

  describe('findInspections', () => {
    it('未指定检验类型时排除 IQC', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { inspectionRecord: { findMany } };
      const { svc } = makeService(prisma);

      await svc.findInspections();
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { inspectionType: { not: 'IQC' } },
      }));
    });

    it('指定检验类型时按类型过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { inspectionRecord: { findMany } };
      const { svc } = makeService(prisma);

      await svc.findInspections(undefined, undefined, 'IQC');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { inspectionType: 'IQC' },
      }));
    });
  });

  describe('findInspection', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findInspection('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('approveInspection', () => {
    it('检验单不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.approveInspection('missing', [], 'u1')).rejects.toThrow(NotFoundException);
    });

    it('检验单已处理时抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue({ ...INSPECTION, result: 'PASSED' }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approveInspection('ins1', [], 'u1', 'pwd')).rejects.toThrow('不能重复审批');
    });

    it('存在未判定特性时抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue({
            ...INSPECTION,
            characteristicResults: [{ id: 'r1', result: 'PENDING', characteristicNo: 'KC-01' }],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approveInspection('ins1', [], 'u1', 'pwd')).rejects.toThrow('尚未判定');
    });

    it('合格且数量达标时自动完工工单', async () => {
      const inspection = {
        ...INSPECTION,
        workOrder: { id: 'wo1', status: 'RUNNING', quantity: 10 },
        characteristicResults: [{ id: 'r1', result: 'PASSED', characteristicNo: 'KC-01' }],
      };
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue(inspection),
          update: jest.fn().mockResolvedValue(inspection),
        },
        workOrder: { update: jest.fn().mockResolvedValue({}) },
        defect: { create: jest.fn() },
        nonconformance: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc, auditService } = makeService(prisma);

      const result = await svc.approveInspection('ins1', [], 'u1', 'pwd');
      expect(result.completion.autoCompleted).toBe(true);
      expect(result.completion.message).toBe('检验合格，工单已自动完工');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED' }),
      }));
      expect(auditService.log).toHaveBeenCalled();
    });

    it('合格但数量不足时不完工', async () => {
      const inspection = {
        ...INSPECTION,
        workOrder: { id: 'wo1', status: 'RUNNING', quantity: 10 },
        characteristicResults: [{ id: 'r1', result: 'PASSED', characteristicNo: 'KC-01' }],
      };
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue(inspection),
          update: jest.fn().mockResolvedValue(inspection),
        },
        workOrder: { update: jest.fn().mockResolvedValue({}) },
        nonconformance: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc, qualityGate } = makeService(prisma);
      qualityGate.getReleaseBlockers.mockResolvedValue({
        quantityMet: false, missingKeyCharacteristics: [], reportedQty: 5, plannedQty: 10,
      });

      const result = await svc.approveInspection('ins1', [], 'u1', 'pwd');
      expect(result.completion.blockedByQuantity).toBe(true);
      expect(result.completion.autoCompleted).toBe(false);
    });

    it('不合格时转入质量扣留并生成 NCR', async () => {
      const inspection = {
        ...INSPECTION,
        workOrder: { id: 'wo1', status: 'RUNNING', quantity: 10 },
        characteristicResults: [{ id: 'r1', result: 'PASSED', characteristicNo: 'KC-01' }],
      };
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue(inspection),
          update: jest.fn().mockResolvedValue(inspection),
        },
        workOrder: { update: jest.fn().mockResolvedValue({}) },
        defect: { create: jest.fn().mockResolvedValue({}) },
        nonconformance: { create: jest.fn().mockResolvedValue({ id: 'ncr1' }) },
      };
      const { svc } = makeService(prisma);

      const defects = [{ inspectionRecordId: 'ins1', defectCode: 'D1', description: '划伤', quantity: 2 }];
      const result = await svc.approveInspection('ins1', defects, 'u1', 'pwd');
      expect(result.completion.message).toContain('转入质量扣留');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'QC_HOLD' }),
      }));
      expect(prisma.nonconformance.create).toHaveBeenCalled();
    });
  });

  describe('waiveInspection', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.waiveInspection('missing', '理由', 'u1', 'pwd')).rejects.toThrow(NotFoundException);
    });

    it('未填写理由时抛 BadRequestException', async () => {
      const prisma: any = {
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ ...INSPECTION, workOrder: null, workOrderId: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.waiveInspection('ins1', '  ', 'u1', 'pwd')).rejects.toThrow('必须填写理由');
    });

    it('扣留工单让步放行后完工', async () => {
      const inspection = {
        ...INSPECTION,
        workOrder: { id: 'wo1', status: 'QC_HOLD', quantity: 10 },
      };
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue(inspection),
          update: jest.fn().mockResolvedValue(inspection),
        },
        workOrder: { update: jest.fn().mockResolvedValue({}) },
        nonconformance: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);

      await svc.waiveInspection('ins1', '客户让步', 'u1', 'pwd');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED' }),
      }));
    });
  });

  describe('rejectInspection', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { inspectionRecord: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.rejectInspection('missing', '返工', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('扣留工单返工放行后恢复运行', async () => {
      const inspection = { ...INSPECTION, workOrder: { id: 'wo1', status: 'QC_HOLD', quantity: 10 } };
      const prisma: any = {
        inspectionRecord: {
          findUnique: jest.fn().mockResolvedValue(inspection),
          update: jest.fn().mockResolvedValue(inspection),
        },
        workOrder: { update: jest.fn().mockResolvedValue({}) },
      };
      const { svc } = makeService(prisma);

      await svc.rejectInspection('ins1', '返工', 'u1');
      expect(prisma.workOrder.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'RUNNING' }),
      }));
    });
  });

  describe('createNonconformance', () => {
    it('创建 NCR 并记录审计日志', async () => {
      const prisma: any = {
        nonconformance: { create: jest.fn().mockResolvedValue({ id: 'ncr1', ncrNo: 'NCR-1' }) },
      };
      const { svc, auditService } = makeService(prisma);

      const dto = { sourceType: 'PROCESS', sourceId: 'x', description: '不合格' };
      const result = await svc.createNonconformance(dto, 'u1');
      expect(result.id).toBe('ncr1');
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('findNonconformances / findNonconformance', () => {
    it('按状态过滤并富化关联对象', async () => {
      const ncr = { id: 'ncr1', workOrderId: 'wo1', reworkOrderId: null, reinspectionId: null };
      const prisma: any = {
        nonconformance: {
          findMany: jest.fn().mockResolvedValue([ncr]),
          findUnique: jest.fn().mockResolvedValue(ncr),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([{ id: 'wo1' }]) },
      };
      const { svc } = makeService(prisma);

      const list = await svc.findNonconformances('OPEN');
      expect(list[0].sourceWorkOrder.id).toBe('wo1');

      const one = await svc.findNonconformance('ncr1');
      expect(one.sourceWorkOrder.id).toBe('wo1');
    });

    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findNonconformance('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('disposeNonconformance', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('missing', { disposition: 'SCRAP' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已关闭 NCR 不能重新处置', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'CLOSED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('ncr1', { disposition: 'SCRAP' }, 'u1')).rejects.toThrow('不能重新处置');
    });

    it('无效处置方式抛 BadRequestException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('ncr1', { disposition: 'BAD' }, 'u1')).rejects.toThrow('无效的 MRB 处置方式');
    });

    it('让步接收未填理由抛 BadRequestException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('ncr1', { disposition: 'USE_AS_IS' }, 'u1')).rejects.toThrow('必须填写');
    });

    it('处置数量超过不合格数量抛 BadRequestException', async () => {
      const prisma: any = {
        nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN', quantity: 5 }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('ncr1', { disposition: 'SCRAP', quantity: 10 }, 'u1')).rejects.toThrow('不能超过');
    });

    it('报废处置更新 NCR 为已处置', async () => {
      const ncr = { id: 'ncr1', status: 'OPEN', quantity: 5, disposition: null, workOrderId: null, reworkOrderId: null };
      const updated = { ...ncr, status: 'DISPOSITIONED', disposition: 'SCRAP' };
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue(ncr),
          update: jest.fn().mockResolvedValue(updated),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc, auditService } = makeService(prisma);

      await svc.disposeNonconformance('ncr1', { disposition: 'SCRAP', quantity: 3, password: 'pwd' }, 'u1');
      expect(prisma.nonconformance.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'DISPOSITIONED', disposition: 'SCRAP', quantity: 3 }),
      }));
      expect(auditService.log).toHaveBeenCalled();
    });

    it('返工且未关联源工单时抛 BadRequestException', async () => {
      const ncr = { id: 'ncr1', status: 'OPEN', quantity: 5, disposition: null, workOrderId: null, reworkOrderId: null };
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue(ncr) } };
      const { svc } = makeService(prisma);
      await expect(svc.disposeNonconformance('ncr1', { disposition: 'REWORK' }, 'u1')).rejects.toThrow('未关联源工单');
    });

    it('返工处置自动创建返工工单', async () => {
      const ncr = {
        id: 'ncr1', ncrNo: 'NCR-00123456', status: 'OPEN', quantity: 5,
        disposition: null, workOrderId: 'wo1', reworkOrderId: null,
      };
      const source = {
        id: 'wo1', workOrderNo: 'WO-001', productionOrder: { productionNo: 'PR-001' },
        productionOrderId: 'po1', salesOrderId: null, productId: 'p1', operationNo: 'OP20',
        operationName: '铣', routingId: null, operationId: null, workCenter: null,
        standardHours: null, isSpecialProcess: false, keyCharacteristicCount: 0,
        sequenceNo: 1, materialLotId: null, equipmentId: null, status: 'RUNNING',
      };
      const reworkOrder = { id: 'rw1', workOrderNo: 'PR-001-RW-123456' };
      const updated = { ...ncr, status: 'DISPOSITIONED', disposition: 'REWORK', reworkOrderId: 'rw1' };
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue(ncr),
          update: jest.fn().mockResolvedValue(updated),
        },
        workOrder: {
          findUnique: jest.fn().mockImplementation((args: any) =>
            args.where.workOrderNo ? Promise.resolve(null) : Promise.resolve(source)),
          create: jest.fn().mockResolvedValue(reworkOrder),
          findMany: jest.fn().mockResolvedValue([]),
        },
      };
      const { svc } = makeService(prisma);

      await svc.disposeNonconformance('ncr1', { disposition: 'REWORK', quantity: 5, password: 'pwd' }, 'u1');
      expect(prisma.workOrder.create).toHaveBeenCalled();
      expect(prisma.nonconformance.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ reworkOrderId: 'rw1' }),
      }));
    });
  });

  describe('closeNonconformance', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.closeNonconformance('missing', undefined, 'u1', 'pwd')).rejects.toThrow(NotFoundException);
    });

    it('已关闭 NCR 抛 BadRequestException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'CLOSED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.closeNonconformance('ncr1', undefined, 'u1', 'pwd')).rejects.toThrow('NCR 已关闭');
    });

    it('未处置时抛 BadRequestException', async () => {
      const prisma: any = {
        nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN', disposition: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeNonconformance('ncr1', undefined, 'u1', 'pwd')).rejects.toThrow('必须先完成 MRB 处置');
    });

    it('缺 MRB 批准记录抛 BadRequestException', async () => {
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'DISPOSITIONED', disposition: 'SCRAP', mrbApprovedAt: null }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeNonconformance('ncr1', undefined, 'u1', 'pwd')).rejects.toThrow('缺少 MRB 批准记录');
    });

    it('返工 NCR 复检未合格抛 BadRequestException', async () => {
      const ncr = {
        id: 'ncr1', status: 'DISPOSITIONED', disposition: 'REWORK',
        mrbApprovedAt: new Date(), reworkOrderId: 'rw1', reinspectionId: 'ri1',
      };
      const prisma: any = {
        nonconformance: { findUnique: jest.fn().mockResolvedValue(ncr) },
        inspectionRecord: { findUnique: jest.fn().mockResolvedValue({ id: 'ri1', result: 'PENDING' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.closeNonconformance('ncr1', undefined, 'u1', 'pwd')).rejects.toThrow('复检尚未合格');
    });

    it('报废 NCR 处置后可关闭', async () => {
      const ncr = {
        id: 'ncr1', status: 'DISPOSITIONED', disposition: 'SCRAP', mrbApprovedAt: new Date(),
        workOrderId: null, reworkOrderId: null, reinspectionId: null,
      };
      const updated = { ...ncr, status: 'CLOSED' };
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue(ncr),
          update: jest.fn().mockResolvedValue(updated),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      await svc.closeNonconformance('ncr1', '已完成', 'u1', 'pwd');
      expect(prisma.nonconformance.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CLOSED' }),
      }));
    });
  });

  describe('updateNonconformance', () => {
    it('记录不存在时抛 NotFoundException', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateNonconformance('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('已关闭 NCR 不能修改', async () => {
      const prisma: any = { nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'CLOSED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.updateNonconformance('ncr1', {}, 'u1')).rejects.toThrow('不能修改');
    });

    it('直接改处置方式抛 BadRequestException', async () => {
      const prisma: any = {
        nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN', disposition: 'SCRAP' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateNonconformance('ncr1', { disposition: 'REWORK' }, 'u1')).rejects.toThrow('MRB 处置接口');
    });

    it('无效状态抛 BadRequestException', async () => {
      const prisma: any = {
        nonconformance: { findUnique: jest.fn().mockResolvedValue({ id: 'ncr1', status: 'OPEN', disposition: null }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateNonconformance('ncr1', { status: 'BAD' }, 'u1')).rejects.toThrow('无效的 NCR 状态');
    });

    it('更新状态成功', async () => {
      const ncr = { id: 'ncr1', status: 'OPEN', disposition: null };
      const updated = { ...ncr, status: 'IN_REVIEW' };
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue(ncr),
          update: jest.fn().mockResolvedValue(updated),
        },
      };
      const { svc } = makeService(prisma);

      const result = await svc.updateNonconformance('ncr1', { status: 'IN_REVIEW' }, 'u1');
      expect(result.status).toBe('IN_REVIEW');
    });

    it('状态置为 CLOSED 时委托 closeNonconformance', async () => {
      const ncr = {
        id: 'ncr1', status: 'DISPOSITIONED', disposition: 'SCRAP', mrbApprovedAt: new Date(),
        workOrderId: null, reworkOrderId: null, reinspectionId: null,
      };
      const prisma: any = {
        nonconformance: {
          findUnique: jest.fn().mockResolvedValue(ncr),
          update: jest.fn().mockResolvedValue({ ...ncr, status: 'CLOSED' }),
        },
        workOrder: { findMany: jest.fn().mockResolvedValue([]) },
      };
      const { svc } = makeService(prisma);

      await svc.updateNonconformance('ncr1', { status: 'CLOSED', password: 'pwd' }, 'u1');
      expect(prisma.nonconformance.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'CLOSED' }),
      }));
    });
  });
});
