/**
 * JWT 配置集中管理，避免在多个模块中散落默认弱密钥。
 * 未配置或过短时在启动阶段快速失败，防止使用可预测密钥上线。
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      'JWT_SECRET 未配置或长度不足（至少 16 个字符）。请在环境变量或 backend/.env 中设置强随机密钥。',
    );
  }
  return secret;
}

export function getJwtExpiresIn(): string {
  // 访问令牌短期有效（配合刷新令牌），默认 15 分钟
  return process.env.JWT_EXPIRES_IN || '15m';
}

/** 刷新令牌有效期（天），默认 7 天 */
export function getRefreshTokenExpiresDays(): number {
  const raw = parseInt(process.env.REFRESH_TOKEN_EXPIRES_DAYS || '7', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 7;
}
