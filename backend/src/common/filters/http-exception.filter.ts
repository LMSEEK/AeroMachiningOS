import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';

/**
 * 全局异常过滤器：
 * - 统一错误响应结构，便于前端与运维排查
 * - 生产环境隐藏 5xx 内部错误细节，避免泄露堆栈/实现
 * - 记录请求上下文（方法、路径、requestId），与请求日志关联
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<any>();
    const request = ctx.getRequest<any>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const isProd = process.env.NODE_ENV === 'production';
    const requestId = (request as any).requestId;

    let message: string | string[] = '服务器内部错误';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        message = payload;
      } else if (payload && typeof payload === 'object') {
        const obj = payload as Record<string, any>;
        message = obj.message ?? exception.message;
        details = obj.error ?? undefined;
      } else {
        message = exception.message;
      }
    } else {
      message = isProd ? '服务器内部错误' : (exception as Error)?.message || '服务器内部错误';
    }

    if (status >= 500) {
      this.logger.error(
        `[${requestId || '-'}] ${request.method} ${request.originalUrl} -> ${status}: ${
          (exception as Error)?.message || exception
        }`,
        (exception as Error)?.stack,
      );
    } else {
      this.logger.warn(
        `[${requestId || '-'}] ${request.method} ${request.originalUrl} -> ${status}: ${message}`,
      );
    }

    response.status(status).json({
      statusCode: status,
      message,
      ...(details ? { error: details } : {}),
      path: request.originalUrl,
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
