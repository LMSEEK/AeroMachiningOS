import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { LoginDto, RefreshTokenDto } from './auth.dto';

describe('AuthController 输入校验', () => {
  let pipe: ValidationPipe;

  beforeEach(() => {
    pipe = new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    });
  });

  async function transform(metatype: any, value: unknown) {
    return pipe.transform(value, { type: 'body', metatype });
  }

  it.each([
    ['缺少用户名', { password: 'password' }],
    ['用户名不是字符串', { username: 123, password: 'password' }],
    ['用户名为空', { username: '', password: 'password' }],
    ['缺少密码', { username: 'admin' }],
    ['密码不是字符串', { username: 'admin', password: null }],
    ['密码为空', { username: 'admin', password: '' }],
  ])('登录请求%s时返回 400', async (_name, body) => {
    await expect(transform(LoginDto, body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('合法登录请求通过校验，并丢弃额外字段', async () => {
    const result = await transform(LoginDto, {
      username: 'admin',
      password: 'password',
      unexpected: 'discarded',
    });

    expect(result).toEqual({ username: 'admin', password: 'password' });
  });

  it.each([
    ['缺少令牌', {}],
    ['令牌不是字符串', { refresh_token: 123 }],
    ['令牌为空', { refresh_token: '' }],
  ])('刷新/登出请求%s时返回 400', async (_name, body) => {
    await expect(transform(RefreshTokenDto, body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('登录、刷新和登出将校验后的参数传给认证服务', async () => {
    const authService = {
      login: jest.fn().mockResolvedValue({ access_token: 'access' }),
      refresh: jest.fn().mockResolvedValue({ access_token: 'renewed' }),
      logout: jest.fn().mockResolvedValue({ success: true }),
    };
    const controller = new AuthController(authService as any);
    const req = { ip: '127.0.0.1' };

    await controller.login({ username: 'admin', password: 'password' } as LoginDto, req);
    await controller.refresh({ refresh_token: 'refresh' } as RefreshTokenDto);
    await controller.logout({ refresh_token: 'refresh' } as RefreshTokenDto);

    expect(authService.login).toHaveBeenCalledWith('admin', 'password', '127.0.0.1');
    expect(authService.refresh).toHaveBeenCalledWith('refresh');
    expect(authService.logout).toHaveBeenCalledWith('refresh');
  });
});
