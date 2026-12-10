import { ForbiddenException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { SignatureService } from './signature.service';

jest.mock('bcryptjs', () => ({
  compare: jest.fn(),
}));

const mockCompare = bcrypt.compare as jest.Mock;

describe('SignatureService', () => {
  const user = { findUnique: jest.fn() };
  const prisma = { user } as any;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('缺少密码或密码为空时拒绝电子签名', async () => {
    const svc = new SignatureService(prisma);
    await expect(svc.verify('u1', undefined)).rejects.toThrow(ForbiddenException);
    await expect(svc.verify('u1', '   ')).rejects.toThrow(ForbiddenException);
    expect(user.findUnique).not.toHaveBeenCalled();
  });

  it('用户不存在时拒绝', async () => {
    user.findUnique.mockResolvedValue(null);
    const svc = new SignatureService(prisma);
    await expect(svc.verify('u1', 'Admin123')).rejects.toThrow(NotFoundException);
  });

  it('用户已禁用时拒绝', async () => {
    user.findUnique.mockResolvedValue({
      id: 'u1',
      username: 'admin',
      status: 'DISABLED',
      passwordHash: 'hash',
    });
    const svc = new SignatureService(prisma);
    await expect(svc.verify('u1', 'Admin123')).rejects.toThrow(NotFoundException);
  });

  it('密码错误时拒绝电子签名', async () => {
    user.findUnique.mockResolvedValue({
      id: 'u1',
      username: 'admin',
      status: 'ACTIVE',
      passwordHash: 'hash',
    });
    mockCompare.mockResolvedValue(false);
    const svc = new SignatureService(prisma);
    await expect(svc.verify('u1', 'wrong')).rejects.toThrow(ForbiddenException);
  });

  it('密码正确时返回签名人用户名快照', async () => {
    user.findUnique.mockResolvedValue({
      id: 'u1',
      username: 'admin',
      status: 'ACTIVE',
      passwordHash: 'hash',
    });
    mockCompare.mockResolvedValue(true);
    const svc = new SignatureService(prisma);
    await expect(svc.verify('u1', 'Admin123')).resolves.toEqual({ username: 'admin' });
  });
});
