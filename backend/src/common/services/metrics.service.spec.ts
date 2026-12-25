import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('空缓冲时 summary 返回零值', () => {
    const svc = new MetricsService();
    const s = svc.getSummary(60);
    expect(s.totalRequests).toBe(0);
    expect(s.qps).toBe(0);
    expect(s.slowRequests).toBe(0);
    expect(s.errorRate).toBe(0);
    expect(s.avgDuration).toBe(0);
    expect(s.p50).toBe(0);
    expect(s.topPaths).toEqual([]);
    expect(s.slowTop).toEqual([]);
  });

  it('record 正常记录指标', () => {
    const svc = new MetricsService();
    svc.record({ timestamp: Date.now(), method: 'GET', path: '/a', status: 200, duration: 50 });
    const s = svc.getSummary(60);
    expect(s.totalRequests).toBe(1);
    expect(s.avgDuration).toBe(50);
  });

  it('环形缓冲超过 MAX_SIZE 时淘汰最旧', () => {
    const svc = new MetricsService() as any;
    const now = Date.now();
    for (let i = 0; i < 1005; i++) {
      svc.record({ timestamp: now, method: 'GET', path: '/x', status: 200, duration: 10 });
    }
    expect(svc.buffer.length).toBe(1000);
  });

  it('错误率和慢请求统计正确', () => {
    const svc = new MetricsService();
    const now = Date.now();
    svc.record({ timestamp: now, method: 'GET', path: '/a', status: 200, duration: 50 });
    svc.record({ timestamp: now, method: 'GET', path: '/a', status: 500, duration: 1500 });
    svc.record({ timestamp: now, method: 'POST', path: '/b', status: 404, duration: 2000 });
    const s = svc.getSummary(60);
    expect(s.totalRequests).toBe(3);
    expect(s.slowRequests).toBe(2); // 两条 >1000ms
    expect(s.errorRate).toBe(33.33); // 1 个 5xx / 3 总数
    expect(s.topPaths.length).toBe(2);
    expect(s.slowTop.length).toBe(2);
  });

  it('过期的指标被过滤', () => {
    const svc = new MetricsService();
    const old = Date.now() - 120000; // 2 分钟前
    svc.record({ timestamp: old, method: 'GET', path: '/old', status: 200, duration: 10 });
    svc.record({ timestamp: Date.now(), method: 'GET', path: '/new', status: 200, duration: 20 });
    const s = svc.getSummary(60); // 只看最近 60 秒
    expect(s.totalRequests).toBe(1);
    expect(s.topPaths[0].path).toBe('GET /new');
  });
});
