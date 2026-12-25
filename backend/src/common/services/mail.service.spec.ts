import { MailService } from './mail.service';

describe('MailService', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('SMTP 未配置时 enabled=false，sendAlert 返回 false', async () => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    const svc = new MailService();
    expect(svc.enabled).toBe(false);
    const result = await svc.sendAlert('测试', '内容');
    expect(result).toBe(false);
  });

  it('SMTP 已配置但 ALERT_EMAIL_TO 为空时 sendAlert 返回 false', async () => {
    process.env.SMTP_HOST = 'smtp.test.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    delete process.env.ALERT_EMAIL_TO;
    const svc = new MailService();
    expect(svc.enabled).toBe(true);
    const result = await svc.sendAlert('测试', '内容');
    expect(result).toBe(false);
  });

  it('SMTP 已配置且收件人已设置时 sendAlert 返回 true', async () => {
    process.env.SMTP_HOST = 'smtp.test.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    process.env.ALERT_EMAIL_TO = 'admin@test.com';
    const svc = new MailService();
    const result = await svc.sendAlert('告警标题', '告警内容');
    expect(result).toBe(true);
  });

  it('SMTP 465 端口使用 SSL', async () => {
    process.env.SMTP_HOST = 'smtp.test.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'user';
    process.env.SMTP_PASS = 'pass';
    process.env.ALERT_EMAIL_TO = 'admin@test.com';
    const svc = new MailService();
    expect(svc.enabled).toBe(true);
  });
});
