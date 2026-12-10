import { BadRequestException } from '@nestjs/common';
import { assertPasswordComplexity, checkPasswordComplexity } from './password.util';

describe('checkPasswordComplexity', () => {
  it('接受满足复杂度要求的密码', () => {
    expect(checkPasswordComplexity('Abcdefg1').valid).toBe(true);
  });

  it('拒绝长度不足的密码', () => {
    const result = checkPasswordComplexity('Ab1');
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('长度');
  });

  it('拒绝缺少大写字母的密码', () => {
    const result = checkPasswordComplexity('abcdefg1');
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('大写');
  });

  it('拒绝缺少数字的密码', () => {
    const result = checkPasswordComplexity('Abcdefgh');
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('数字');
  });

  it('拒绝空密码', () => {
    expect(checkPasswordComplexity('').valid).toBe(false);
  });
});

describe('assertPasswordComplexity', () => {
  it('弱密码抛 BadRequestException', () => {
    expect(() => assertPasswordComplexity('abc')).toThrow(BadRequestException);
  });

  it('合规密码不抛异常', () => {
    expect(() => assertPasswordComplexity('Abcdefg1')).not.toThrow();
  });
});
