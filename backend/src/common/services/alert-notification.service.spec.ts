import { AlertNotificationService } from './alert-notification.service';
import { MailService } from './mail.service';

/** 创建一个禁用的 MailService mock（不影响测试） */
function mockMail(): MailService {
  const m = new MailService();
  return m;
}

describe('AlertNotificationService', () => {
  const KEYS = ['ALERT_WEBHOOK_URL', 'ALERT_MIN_INTERVAL_SEC'];
  const saved: Record<string, string | undefined> = {};
  const originalFetch = global.fetch;

  beforeAll(() => {
    for (const key of KEYS) {
      saved[key] = process.env[key];
    }
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
    global.fetch = originalFetch;
  });

  it('未配置 Webhook 时优雅降级，不发送', async () => {
    delete process.env.ALERT_WEBHOOK_URL;
    const fetchMock = jest.fn();
    global.fetch = fetchMock as any;

    const svc = new AlertNotificationService(mockMail());
    expect(svc.enabled).toBe(false);
    await expect(svc.notify('SLOW_REQUEST', 'test')).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('配置 Webhook 时推送成功', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://example.com/hook';
    process.env.ALERT_MIN_INTERVAL_SEC = '0';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as any;

    const svc = new AlertNotificationService(mockMail());
    await expect(svc.notify('SLOW_REQUEST', 'test')).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('同一类型告警在最小间隔内被节流', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://example.com/hook';
    process.env.ALERT_MIN_INTERVAL_SEC = '60';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as any;

    const svc = new AlertNotificationService(mockMail());
    await svc.notify('SLOW_REQUEST', 'first');
    await svc.notify('SLOW_REQUEST', 'second');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('通知时带 detail 对象会序列化入文本', async () => {
    process.env.ALERT_WEBHOOK_URL = 'https://example.com/hook';
    process.env.ALERT_MIN_INTERVAL_SEC = '0';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as any;

    const svc = new AlertNotificationService(mockMail());
    await expect(svc.notify('SLOW_REQUEST', 'test', { latency: 500 })).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.com/hook',
      expect.objectContaining({ body: expect.stringContaining('500') }),
    );
  });
});
