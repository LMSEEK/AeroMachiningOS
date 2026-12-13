import { BadRequestException } from '@nestjs/common';
import { CompanyService } from './company.service';

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('mock-png-content'),
]);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const dataUrl = (buffer: Buffer, mime = 'image/png') => `data:${mime};base64,${buffer.toString('base64')}`;

describe('CompanyService', () => {
  let prisma: any;
  let audit: any;
  let service: CompanyService;
  let stored: any;

  beforeEach(() => {
    stored = null;
    prisma = {
      companyProfile: {
        findUnique: jest.fn(async () => stored),
        upsert: jest.fn(async ({ create, update }: any) => {
          stored = { ...(stored || {}), ...(create || update), updatedAt: new Date('2026-12-12') };
          return stored;
        }),
      },
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    service = new CompanyService(prisma, audit);
  });

  it('未配置时返回空资料与明确的无图片状态', async () => {
    const profile = await service.getProfile();
    expect(profile).toMatchObject({ id: 'default', nameCn: null, logoUrl: null, stampUrl: null, stampEnabled: false });
    await expect(service.getBranding()).resolves.toBeNull();
  });

  it('读取已保存资料时输出 data URL，PDF 品牌数据包含 Buffer', async () => {
    stored = {
      id: 'default', nameCn: '待测名称', logoData: png, logoMimeType: 'image/png',
      stampData: jpeg, stampMimeType: 'image/jpeg', stampEnabled: true,
    };
    const profile = await service.getProfile();
    expect(profile.logoUrl).toBe(dataUrl(png));
    expect(profile.stampUrl).toBe(dataUrl(jpeg, 'image/jpeg'));
    const branding = await service.getBranding();
    expect(branding.logo.data).toEqual(png);
    expect(branding.stamp.data).toEqual(jpeg);

    const withoutImages = await service.getProfile(false);
    expect(withoutImages).toMatchObject({
      nameCn: '待测名称', hasLogo: true, hasStamp: true, logoUrl: null, stampUrl: null,
    });
  });

  it('首次保存完整文本和 PNG/JPEG 图片并写审计', async () => {
    const result = await service.updateProfile({
      nameCn: '  中文公司名  ', nameEn: 'English Name', addressCn: '中文地址', addressEn: 'English Address',
      phone: '123', email: 'quality@example.com', website: 'https://example.com',
      verifyBaseUrl: 'https://verify.example.com', stampLabel: '受控章样',
      logoDataUrl: dataUrl(png), stampDataUrl: dataUrl(jpeg, 'image/jpeg'), stampEnabled: true,
    }, 'u1', '127.0.0.1');
    expect(result.nameCn).toBe('中文公司名');
    expect(result.hasLogo).toBe(true);
    expect(result.hasStamp).toBe(true);
    expect(prisma.companyProfile.upsert).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith('u1', 'UPDATE_COMPANY_PROFILE', 'CompanyProfile', 'default', null,
      expect.not.objectContaining({ logoData: expect.anything() }), '127.0.0.1');
  });

  it('清除图片时同时清空 MIME，空字符串文本归一为 null', async () => {
    stored = { id: 'default', stampEnabled: false, stampData: png };
    const result = await service.updateProfile({ logoDataUrl: null, stampDataUrl: '', nameEn: '  ' }, 'u1');
    expect(result.logoUrl).toBeNull();
    expect(result.stampUrl).toBeNull();
    expect(prisma.companyProfile.upsert.mock.calls[0][0].update.nameEn).toBeNull();
  });

  it('已有印章且开关不变时允许更新其他资料', async () => {
    stored = { id: 'default', stampEnabled: true, stampData: png, stampMimeType: 'image/png' };
    await expect(service.updateProfile({ phone: '456' }, 'u1')).resolves.toBeTruthy();
  });

  it('启用印章前必须上传章样；清除仍启用的章样会被拒绝', async () => {
    await expect(service.updateProfile({ stampEnabled: true }, 'u1')).rejects.toBeInstanceOf(BadRequestException);
    stored = { id: 'default', stampEnabled: true, stampData: png };
    await expect(service.updateProfile({ stampDataUrl: null }, 'u1')).rejects.toThrow('启用印章前');
  });

  it('拒绝非布尔印章开关', async () => {
    await expect(service.updateProfile({ stampEnabled: 'true' as any }, 'u1')).rejects.toThrow('布尔值');
  });

  it.each([
    ['nameCn', 121], ['nameEn', 181], ['addressCn', 241], ['addressEn', 301],
    ['phone', 61], ['email', 161], ['website', 301], ['verifyBaseUrl', 301], ['stampLabel', 81],
  ])('拒绝超长文本字段 %s', async (field, length) => {
    await expect(service.updateProfile({ [field]: 'x'.repeat(length) }, 'u1')).rejects.toThrow('不得超过');
  });

  it('拒绝非文本字段、非法邮箱和不安全网址', async () => {
    await expect(service.updateProfile({ nameCn: 1 as any }, 'u1')).rejects.toThrow('必须为文本');
    await expect(service.updateProfile({ email: 'bad' }, 'u1')).rejects.toThrow('邮箱');
    await expect(service.updateProfile({ website: 'not-a-url' }, 'u1')).rejects.toThrow('完整');
    await expect(service.updateProfile({ website: 'ftp://example.com' }, 'u1')).rejects.toThrow('HTTP(S)');
    await expect(service.updateProfile({ website: 'https://user:pass@example.com' }, 'u1')).rejects.toThrow('用户名或密码');
    await expect(service.updateProfile({ verifyBaseUrl: 'http://public.example.com' }, 'u1')).rejects.toThrow('HTTPS');
    await expect(service.updateProfile({ verifyBaseUrl: 'http://localhost:5173' }, 'u1')).resolves.toBeTruthy();
  });

  it.each([
    ['text', 'not-an-image'],
    ['gif', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='],
    ['bad-png', dataUrl(Buffer.from('not png'))],
    ['bad-jpeg', dataUrl(png, 'image/jpeg')],
    ['empty', 'data:image/png;base64,'],
  ])('拒绝非法图片：%s', async (_label, value) => {
    await expect(service.updateProfile({ logoDataUrl: value }, 'u1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('拒绝超过 2 MB 的图片和超长 data URL', async () => {
    const huge = Buffer.alloc(2 * 1024 * 1024 + 1, 1);
    huge[0] = 0x89; huge[1] = 0x50; huge[2] = 0x4e; huge[3] = 0x47;
    await expect(service.updateProfile({ logoDataUrl: dataUrl(huge) }, 'u1')).rejects.toThrow('2 MB');
    await expect(service.updateProfile({ stampDataUrl: `data:image/png;base64,${'A'.repeat(3_000_001)}` }, 'u1')).rejects.toThrow('2 MB');
  });
});
