import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

/**
 * 邮件服务：封装 nodemailer，用于系统告警通知
 * 未配置 SMTP 时优雅降级为静默（fail-open），不阻断业务
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('MailService');
  private transporter: Transporter | null = null;
  private readonly from = process.env.SMTP_FROM || 'alerts@aeromachining.local';
  private readonly alertTo = process.env.ALERT_EMAIL_TO || '';

  constructor() {
    const host = process.env.SMTP_HOST;
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465, // 465 用 SSL，其他用 STARTTLS
        auth: { user, pass },
      });
      this.logger.log(`SMTP 已配置: ${host}:${port} / ${user}`);
    } else {
      this.logger.warn('SMTP 未配置，邮件通知已禁用（fail-open）');
    }
  }

  get enabled(): boolean {
    return this.transporter !== null;
  }

  /** 发送告警邮件到 ALERT_EMAIL_TO（内部吞错，永不 reject） */
  async sendAlert(subject: string, text: string): Promise<boolean> {
    if (!this.transporter || !this.alertTo) {
      return false;
    }
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: this.alertTo,
        subject: `[AeroMachiningOS] ${subject}`,
        text,
      });
      this.logger.log(`告警邮件已发送: ${subject} -> ${this.alertTo}`);
      return true;
    } catch (error) {
      this.logger.warn(`邮件发送失败: ${(error as Error).message}`);
      return false;
    }
  }
}
