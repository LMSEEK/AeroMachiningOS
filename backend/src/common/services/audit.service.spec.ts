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
});
