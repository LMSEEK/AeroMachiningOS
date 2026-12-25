import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Observable, tap } from 'rxjs';
import { AlertNotificationService } from '../services/alert-notification.service';
import { MetricsService } from '../services/metrics.service';

/**
 * 请求日志拦截器：
 * - 为每个请求生成 requestId（若上游已透传则复用），写入响应头便于链路追踪
 * - 记录方法、路径、状态码、耗时；慢请求（>1s）以 warn 级别输出
 * - 不记录请求体，避免泄露密码等敏感信息
 * - 同步写入 MetricsService 供可观测性面板查询
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(
    private readonly alert: AlertNotificationService,
    private readonly metrics: MetricsService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const request = http.getRequest<any>();
    const response = http.getResponse<any>();

    const incomingId = request.headers['x-request-id'];
    const requestId =
      (Array.isArray(incomingId) ? incomingId[0] : incomingId) || randomUUID();

    (request as any).requestId = requestId;
    response.setHeader('X-Request-Id', requestId);

    const start = Date.now();
    const { method, originalUrl } = request;

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - start;
          const status = response.statusCode;
          const line = `[${requestId}] ${method} ${originalUrl} ${status} ${duration}ms`;
          // 写入 metrics 收集器
          this.metrics.record({ timestamp: start, method, path: originalUrl, status, duration });
          if (duration > 1000) {
            this.logger.warn(`${line} (slow)`);
            this.alert.notify('SLOW_REQUEST', `${method} ${originalUrl} 耗时 ${duration}ms`, {
              requestId,
              status,
            });
          } else {
            this.logger.log(line);
          }
        },
        error: () => {
          // 错误统一由 AllExceptionsFilter 记录，这里仅补充耗时
          const duration = Date.now() - start;
          this.logger.warn(
            `[${requestId}] ${method} ${originalUrl} failed after ${duration}ms`,
          );
          this.alert.notify('REQUEST_ERROR', `${method} ${originalUrl} 请求失败`, {
            requestId,
            duration,
          });
        },
      }),
    );
  }
}
