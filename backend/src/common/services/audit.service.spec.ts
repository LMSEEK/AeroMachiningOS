import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('记录 before/after diff 快照与电子签名', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { auditLog: { create } } as any;
    const svc = new AuditService(prisma);
    const signedAt = new Date('2026-12-10T10:00:00.000Z');

    await svc.log(
      'u1',
      'APPROVE_FAI',
      'FaiReport',
      'f1',
      { status: 'SUBMITTED' },
      { status: 'APPROVED' },
      null,
      { signedBy: 'admin', signedAt },
    );

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'u1',
        action: 'APPROVE_FAI',
        targetType: 'FaiReport',
        targetId: 'f1',
        oldValue: JSON.stringify({ status: 'SUBMITTED' }),
        newValue: JSON.stringify({ status: 'APPROVED' }),
        ipAddress: undefined,
        signedBy: 'admin',
        signedAt,
      },
    });
  });

  it('无签名时不写入 signedBy/signedAt', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { auditLog: { create } } as any;
    const svc = new AuditService(prisma);

    await svc.log('u1', 'ACTION', 'Type', 't1', null, { a: 1 });

    const arg = create.mock.calls[0][0].data;
    expect(arg.signedBy).toBeUndefined();
    expect(arg.signedAt).toBeUndefined();
    expect(arg.oldValue).toBeUndefined();
  });

  it('userId 为 null 时写入 undefined', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { auditLog: { create } } as any;
    const svc = new AuditService(prisma);
    await svc.log(null, 'ACT', 'T', 't1');
    expect(create.mock.calls[0][0].data.userId).toBeUndefined();
  });

  it('ipAddress 有值时写入', async () => {
    const create = jest.fn().mockResolvedValue({});
    const prisma = { auditLog: { create } } as any;
    const svc = new AuditService(prisma);
    await svc.log('u1', 'ACT', 'T', 't1', null, null, '192.168.1.1');
    expect(create.mock.calls[0][0].data.ipAddress).toBe('192.168.1.1');
  });

  it('getLogs 按默认参数查询', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: '1' }]);
    const count = jest.fn().mockResolvedValue(1);
    const tx = jest.fn().mockResolvedValue([[{ id: '1' }], 1]);
    const prisma = { $transaction: tx, auditLog: { findMany, count } } as any;
    const svc = new AuditService(prisma);

    const result = await svc.getLogs({});
    expect(result.items).toEqual([{ id: '1' }]);
    expect(result.total).toBe(1);
    expect(result.limit).toBe(50);
    expect(result.skip).toBe(0);
    expect(findMany.mock.calls[0][0].take).toBe(50);
    expect(findMany.mock.calls[0][0].skip).toBe(0);
    expect(findMany.mock.calls[0][0].where).toEqual({});
  });

  it('getLogs limit 超过 200 时截断到 200', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const tx = jest.fn().mockResolvedValue([[], 0]);
    const prisma = { $transaction: tx, auditLog: { findMany, count } } as any;
    const svc = new AuditService(prisma);

    const result = await svc.getLogs({ limit: 500 });
    expect(result.limit).toBe(200);
    expect(findMany.mock.calls[0][0].take).toBe(200);
  });

  it('getLogs 各 where 条件正确组合', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const tx = jest.fn().mockResolvedValue([[], 0]);
    const prisma = { $transaction: tx, auditLog: { findMany, count } } as any;
    const svc = new AuditService(prisma);

    await svc.getLogs({ targetType: 'FaiReport', targetId: 'f1', action: 'APPROVE' });
    expect(findMany.mock.calls[0][0].where).toEqual({
      targetType: 'FaiReport', targetId: 'f1', action: 'APPROVE',
    });
  });

  it('getLogs 指定 skip 和自定义 limit', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const tx = jest.fn().mockResolvedValue([[], 0]);
    const prisma = { $transaction: tx, auditLog: { findMany, count } } as any;
    const svc = new AuditService(prisma);

    const result = await svc.getLogs({ skip: 20, limit: 10 });
    expect(result.skip).toBe(20);
    expect(result.limit).toBe(10);
    expect(findMany.mock.calls[0][0].skip).toBe(20);
    expect(findMany.mock.calls[0][0].take).toBe(10);
  });
});
