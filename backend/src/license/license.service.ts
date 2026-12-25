import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as os from 'os';

export interface LicensePayload {
  customer: string;
  issueDate: string;       // ISO date YYYY-MM-DD
  expiresAt: string;       // ISO date
  machine: string;         // 机器指纹 hash
  maxUsers?: number;
  features?: string[];
}

export class LicenseViolationError extends Error {
  constructor(msg: string) { super(msg); this.name = 'LicenseViolationError'; }
}

// 嵌入的公钥（由 crypto.generateKeyPairSync 生成，私钥在 license-keys/private.pem 仅开发机保存）
const EMBEDDED_PUBLIC_KEY = `
-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAroTXIvP6o6DvP5Rn+iD6
EqgP5WHNffumQG5QyACJgCpewKqEZl13pwNVyxInOj/1VHnTYK3t1vK/CYBGSL0C
RKVkX/X8RG6xQqv16G5sFqeX+0euempKVRqm0NnvmaeFR/7/c36+yBnLEBbLn92o
8WvZ5KBuDIws5pQz7fmDULHvo7qSoMnR1GKQmX8tG7d+LQC6ATvvkIwKXuRLUz+T
3sAMM9P89PvSZwRRLu0rBbkJjAIz8tB5PP9cQUx8SYnul9LKN3C96kMBrCUsKyNb
SKmDV0fHN2xxUjZdFiR/7on4CKJnc8vdidDazSSpDzmBg8L4MUjy4PS7jhzFIf8b
LwIDAQAB
-----END PUBLIC KEY-----`.trim();

@Injectable()
export class LicenseService {
  private readonly logger = new Logger('License');
  private license: LicensePayload | null = null;
  private readonly licensePath = path.resolve(process.cwd(), 'license.dat');

  /** 从 license.dat 加载 + 验签 + 校验 */
  loadAndVerify(): { ok: true; license: LicensePayload } | { ok: false; error: string } {
    // 1. 找许可证文件
    if (!fs.existsSync(this.licensePath)) {
      const msg = `许可证文件不存在: ${this.licensePath}`;
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.licensePath, 'utf-8');
    } catch (e) {
      const msg = `读取许可证文件失败: ${(e as Error).message}`;
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    // 2. 解析 JSON（格式: { data: <payload>, sig: <base64 RS256> }）
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const msg = '许可证文件格式错误（不是有效 JSON）';
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    if (!parsed.data || !parsed.sig) {
      const msg = '许可证文件缺少 data 或 sig 字段';
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    // 3. RSA-PKCS1v15 SHA256 验签
    const verify = crypto.createVerify('RSA-SHA256');
    verify.update(JSON.stringify(parsed.data));
    verify.end();

    if (!verify.verify(EMBEDDED_PUBLIC_KEY, Buffer.from(parsed.sig, 'base64'))) {
      const msg = '许可证签名验证失败 — 文件可能被篡改';
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    const payload = parsed.data as LicensePayload;

    // 4. 过期检查
    const today = new Date();
    const expires = new Date(payload.expiresAt);
    if (today > expires) {
      const msg = `许可证已于 ${payload.expiresAt} 过期`;
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    // 5. 机器绑定检查（如果 machine 为空或 "*" 表示不绑机器，任何电脑都能跑）
    const currentMachine = this.getMachineFingerprint();
    if (payload.machine && payload.machine !== '*' && payload.machine !== currentMachine) {
      const msg = `许可证与当前机器不匹配（许可证绑定 ${payload.machine}，当前 ${currentMachine}）`;
      this.logger.error(msg);
      return { ok: false, error: msg };
    }

    // 通过
    this.license = payload;
    const daysLeft = Math.ceil((expires.getTime() - today.getTime()) / 86400000);
    this.logger.log(`✅ 许可证验证通过 | 客户: ${payload.customer} | 剩余: ${daysLeft} 天 | 机器: ${currentMachine.slice(0, 8)}...`);
    return { ok: true, license: payload };
  }

  /** 获取当前许可证（可能为 null 表示未加载/验证失败） */
  getLicense(): LicensePayload | null {
    return this.license;
  }

  /** 机器指纹：CPU ID + 网卡 MAC → SHA256 前 16 位 */
  getMachineFingerprint(): string {
    try {
      const cpus = os.cpus();
      const cpuId = (cpus[0]?.model || 'unknown') + ':' + (cpus[0]?.speed || 0);
      const nets = os.networkInterfaces();
      const macs = Object.values(nets)
        .flat()
        .filter((n: any) => n.mac && n.mac !== '00:00:00:00:00:00')
        .map((n: any) => n.mac)
        .sort()
        .join('|');
      const raw = cpuId + '|' + macs + '|' + os.hostname();
      return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
    } catch {
      return crypto.createHash('sha256').update(os.hostname()).digest('hex').slice(0, 16);
    }
  }
}
