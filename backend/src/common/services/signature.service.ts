import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';

/**
 * 电子签名服务：关键审批（FAI 批准 / 产品放行 / MRB 处置 / 让步放行 /
 * 检验审批 / NCR 关闭）执行前，要求操作人输入登录密码进行二次身份确认，
 * 防止会话劫持或无人值守终端被冒用，满足 AS9100 审批可追溯要求。
 */
@Injectable()
export class SignatureService {
  constructor(private readonly prisma: PrismaService) {}

  /** 校验电子签名，成功返回签名人用户名快照 */
  async verify(userId: string, password: string | undefined | null): Promise<{ username: string }> {
    if (!password || !String(password).trim()) {
      throw new ForbiddenException('关键审批需进行电子签名：请输入登录密码确认身份');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundException('用户不存在或已禁用');
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      throw new ForbiddenException('电子签名校验失败：密码错误');
    }

    return { username: user.username };
  }
}
