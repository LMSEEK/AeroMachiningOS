import { LoginRateLimitService } from './login-rate-limit.service';

// 内存模拟 Redis 存储
const store = new Map<string, { value: string; ttl: number }>();

const mockRedis = {
  get: jest.fn(async (key: string) => store.get(key)?.value ?? null),
  incr: jest.fn(async (key: string) => {
    const cur = parseInt(store.get(key)?.value ?? '0', 10) + 1;
    store.set(key, { value: String(cur), ttl: store.get(key)?.ttl ?? 0 });
    return cur;
  }),
  expire: jest.fn(async (key: string, sec: number) => {
    const e = store.get(key);
    if (e) e.ttl = sec;
    return 1;
  }),
  ttl: jest.fn(async (key: string) => store.get(key)?.ttl ?? -2),
  del: jest.fn(async (...keys: string[]) => {
    keys.forEach((k) => store.delete(k));
    return keys.length;
  }),
  quit: jest.fn(async () => 'OK'),
  on: jest.fn(),
};

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => mockRedis),
}));

describe('LoginRateLimitService', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    store.clear();
    jest.clearAllMocks();
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('Redis 未配置时 fail-open：所有操作安全返回，不阻断登录', async () => {
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;
    const svc = new LoginRateLimitService();

    await expect(svc.checkBlocked('1.1.1.1', 'admin')).resolves.toEqual({
      blocked: false,
    });
    await expect(svc.recordFailure('1.1.1.1', 'admin')).resolves.toBeUndefined();
    await expect(svc.recordSuccess('1.1.1.1', 'admin')).resolves.toBeUndefined();
  });

  it('同一 IP 连续失败达到阈值后被阻断，并返回重试秒数', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const svc = new LoginRateLimitService();

    for (let i = 0; i < 20; i++) {
      await svc.recordFailure('1.1.1.1', undefined);
    }

    const result = await svc.checkBlocked('1.1.1.1', undefined);
    expect(result.blocked).toBe(true);
    expect(result.retryAfterSec).toBeGreaterThan(0);
  });

  it('登录成功清零计数后不再阻断', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const svc = new LoginRateLimitService();

    for (let i = 0; i < 20; i++) {
      await svc.recordFailure('1.1.1.1', 'admin');
    }
    await svc.recordSuccess('1.1.1.1', 'admin');

    const result = await svc.checkBlocked('1.1.1.1', 'admin');
    expect(result.blocked).toBe(false);
  });

  it('用户名维度独立累计并可阻断（防分布式撞库）', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const svc = new LoginRateLimitService();

    for (let i = 0; i < 20; i++) {
      await svc.recordFailure(undefined, 'admin');
    }

    const result = await svc.checkBlocked(undefined, 'admin');
    expect(result.blocked).toBe(true);
  });

  it('配置无效值时 parsePositiveInt 走 fallback', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const oldMax = process.env.LOGIN_MAX_ATTEMPTS;
    const oldWin = process.env.LOGIN_WINDOW_SEC;
    process.env.LOGIN_MAX_ATTEMPTS = 'abc';
    process.env.LOGIN_WINDOW_SEC = '-10';
    try {
      const svc = new LoginRateLimitService();
      await expect(svc.checkBlocked('1.1.1.1', 'admin')).resolves.toBeDefined();
    } finally {
      process.env.LOGIN_MAX_ATTEMPTS = oldMax;
      process.env.LOGIN_WINDOW_SEC = oldWin;
    }
  });

  it('阻断时 ttl > 0 直接返回 ttl 作为 retryAfterSec', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const svc = new LoginRateLimitService();
    jest.spyOn(mockRedis, 'ttl').mockResolvedValue(30);
    for (let i = 0; i < 20; i++) await svc.recordFailure('1.1.1.1', 'admin');
    const r = await svc.checkBlocked('1.1.1.1', 'admin');
    expect(r.blocked).toBe(true);
    expect(r.retryAfterSec).toBe(30);
  });

  it('onModuleDestroy 时 redis quit', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    const svc = new LoginRateLimitService();
    await expect(svc.onModuleDestroy()).resolves.toBeUndefined();
    expect(mockRedis.quit).toHaveBeenCalled();
  });
});
