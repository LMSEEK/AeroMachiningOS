import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FaiService } from './fai.service';

function makeService(prisma: any) {
  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const numberingService = { generateFaiNo: jest.fn().mockResolvedValue('FAI-20260101-001') };
  const signatureService = { verify: jest.fn().mockResolvedValue({ username: 'tester' }) };
  const svc = new FaiService(prisma as any, auditService as any, numberingService as any, signatureService as any);
  return { svc, auditService, numberingService, signatureService };
}

const DRAFT_REPORT = { id: 'fai1', status: 'DRAFT' };

describe('FaiService', () => {
  describe('create', () => {
    it('工单不存在时抛 NotFoundException', async () => {
      const prisma: any = { workOrder: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ workOrderId: 'x' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无工单且无产品版本时抛 BadRequestException', async () => {
      const prisma: any = {};
      const { svc } = makeService(prisma);
      await expect(svc.create({}, 'u1')).rejects.toThrow('必须选择工单或产品版本');
    });

    it('产品版本不存在时抛 NotFoundException', async () => {
      const prisma: any = { productRevision: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.create({ productRevisionId: 'rev1' }, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无效 FAI 类型抛 BadRequestException', async () => {
      const prisma: any = {
        productRevision: { findUnique: jest.fn().mockResolvedValue({ productId: 'p1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.create({ productRevisionId: 'rev1', faiType: 'BAD' }, 'u1')).rejects.toThrow('FAI 类型');
    });

    it('基于产品版本创建 FAI 并带出特性清单', async () => {
      const prisma: any = {
        productRevision: { findUnique: jest.fn().mockResolvedValue({ productId: 'p1' }) },
        productCharacteristic: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'c1', characteristicNo: 'KC-01', name: '孔径', requirement: '10±1', category: 'CRITICAL', operationNo: 'OP20' },
          ]),
        },
        faiReport: { create: jest.fn().mockResolvedValue({ id: 'fai1', faiNo: 'FAI-001' }) },
      };
      const { svc, auditService } = makeService(prisma);

      const result = await svc.create({ productRevisionId: 'rev1' }, 'u1');
      expect(result.id).toBe('fai1');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('基于工单创建 FAI 并带出特殊过程', async () => {
      const prisma: any = {
        workOrder: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'wo1', productId: 'p1', productionOrderId: 'po1', salesOrderId: 'so1',
            routingId: 'rt1', productionOrder: { productRevisionId: 'rev1' },
          }),
        },
        productCharacteristic: { findMany: jest.fn().mockResolvedValue([]) },
        operation: {
          findMany: jest.fn().mockResolvedValue([
            { operationNo: 'OP30', name: '热处理', specialProcessType: 'HT', processApprovalNo: null },
          ]),
        },
        faiReport: { create: jest.fn().mockResolvedValue({ id: 'fai1' }) },
      };
      const { svc } = makeService(prisma);

      await svc.create({ workOrderId: 'wo1' }, 'u1');
      const createData = prisma.faiReport.create.mock.calls[0][0].data;
      expect(createData.processes.create.length).toBe(1);
      expect(createData.processes.create[0].name).toBe('OP30 热处理');
    });
  });

  describe('findAll / findOne', () => {
    it('findOne 报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.findOne('missing')).rejects.toThrow(NotFoundException);
    });

    it('findAll 按状态过滤', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const prisma: any = { faiReport: { findMany } };
      const { svc } = makeService(prisma);
      await svc.findAll('DRAFT', 'p1', 'wo1');
      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { status: 'DRAFT', productId: 'p1', workOrderId: 'wo1' },
      }));
    });
  });

  describe('checkRequirement', () => {
    it('产品版本不存在时抛 NotFoundException', async () => {
      const prisma: any = { productRevision: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.checkRequirement('rev1')).rejects.toThrow(NotFoundException);
    });

    it('存在已批准 FAI 时返回 approved=true', async () => {
      const prisma: any = {
        productRevision: {
          findUnique: jest.fn().mockResolvedValue({ product: { code: 'P1', revisionNo: 'A', faiRequired: true } }),
        },
        faiReport: {
          findFirst: jest.fn().mockResolvedValue({ faiNo: 'FAI-001', approvedAt: new Date() }),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.checkRequirement('rev1');
      expect(result.approved).toBe(true);
      expect(result.faiRequired).toBe(true);
    });

    it('无已批准 FAI 时返回 approved=false', async () => {
      const prisma: any = {
        productRevision: {
          findUnique: jest.fn().mockResolvedValue({ product: { code: 'P1', revisionNo: 'A', faiRequired: false } }),
        },
        faiReport: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      const result = await svc.checkRequirement('rev1');
      expect(result.approved).toBe(false);
    });
  });

  describe('update', () => {
    it('报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('missing', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非草稿状态抛 BadRequestException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'APPROVED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.update('fai1', {}, 'u1')).rejects.toThrow('仅草稿或驳回');
    });

    it('无效 FAI 类型抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT),
          update: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.update('fai1', { faiType: 'BAD' }, 'u1')).rejects.toThrow('FAI 类型');
    });

    it('更新成功', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT),
          update: jest.fn().mockResolvedValue({ id: 'fai1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.update('fai1', { reason: '变更' }, 'u1');
      expect(prisma.faiReport.update).toHaveBeenCalled();
    });
  });

  describe('updateCharacteristic', () => {
    it('特性不存在时抛 NotFoundException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: { findUnique: jest.fn().mockResolvedValue(null) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateCharacteristic('fai1', 'c1', {}, 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无效判定值抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({ id: 'c1', faiReportId: 'fai1', category: 'GENERAL', result: 'PENDING' }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateCharacteristic('fai1', 'c1', { result: 'BAD' }, 'u1')).rejects.toThrow('特性判定');
    });

    it('关键特性未录入实测值抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'c1', faiReportId: 'fai1', category: 'CRITICAL', characteristicNo: 'KC-01',
            result: 'PENDING', measuredValues: null,
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateCharacteristic('fai1', 'c1', { result: 'PASSED' }, 'u1')).rejects.toThrow('必须录入实测值');
    });

    it('更新特性成功', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'c1', faiReportId: 'fai1', category: 'GENERAL', characteristicNo: 'KC-01',
            result: 'PENDING', measuredValues: null,
          }),
          update: jest.fn().mockResolvedValue({ id: 'c1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.updateCharacteristic('fai1', 'c1', { result: 'PASSED', measuredValues: '10.0' }, 'u1');
      expect(prisma.faiCharacteristic.update).toHaveBeenCalled();
    });
  });

  describe('addCharacteristic / deleteCharacteristic', () => {
    it('特性编号或名称为空抛 BadRequestException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) } };
      const { svc } = makeService(prisma);
      await expect(svc.addCharacteristic('fai1', { characteristicNo: '', name: '孔径' }, 'u1')).rejects.toThrow('不能为空');
    });

    it('特性已存在抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: { findFirst: jest.fn().mockResolvedValue({ id: 'c1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.addCharacteristic('fai1', { characteristicNo: 'KC-01', name: '孔径' }, 'u1')).rejects.toThrow('已存在');
    });

    it('新增特性成功', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: {
          findFirst: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'c1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.addCharacteristic('fai1', { characteristicNo: 'KC-01', name: '孔径' }, 'u1');
      expect(prisma.faiCharacteristic.create).toHaveBeenCalled();
    });

    it('删除特性成功', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiCharacteristic: {
          findUnique: jest.fn().mockResolvedValue({ id: 'c1', faiReportId: 'fai1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteCharacteristic('fai1', 'c1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('addProcess / updateProcess / deleteProcess', () => {
    it('过程名称为空抛 BadRequestException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) } };
      const { svc } = makeService(prisma);
      await expect(svc.addProcess('fai1', { name: '' }, 'u1')).rejects.toThrow('过程名称不能为空');
    });

    it('新增过程成功', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiProcess: { create: jest.fn().mockResolvedValue({ id: 'pr1' }) },
      };
      const { svc } = makeService(prisma);
      await svc.addProcess('fai1', { name: '热处理' }, 'u1');
      expect(prisma.faiProcess.create).toHaveBeenCalled();
    });

    it('更新过程失败状态抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiProcess: { findUnique: jest.fn().mockResolvedValue({ id: 'pr1', faiReportId: 'fai1' }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.updateProcess('fai1', 'pr1', { result: 'BAD' }, 'u1')).rejects.toThrow('过程判定');
    });

    it('删除过程成功', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue(DRAFT_REPORT) },
        faiProcess: {
          findUnique: jest.fn().mockResolvedValue({ id: 'pr1', faiReportId: 'fai1' }),
          delete: jest.fn().mockResolvedValue({}),
        },
      };
      const { svc } = makeService(prisma);
      const result = await svc.deleteProcess('fai1', 'pr1', 'u1');
      expect(result.success).toBe(true);
    });
  });

  describe('submit', () => {
    it('报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.submit('missing', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('无特性记录抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'DRAFT', characteristics: [], processes: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('fai1', 'u1')).rejects.toThrow('至少需要一条特性记录');
    });

    it('存在未判定特性抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'fai1', status: 'DRAFT',
            characteristics: [{ characteristicNo: 'KC-01', result: 'PENDING', category: 'GENERAL' }],
            processes: [],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('fai1', 'u1')).rejects.toThrow('尚未判定');
    });

    it('关键特性缺实测值抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'fai1', status: 'DRAFT',
            characteristics: [
              { characteristicNo: 'KC-01', result: 'PASSED', category: 'CRITICAL', measuredValues: null },
            ],
            processes: [],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('fai1', 'u1')).rejects.toThrow('缺少实测值');
    });

    it('存在未确认过程抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'fai1', status: 'DRAFT',
            characteristics: [
              { characteristicNo: 'KC-01', result: 'PASSED', category: 'GENERAL', measuredValues: '10' },
            ],
            processes: [{ name: '热处理', result: 'PENDING' }],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.submit('fai1', 'u1')).rejects.toThrow('尚未确认符合性');
    });

    it('提交成功', async () => {
      const report = {
        id: 'fai1', status: 'DRAFT',
        characteristics: [{ characteristicNo: 'KC-01', result: 'PASSED', category: 'GENERAL', measuredValues: '10' }],
        processes: [{ name: '热处理', result: 'PASSED' }],
      };
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue(report),
          update: jest.fn().mockResolvedValue({ id: 'fai1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.submit('fai1', 'u1');
      expect(prisma.faiReport.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'SUBMITTED' }),
      }));
    });
  });

  describe('approve', () => {
    it('报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.approve('missing', 'u1', 'pwd')).rejects.toThrow(NotFoundException);
    });

    it('非已提交状态抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: { findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'DRAFT', characteristics: [], processes: [] }) },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approve('fai1', 'u1', 'pwd')).rejects.toThrow('仅已提交');
    });

    it('存在不合格特性抛 BadRequestException', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'fai1', status: 'SUBMITTED',
            characteristics: [{ characteristicNo: 'KC-01', result: 'FAILED' }],
            processes: [],
          }),
        },
      };
      const { svc } = makeService(prisma);
      await expect(svc.approve('fai1', 'u1', 'pwd')).rejects.toThrow('不合格特性');
    });

    it('批准成功', async () => {
      const report = {
        id: 'fai1', status: 'SUBMITTED',
        characteristics: [{ characteristicNo: 'KC-01', result: 'PASSED' }],
        processes: [{ name: '热处理', result: 'PASSED' }],
      };
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue(report),
          update: jest.fn().mockResolvedValue({ id: 'fai1' }),
        },
      };
      const { svc, auditService } = makeService(prisma);
      await svc.approve('fai1', 'u1', 'pwd');
      expect(prisma.faiReport.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'APPROVED' }),
      }));
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    it('报告不存在时抛 NotFoundException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue(null) } };
      const { svc } = makeService(prisma);
      await expect(svc.reject('missing', 'r', 'u1')).rejects.toThrow(NotFoundException);
    });

    it('非已提交状态抛 BadRequestException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'DRAFT' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.reject('fai1', 'r', 'u1')).rejects.toThrow('仅已提交');
    });

    it('未填原因抛 BadRequestException', async () => {
      const prisma: any = { faiReport: { findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'SUBMITTED' }) } };
      const { svc } = makeService(prisma);
      await expect(svc.reject('fai1', ' ', 'u1')).rejects.toThrow('必须填写原因');
    });

    it('驳回成功', async () => {
      const prisma: any = {
        faiReport: {
          findUnique: jest.fn().mockResolvedValue({ id: 'fai1', status: 'SUBMITTED' }),
          update: jest.fn().mockResolvedValue({ id: 'fai1' }),
        },
      };
      const { svc } = makeService(prisma);
      await svc.reject('fai1', '资料不完整', 'u1');
      expect(prisma.faiReport.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED' }),
      }));
    });
  });
});
