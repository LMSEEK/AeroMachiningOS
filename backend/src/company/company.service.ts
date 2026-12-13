import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';

export const COMPANY_PROFILE_ID = 'default';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const TEXT_LIMITS: Record<string, number> = {
  nameCn: 120,
  nameEn: 180,
  addressCn: 240,
  addressEn: 300,
  phone: 60,
  email: 160,
  website: 300,
  verifyBaseUrl: 300,
  stampLabel: 80,
};

export interface CompanyProfileDto {
  nameCn?: string | null;
  nameEn?: string | null;
  addressCn?: string | null;
  addressEn?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  verifyBaseUrl?: string | null;
  stampEnabled?: boolean;
  stampLabel?: string | null;
  /** data:image/png;base64,... 或 data:image/jpeg;base64,...；null 表示清除 */
  logoDataUrl?: string | null;
  stampDataUrl?: string | null;
}

interface ValidatedImage {
  data: Buffer;
  mimeType: string;
}

@Injectable()
export class CompanyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(includeImages = true) {
    const profile = await this.prisma.companyProfile.findUnique({
      where: { id: COMPANY_PROFILE_ID },
    });
    return this.toResponse(profile, includeImages);
  }

  /** 供 PDF 生成使用，包含图片 Buffer；不得直接返回给公开验真接口。 */
  async getBranding() {
    const profile = await this.prisma.companyProfile.findUnique({
      where: { id: COMPANY_PROFILE_ID },
    });
    if (!profile) return null;
    return {
      nameCn: profile.nameCn,
      nameEn: profile.nameEn,
      addressCn: profile.addressCn,
      addressEn: profile.addressEn,
      phone: profile.phone,
      email: profile.email,
      website: profile.website,
      verifyBaseUrl: profile.verifyBaseUrl,
      logo: profile.logoData && profile.logoMimeType
        ? { data: Buffer.from(profile.logoData), mimeType: profile.logoMimeType }
        : null,
      stamp: profile.stampData && profile.stampMimeType
        ? { data: Buffer.from(profile.stampData), mimeType: profile.stampMimeType }
        : null,
      stampEnabled: profile.stampEnabled,
      stampLabel: profile.stampLabel,
    };
  }

  async updateProfile(dto: CompanyProfileDto, userId: string, ipAddress?: string | null) {
    const data: any = { updatedBy: userId };
    const oldProfile = await this.prisma.companyProfile.findUnique({
      where: { id: COMPANY_PROFILE_ID },
    });

    for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
      if (!(field in dto)) continue;
      const value = this.normalizeText((dto as any)[field], maxLength, field);
      if (field === 'email' && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        throw new BadRequestException('公司邮箱格式不正确');
      }
      if (['website', 'verifyBaseUrl'].includes(field) && value) {
        this.validateHttpUrl(value, field === 'verifyBaseUrl');
      }
      data[field] = value;
    }

    if ('stampEnabled' in dto) {
      if (typeof dto.stampEnabled !== 'boolean') {
        throw new BadRequestException('印章启用状态必须为布尔值');
      }
      data.stampEnabled = dto.stampEnabled;
    }

    if ('logoDataUrl' in dto) {
      if (dto.logoDataUrl === null || dto.logoDataUrl === '') {
        data.logoData = null;
        data.logoMimeType = null;
      } else {
        const image = this.parseImageDataUrl(dto.logoDataUrl, 'LOGO');
        data.logoData = image.data;
        data.logoMimeType = image.mimeType;
      }
    }

    if ('stampDataUrl' in dto) {
      if (dto.stampDataUrl === null || dto.stampDataUrl === '') {
        data.stampData = null;
        data.stampMimeType = null;
      } else {
        const image = this.parseImageDataUrl(dto.stampDataUrl, '印章');
        data.stampData = image.data;
        data.stampMimeType = image.mimeType;
      }
    }

    // 没有有效章样时不允许保留启用状态，避免管理界面误以为后续会盖章。
    const nextStampEnabled = data.stampEnabled ?? oldProfile?.stampEnabled ?? false;
    const nextStampData = data.stampData === undefined ? oldProfile?.stampData : data.stampData;
    if (nextStampEnabled && !nextStampData) {
      throw new BadRequestException('启用印章前请先上传印章图片');
    }

    const profile = await this.prisma.companyProfile.upsert({
      where: { id: COMPANY_PROFILE_ID },
      create: { id: COMPANY_PROFILE_ID, ...data },
      update: data,
    });

    await this.auditService.log(
      userId,
      'UPDATE_COMPANY_PROFILE',
      'CompanyProfile',
      COMPANY_PROFILE_ID,
      oldProfile ? this.auditSnapshot(oldProfile) : null,
      this.auditSnapshot(profile),
      ipAddress,
    );
    return this.toResponse(profile);
  }

  private parseImageDataUrl(value: unknown, label: string): ValidatedImage {
    if (typeof value !== 'string' || value.length > 3_000_000) {
      throw new BadRequestException(`${label}图片数据无效或超过 2 MB`);
    }
    const match = value.match(/^data:(image\/png|image\/jpeg);base64,([A-Za-z0-9+/=\r\n]+)$/);
    if (!match) {
      throw new BadRequestException(`${label}仅支持 PNG/JPEG data URL`);
    }
    const data = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
    if (!data.length || data.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException(`${label}图片不能为空且不得超过 2 MB`);
    }
    const isPng = data.length >= 8
      && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
    if (match[1] === 'image/png' && !isPng) {
      throw new BadRequestException(`${label}文件头与 PNG 类型不一致`);
    }
    if (match[1] === 'image/jpeg' && !isJpeg) {
      throw new BadRequestException(`${label}文件头与 JPEG 类型不一致`);
    }
    if (!isPng && !isJpeg) {
      throw new BadRequestException(`${label}文件内容不是有效的 PNG/JPEG`);
    }
    return { data, mimeType: isPng ? 'image/png' : 'image/jpeg' };
  }

  private normalizeText(value: unknown, maxLength: number, field: string): string | null {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value !== 'string') throw new BadRequestException(`${field} 必须为文本`);
    const normalized = value.trim();
    if (normalized.length > maxLength) {
      throw new BadRequestException(`${field} 不得超过 ${maxLength} 个字符`);
    }
    return normalized || null;
  }

  private validateHttpUrl(value: string, requireHttps: boolean): void {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new BadRequestException('网址必须是完整的 HTTP(S) 地址');
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new BadRequestException('网址仅支持 HTTP(S) 协议');
    }
    if (requireHttps && url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
      throw new BadRequestException('生产验真基础 URL 应使用 HTTPS');
    }
    if (url.username || url.password) {
      throw new BadRequestException('网址不得包含用户名或密码');
    }
  }

  private toResponse(profile: any, includeImages = true) {
    if (!profile) {
      return {
        id: COMPANY_PROFILE_ID,
        nameCn: null,
        nameEn: null,
        addressCn: null,
        addressEn: null,
        phone: null,
        email: null,
        website: null,
        verifyBaseUrl: null,
        logoUrl: null,
        stampUrl: null,
        hasLogo: false,
        hasStamp: false,
        stampEnabled: false,
        stampLabel: null,
        updatedAt: null,
      };
    }
    return {
      id: profile.id,
      nameCn: profile.nameCn,
      nameEn: profile.nameEn,
      addressCn: profile.addressCn,
      addressEn: profile.addressEn,
      phone: profile.phone,
      email: profile.email,
      website: profile.website,
      verifyBaseUrl: profile.verifyBaseUrl,
      logoUrl: includeImages ? this.toDataUrl(profile.logoData, profile.logoMimeType) : null,
      stampUrl: includeImages ? this.toDataUrl(profile.stampData, profile.stampMimeType) : null,
      hasLogo: Boolean(profile.logoData),
      hasStamp: Boolean(profile.stampData),
      stampEnabled: profile.stampEnabled,
      stampLabel: profile.stampLabel,
      updatedBy: profile.updatedBy,
      updatedAt: profile.updatedAt,
    };
  }

  private toDataUrl(data: Buffer | Uint8Array | null, mimeType: string | null): string | null {
    if (!data || !mimeType) return null;
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    return `data:${mimeType};base64,${buffer.toString('base64')}`;
  }

  private auditSnapshot(profile: any) {
    return {
      nameCn: profile.nameCn,
      nameEn: profile.nameEn,
      addressCn: profile.addressCn,
      addressEn: profile.addressEn,
      phone: profile.phone,
      email: profile.email,
      website: profile.website,
      verifyBaseUrl: profile.verifyBaseUrl,
      hasLogo: Boolean(profile.logoData),
      hasStamp: Boolean(profile.stampData),
      stampEnabled: profile.stampEnabled,
      stampLabel: profile.stampLabel,
      updatedBy: profile.updatedBy,
    };
  }
}
