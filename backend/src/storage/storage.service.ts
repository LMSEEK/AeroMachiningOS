import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Client } from 'minio';
import { randomUUID } from 'crypto';
import { extname } from 'path';

export interface StoredObject {
  key: string;
  bucket: string;
  size: number;
  contentType: string;
  url: string;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: Client | null;
  private readonly bucket: string;
  private readonly enabled: boolean;

  constructor() {
    const endpoint = process.env.MINIO_ENDPOINT;
    const accessKey = process.env.MINIO_ACCESS_KEY;
    const secretKey = process.env.MINIO_SECRET_KEY;

    this.bucket = process.env.MINIO_BUCKET || 'aeromachining';
    this.enabled = Boolean(endpoint && accessKey && secretKey);
    this.client = null;

    if (!this.enabled) {
      this.logger.warn(
        'MinIO 未配置（MINIO_ENDPOINT/ACCESS_KEY/SECRET_KEY），文件上传功能不可用。',
      );
      return;
    }

    try {
      const { host, port, useSSL } = this.parseEndpoint(endpoint as string);
      this.client = new Client({
        endPoint: host,
        port,
        useSSL,
        accessKey: accessKey as string,
        secretKey: secretKey as string,
      });
    } catch (error) {
      this.enabled = false;
      this.logger.error(
        `MinIO 配置无效，文件上传功能已禁用: ${(error as Error).message}`,
      );
    }
  }

  /**
   * 解析 MINIO_ENDPOINT，兼容以下三种写法：
   *   host             -> 端口取 MINIO_PORT（默认 9000）
   *   host:port        -> 端口取 endpoint 中的端口
   *   http(s)://host:port -> 协议决定 useSSL，端口取 endpoint 中的端口
   */
  private parseEndpoint(
    endpoint: string,
  ): { host: string; port: number; useSSL: boolean } {
    let raw = endpoint.trim();
    let useSSL = process.env.MINIO_USE_SSL === 'true';

    const scheme = raw.match(/^(https?):\/\//i);
    if (scheme) {
      useSSL = scheme[1].toLowerCase() === 'https';
      raw = raw.slice(scheme[0].length);
    }

    raw = raw.replace(/\/+$/, '');

    let host = raw;
    let port =
      parseInt(process.env.MINIO_PORT || '0', 10) || (useSSL ? 443 : 9000);

    const match = raw.match(/^(.*):(\d+)$/);
    if (match) {
      host = match[1].replace(/^\[|\]$/g, '');
      port = parseInt(match[2], 10);
    }

    if (!host) {
      throw new Error(`无法解析 MINIO_ENDPOINT: ${endpoint}`);
    }

    return { host, port, useSSL };
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) return;
    try {
      const exists = await this.client.bucketExists(this.bucket);
      if (!exists) {
        await this.client.makeBucket(this.bucket);
        this.logger.log(`已创建 MinIO 存储桶: ${this.bucket}`);
      }
    } catch (error) {
      this.logger.error(
        `初始化 MinIO 存储桶失败: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /** 上传文件到私有存储桶，返回对象键与临时访问链接 */
  async upload(
    buffer: Buffer,
    originalName: string,
    contentType: string,
    folder = 'documents',
  ): Promise<StoredObject> {
    const client = this.ensureClient();

    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, '') || 'documents';
    const ext = extname(originalName || '').toLowerCase();
    const key = `${safeFolder}/${new Date().getFullYear()}/${randomUUID()}${ext}`;

    await client.putObject(this.bucket, key, buffer, buffer.length, {
      'Content-Type': contentType || 'application/octet-stream',
      'X-Amz-Meta-Original-Name': encodeURIComponent(originalName || ''),
    });

    return {
      key,
      bucket: this.bucket,
      size: buffer.length,
      contentType: contentType || 'application/octet-stream',
      url: await this.getPresignedUrl(key),
    };
  }

  /** 生成对象的临时下载链接（私有桶不暴露永久公开地址） */
  async getPresignedUrl(key: string, expirySeconds = 3600): Promise<string> {
    const client = this.ensureClient();
    return client.presignedGetObject(this.bucket, key, expirySeconds);
  }

  private ensureClient(): Client {
    if (!this.client) {
      throw new ServiceUnavailableException(
        '对象存储未配置，暂无法上传或下载文件',
      );
    }
    return this.client;
  }
}
