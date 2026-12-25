import { Injectable, Logger } from '@nestjs/common';

export interface RequestMetric {
  timestamp: number;
  method: string;
  path: string;
  status: number;
  duration: number;
}

/**
 * 内存 metrics 收集器（环形缓冲）
 * 存最近 N 个请求，用于可观测性面板
 * 不写数据库，避免引入新依赖
 */
@Injectable()
export class MetricsService {
  private readonly logger = new Logger('MetricsService');
  private readonly buffer: RequestMetric[] = [];
  private readonly MAX_SIZE = 1000; // 最多存 1000 条

  record(metric: RequestMetric): void {
    this.buffer.push(metric);
    if (this.buffer.length > this.MAX_SIZE) {
      this.buffer.shift();
    }
  }

  /** 最近 N 秒的指标汇总 */
  getSummary(seconds = 60) {
    const cutoff = Date.now() - seconds * 1000;
    const recent = this.buffer.filter((m) => m.timestamp >= cutoff);

    const total = recent.length;
    const slow = recent.filter((m) => m.duration > 1000).length;
    const errors = recent.filter((m) => m.status >= 500).length;
    const clientErrors = recent.filter((m) => m.status >= 400 && m.status < 500).length;

    const durations = recent.map((m) => m.duration).sort((a, b) => a - b);
    const p50 = durations.length ? durations[Math.floor(durations.length * 0.5)] : 0;
    const p95 = durations.length ? durations[Math.floor(durations.length * 0.95)] : 0;
    const p99 = durations.length ? durations[Math.floor(durations.length * 0.99)] : 0;

    // 按路径聚合 Top 10
    const byPath: Record<string, { count: number; totalDuration: number; errors: number }> = {};
    for (const m of recent) {
      const key = `${m.method} ${m.path}`;
      if (!byPath[key]) {
        byPath[key] = { count: 0, totalDuration: 0, errors: 0 };
      }
      byPath[key].count++;
      byPath[key].totalDuration += m.duration;
      if (m.status >= 400) byPath[key].errors++;
    }
    const topPaths = Object.entries(byPath)
      .map(([path, v]) => ({
        path,
        count: v.count,
        avgDuration: Math.round(v.totalDuration / v.count),
        errors: v.errors,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // 慢请求 Top 10
    const slowTop = recent
      .filter((m) => m.duration > 1000)
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10)
      .map((m) => ({
        time: new Date(m.timestamp).toISOString(),
        method: m.method,
        path: m.path,
        status: m.status,
        duration: m.duration,
      }));

    return {
      windowSeconds: seconds,
      totalRequests: total,
      qps: +(total / seconds).toFixed(2),
      slowRequests: slow,
      errorRate: total ? +((errors / total) * 100).toFixed(2) : 0,
      avgDuration: durations.length
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0,
      p50,
      p95,
      p99,
      topPaths,
      slowTop,
    };
  }
}
