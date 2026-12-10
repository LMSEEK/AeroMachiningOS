import { BadRequestException } from '@nestjs/common';

export interface PasswordPolicyResult {
  valid: boolean;
  errors: string[];
}

/**
 * 密码复杂度校验：至少 8 位，且包含大写字母、小写字母、数字。
 * 仅在系统边界（创建用户 / 修改密码 / 初始化管理员）调用。
 */
export function checkPasswordComplexity(password: string): PasswordPolicyResult {
  const errors: string[] = [];
  if (!password || password.length < 8) {
    errors.push('长度至少 8 位');
  }
  if (!/[A-Z]/.test(password || '')) {
    errors.push('需包含大写字母');
  }
  if (!/[a-z]/.test(password || '')) {
    errors.push('需包含小写字母');
  }
  if (!/[0-9]/.test(password || '')) {
    errors.push('需包含数字');
  }
  return { valid: errors.length === 0, errors };
}

export function assertPasswordComplexity(password: string): void {
  const result = checkPasswordComplexity(password);
  if (!result.valid) {
    throw new BadRequestException(`密码复杂度不足：${result.errors.join('、')}`);
  }
}
