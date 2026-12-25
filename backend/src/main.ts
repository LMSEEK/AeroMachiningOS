import './config/env';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from './prisma/prisma.service';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // ===== 许可证 preflight check（客户试用防护）=====
  try {
    const { LicenseService } = await import('./license/license.service');
    const licenseSvc = new LicenseService();
    const result: any = licenseSvc.loadAndVerify();
    if (!result.ok) {
      // 到期/验签失败 → 任何环境都锁死（客户不能篡改日期）
      if (result.error.includes('过期') || result.error.includes('签名验证失败') || result.error.includes('许可证文件不存在')) {
        logger.error(`❌ ${result.error} — 系统拒绝启动`);
        process.exit(1);
      }
      // 机器不匹配 → 只 warn（方案 A：客户随便换机器，到期才锁）
      logger.warn(`⚠️ ${result.error}`);
    } else {
      const days = Math.ceil((new Date(result.license.expiresAt).getTime() - Date.now()) / 86400000);
      logger.log(`📋 许可证: ${result.license.customer} | 剩余 ${days} 天 | 机器 ${licenseSvc.getMachineFingerprint()}`);
    }
  } catch (e) {
    // license 模块不存在（开发环境），跳过
    logger.debug('许可证模块未找到，跳过（开发环境正常）');
  }

  // 图片以 data URL 保存（原图限 2 MB）；放宽 JSON 上限以容纳 base64 开销。
  app.useBodyParser('json', { limit: '6mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '6mb' });

  // Swagger 文档：开发环境和生产环境均可访问，但生产环境可通过 DISABLE_SWAGGER=true 关闭
  const disableSwagger = process.env.DISABLE_SWAGGER === 'true';
  if (!disableSwagger) {
    const config = new DocumentBuilder()
      .setTitle('AeroMachiningOS API')
      .setDescription(
        '航空高精密机加工行业 ERP/MES 一体化系统 API 文档 — AS9100 / NADCAP 合规',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'Authorization',
      )
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    logger.log('Swagger 文档已启用: /api/docs');
  }

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance();

  // 隐藏服务端框架信息，减少指纹暴露
  instance.disable('x-powered-by');
  // 位于反向代理（Nginx / 负载均衡）之后时，正确解析客户端 IP
  instance.set('trust proxy', 1);

  // 基础安全响应头（不引入额外依赖，直接以中间件注入）
  app.use((req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Permissions-Policy',
      'geolocation=(), microphone=(), camera=()',
    );
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains',
      );
    }
    next();
  });

  // CORS 白名单：生产环境必须显式配置，未配置时拒绝跨域访问
  const corsEnv = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (corsEnv.length > 0) {
    app.enableCors({
      origin: corsEnv,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'X-Verification-No', 'X-PDF-SHA256', 'X-Verification-Url'],
      maxAge: 86400,
    });
  } else if (process.env.NODE_ENV === 'production') {
    logger.warn(
      'CORS_ORIGINS 未配置：生产环境将拒绝所有跨域请求。请设置允许的前端域名。',
    );
    app.enableCors({ origin: false });
  } else {
    // 开发环境未配置时允许本机联调
    app.enableCors({
      origin: true,
      credentials: true,
      exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'X-Verification-No', 'X-PDF-SHA256', 'X-Verification-Url'],
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(app.get(RequestLoggingInterceptor));

  // 健康检查（供容器/负载均衡探活，无需鉴权）：同时校验数据库连通性
  instance.get('/health', async (req: any, res: any) => {
    const base = {
      service: 'aeromachiningos-backend',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
    try {
      const prisma = app.get(PrismaService);
      await prisma.$queryRawUnsafe('SELECT 1');
      res.status(200).json({ status: 'ok', database: 'up', ...base });
    } catch (error) {
      res.status(503).json({
        status: 'error',
        database: 'down',
        message: (error as Error).message,
        ...base,
      });
    }
  });

  // 优雅关闭：收到 SIGTERM/SIGINT 时触发 onModuleDestroy 等钩子（Prisma/Redis 断开）
  app.enableShutdownHooks();

  // 兜底：若关闭过程超过 8s 未完成则强制退出（配合 Docker stop 的 10s 超时）
  const forceExit = (signal: string) =>
    setTimeout(() => {
      logger.error(`优雅关闭超时（${signal}），强制退出`);
      process.exit(1);
    }, 8000).unref();
  process.once('SIGTERM', () => forceExit('SIGTERM'));
  process.once('SIGINT', () => forceExit('SIGINT'));

  const port = parseInt(process.env.PORT || '3000', 10);
  const host = process.env.HOST || '0.0.0.0';

  await app.listen(port, host);
  logger.log(`AeroMachiningOS backend listening on http://${host}:${port}`);
}

bootstrap();
