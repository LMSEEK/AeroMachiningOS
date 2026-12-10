import { StorageService } from './storage.service';

const MINIO_KEYS = [
  'MINIO_ENDPOINT',
  'MINIO_PORT',
  'MINIO_USE_SSL',
  'MINIO_ACCESS_KEY',
  'MINIO_SECRET_KEY',
  'MINIO_BUCKET',
];

function setEnv(vars: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

describe('StorageService 配置解析', () => {
  const saved: Record<string, string | undefined> = {};

  beforeAll(() => {
    for (const key of MINIO_KEYS) {
      saved[key] = process.env[key];
    }
  });

  afterEach(() => {
    for (const key of MINIO_KEYS) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  });

  it('兼容 endpoint 带端口写法 localhost:9000（回归：不抛异常且启用）', () => {
    setEnv({
      MINIO_ENDPOINT: 'localhost:9000',
      MINIO_ACCESS_KEY: 'ak',
      MINIO_SECRET_KEY: 'sk',
    });

    const svc = new StorageService() as unknown as {
      enabled: boolean;
      client: { host: string; port: number; protocol: string } | null;
    };

    expect(svc.enabled).toBe(true);
    expect(svc.client).not.toBeNull();
    expect(svc.client!.host).toBe('localhost');
    expect(svc.client!.port).toBe(9000);
    expect(svc.client!.protocol).toBe('http:');
  });

  it('兼容 host 与 MINIO_PORT 分离写法', () => {
    setEnv({
      MINIO_ENDPOINT: 'localhost',
      MINIO_PORT: '9000',
      MINIO_ACCESS_KEY: 'ak',
      MINIO_SECRET_KEY: 'sk',
    });

    const svc = new StorageService() as unknown as {
      enabled: boolean;
      client: { host: string; port: number } | null;
    };

    expect(svc.enabled).toBe(true);
    expect(svc.client!.host).toBe('localhost');
    expect(svc.client!.port).toBe(9000);
  });

  it('兼容 https:// 协议写法并识别 SSL 与默认端口 443', () => {
    setEnv({
      MINIO_ENDPOINT: 'https://minio.example.com',
      MINIO_ACCESS_KEY: 'ak',
      MINIO_SECRET_KEY: 'sk',
    });

    const svc = new StorageService() as unknown as {
      enabled: boolean;
      client: { host: string; port: number; protocol: string } | null;
    };

    expect(svc.enabled).toBe(true);
    expect(svc.client!.host).toBe('minio.example.com');
    expect(svc.client!.port).toBe(443);
    expect(svc.client!.protocol).toBe('https:');
  });

  it('未配置时优雅降级：enabled=false 且 client 为空', () => {
    setEnv({
      MINIO_ENDPOINT: undefined,
      MINIO_ACCESS_KEY: undefined,
      MINIO_SECRET_KEY: undefined,
    });

    const svc = new StorageService() as unknown as {
      enabled: boolean;
      client: unknown;
    };

    expect(svc.enabled).toBe(false);
    expect(svc.client).toBeNull();
  });
});
