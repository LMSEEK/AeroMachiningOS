import { Injectable, Logger } from '@nestjs/common';

export type AlertKind = 'SLOW_REQUEST' | 'REQUEST_ERROR';

/**
 * 告警通知服务：将系统运行异常（慢请求 / 请求错误）推送到外部 Webhook
 * （兼容飞书/钉钉自定义机器人文本格式）。
 * 未配置 ALERT_WEBHOOK_URL 时优雅降级为静默（fail-open），不阻断业务。
 */
@Injectable()
export class AlertNotificationService {
  private readonly logger = new Logger('AlertNotification');
  private readonly webhookUrl = process.env.ALERT_WEBHOOK_URL || '';
  private readonly minIntervalSec = parseInt(process.env.ALERT_MIN_INTERVAL_SEC || '60', 10);
  private readonly lastSentAt = new Map<string, number>();

  get enabled(): boolean {
    return this.webhookUrl.length > 0;
  }

  /** 推送一条告警（内部吞错，永不 reject）；返回是否实际发送 */
  async notify(
    kind: AlertKind,
    message: string,
    detail?: Record<string, unknown>,
  ): Promise<boolean> {
    if (!this.enabled) {
      return false;
    }

    const now = Date.now();
    const last = this.lastSentAt.get(kind) || 0;
    if (now - last < this.minIntervalSec * 1000) {
      return false;
    }
    this.lastSentAt.set(kind, now);

    const text = [
      `[AeroMachiningOS·告警] ${kind}`,
      message,
      detail ? JSON.stringify(detail) : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await fetch(this.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ msg_type: 'text', content: { text } }),
        signal: AbortSignal.timeout(3000),
      });
      return true;
    } catch (error) {
      this.logger.warn(`告警推送失败：${(error as Error).message}`);
      return false;
    }
  }
}
