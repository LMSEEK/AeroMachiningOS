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

describe('StorageService 上传/下载/初始化', () => {
  function makeClient(overrides: Record<string, any> = {}) {
    return {
      putObject: jest.fn().mockResolvedValue(undefined),
      presignedGetObject: jest.fn().mockResolvedValue('https://signed/obj'),
      bucketExists: jest.fn().mockResolvedValue(true),
      makeBucket: jest.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  }

  function makeEnabledService() {
    setEnv({
      MINIO_ENDPOINT: 'localhost:9000',
      MINIO_ACCESS_KEY: 'ak',
      MINIO_SECRET_KEY: 'sk',
    });
    return new StorageService() as any;
  }

  it('upload 生成对象键并返回临时链接', async () => {
    const svc = makeEnabledService();
    const client = makeClient();
    svc.client = client;

    const result = await svc.upload(Buffer.from('x'), '报告.PDF', 'application/pdf', 'quality');

    expect(client.putObject).toHaveBeenCalledTimes(1);
    expect(client.putObject.mock.calls[0][0]).toBe('aeromachining');
    expect(client.putObject.mock.calls[0][1]).toMatch(/^quality\/\d{4}\//);
    expect(client.presignedGetObject).toHaveBeenCalled();
    expect(result.size).toBe(1);
    expect(result.contentType).toBe('application/pdf');
    expect(result.url).toBe('https://signed/obj');
    expect(result.key.endsWith('.pdf')).toBe(true);
  });

  it('upload 清洗文件夹非法字符', async () => {
    const svc = makeEnabledService();
    const client = makeClient();
    svc.client = client;

    const result = await svc.upload(Buffer.from('x'), 'a.txt', 'text/plain', 'bad folder!');

    expect(result.key.startsWith('badfolder/')).toBe(true);
  });

  it('upload originalName 为空串时扩展名为空、contentType 空时回退默认值', async () => {
    const svc = makeEnabledService();
    const client = makeClient();
    svc.client = client;

    const result = await svc.upload(Buffer.from('x'), '', '', 'test');

    expect(client.putObject).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.any(Buffer),
      expect.any(Number),
      expect.objectContaining({
        'Content-Type': 'application/octet-stream',
        'X-Amz-Meta-Original-Name': '',
      }),
    );
    expect(result.contentType).toBe('application/octet-stream');
    expect(result.key).not.toMatch(/\.[a-z]+$/);
  });

  it('upload 文件夹全为非法字符时回退为 documents', async () => {
    const svc = makeEnabledService();
    const client = makeClient();
    svc.client = client;

    const result = await svc.upload(Buffer.from('x'), 'a.txt', 'text/plain', '@@@');

    expect(result.key.startsWith('documents/')).toBe(true);
  });

  it('getPresignedUrl 调用预签名接口', async () => {
    const svc = makeEnabledService();
    const client = makeClient();
    svc.client = client;

    const url = await svc.getPresignedUrl('k', 600);

    expect(client.presignedGetObject).toHaveBeenCalledWith('aeromachining', 'k', 600);
    expect(url).toBe('https://signed/obj');
  });

  it('未配置时 upload 抛出 ServiceUnavailableException', async () => {
    setEnv({ MINIO_ENDPOINT: undefined, MINIO_ACCESS_KEY: undefined, MINIO_SECRET_KEY: undefined });
    const svc = new StorageService() as any;
    await expect(svc.upload(Buffer.from('x'), 'a.txt', 'text/plain')).rejects.toThrow('对象存储未配置');
  });

  it('未配置时 getPresignedUrl 抛出 ServiceUnavailableException', async () => {
    setEnv({ MINIO_ENDPOINT: undefined, MINIO_ACCESS_KEY: undefined, MINIO_SECRET_KEY: undefined });
    const svc = new StorageService() as any;
    await expect(svc.getPresignedUrl('k')).rejects.toThrow('对象存储未配置');
  });

  it('onModuleInit 客户端为空时直接返回', async () => {
    setEnv({ MINIO_ENDPOINT: undefined, MINIO_ACCESS_KEY: undefined, MINIO_SECRET_KEY: undefined });
    const svc = new StorageService() as any;
    await expect(svc.onModuleInit()).resolves.toBeUndefined();
  });

  it('onModuleInit 存储桶已存在则不创建', async () => {
    const svc = makeEnabledService();
    const client = makeClient({ bucketExists: jest.fn().mockResolvedValue(true) });
    svc.client = client;

    await svc.onModuleInit();

    expect(client.bucketExists).toHaveBeenCalledWith('aeromachining');
    expect(client.makeBucket).not.toHaveBeenCalled();
  });

  it('onModuleInit 存储桶不存在则创建', async () => {
    const svc = makeEnabledService();
    const client = makeClient({ bucketExists: jest.fn().mockResolvedValue(false) });
    svc.client = client;

    await svc.onModuleInit();

    expect(client.makeBucket).toHaveBeenCalledWith('aeromachining');
  });

  it('onModuleInit 初始化失败仅记录日志不抛异常', async () => {
    const svc = makeEnabledService();
    const client = makeClient({ bucketExists: jest.fn().mockRejectedValue(new Error('boom')) });
    svc.client = client;

    await expect(svc.onModuleInit()).resolves.toBeUndefined();
  });

  it('无效 endpoint 解析失败时优雅禁用', () => {
    setEnv({ MINIO_ENDPOINT: 'http://', MINIO_ACCESS_KEY: 'ak', MINIO_SECRET_KEY: 'sk' });
    const svc = new StorageService() as any;
    expect(svc.enabled).toBe(false);
    expect(svc.client).toBeNull();
  });
});
