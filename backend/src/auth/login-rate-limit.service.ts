import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/** 登录限流窗口（秒），可被 LOGIN_RATE_LIMIT_WINDOW_SEC 覆盖 */
const DEFAULT_WINDOW_SEC = 60;
/** 单维度（IP 或用户名）窗口内允许的最大失败次数，可被 LOGIN_RATE_LIMIT_MAX_ATTEMPTS 覆盖 */
const DEFAULT_MAX_ATTEMPTS = 20;

/**
 * 登录限流（防撞库 / 枚举用户名）：对「来源 IP」与「用户名」两个维度分别累计失败次数，
 * 任一维度达到阈值即临时拒绝（429）；登录成功后清零对应计数，避免误伤正常用户。
 * Redis 未配置或异常时一律放行（fail-open），避免限流故障阻断正常登录。
 */
@Injectable()
export class LoginRateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(LoginRateLimitService.name);
  private redis: Redis | null = null;
  private readonly windowSec: number;
  private readonly maxAttempts: number;

  constructor() {
    this.windowSec = this.parsePositiveInt(
      process.env.LOGIN_RATE_LIMIT_WINDOW_SEC,
      DEFAULT_WINDOW_SEC,
    );
    this.maxAttempts = this.parsePositiveInt(
      process.env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
      DEFAULT_MAX_ATTEMPTS,
    );

    const url = process.env.REDIS_URL || process.env.REDIS_HOST;
    if (!url) {
      this.logger.warn('Redis 未配置（REDIS_URL/REDIS_HOST），登录限流已禁用');
      return;
    }

    this.redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    this.redis.on('error', (err) => {
      this.logger.error(`Redis 连接错误，登录限流降级放行: ${err.message}`);
    });
  }

  private parsePositiveInt(raw: string | undefined, fallback: number): number {
    const n = parseInt(raw || '', 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  private keys(ip?: string, username?: string): string[] {
    const result: string[] = [];
    if (ip) result.push(`login:fail:ip:${ip}`);
    if (username) result.push(`login:fail:user:${username.toLowerCase()}`);
    return result;
  }

  /** 检查 IP 或用户名是否已超限，返回是否阻断与建议等待秒数 */
  async checkBlocked(
    ip?: string,
    username?: string,
  ): Promise<{ blocked: boolean; retryAfterSec?: number }> {
    if (!this.redis) return { blocked: false };
    try {
      for (const key of this.keys(ip, username)) {
        const count = parseInt((await this.redis.get(key)) || '0', 10);
        if (count >= this.maxAttempts) {
          const ttl = await this.redis.ttl(key);
          return {
            blocked: true,
            retryAfterSec: ttl > 0 ? ttl : this.windowSec,
          };
        }
      }
      return { blocked: false };
    } catch (error) {
      this.logger.warn(`登录限流检查异常，放行: ${(error as Error).message}`);
      return { blocked: false };
    }
  }

  /** 登录失败：对 IP 与用户名累计失败次数 */
  async recordFailure(ip?: string, username?: string): Promise<void> {
    if (!this.redis) return;
    try {
      for (const key of this.keys(ip, username)) {
        const count = await this.redis.incr(key);
        if (count === 1) {
          await this.redis.expire(key, this.windowSec);
        }
      }
    } catch (error) {
      this.logger.warn(`登录失败计数异常，忽略: ${(error as Error).message}`);
    }
  }

  /** 登录成功：清零 IP 与用户名失败计数 */
  async recordSuccess(ip?: string, username?: string): Promise<void> {
    if (!this.redis) return;
    try {
      const ks = this.keys(ip, username);
      if (ks.length) {
        await this.redis.del(...ks);
      }
    } catch (error) {
      this.logger.warn(`登录成功清零异常，忽略: ${(error as Error).message}`);
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }
}
