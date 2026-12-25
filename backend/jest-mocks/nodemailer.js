// Jest mock for nodemailer — 单元测试不发送真实邮件；真实 SMTP 由独立运行时验证。
module.exports = {
  createTransport: () => ({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'mock-message-id' }),
  }),
};
