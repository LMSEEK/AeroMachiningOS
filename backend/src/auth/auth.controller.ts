import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ApiTags, ApiOperation, ApiBody, ApiBearerAuth } from '@nestjs/swagger';

@ApiTags('认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({ summary: '用户名密码登录，返回 access + refresh token' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        username: { type: 'string', example: 'admin', description: '用户名' },
        password: { type: 'string', example: 'Admin@2026', description: '密码（bcrypt）' },
      },
      required: ['username', 'password'],
    },
  })
  @Post('login')
  async login(@Body() body: { username: string; password: string }, @Req() req: any) {
    const ipAddress = req.ip || req.connection?.remoteAddress;
    return this.authService.login(body.username, body.password, ipAddress);
  }

  @ApiOperation({ summary: '用刷新令牌换取新的访问令牌' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { refresh_token: { type: 'string', description: '上一次登录返回的 refresh token' } },
      required: ['refresh_token'],
    },
  })
  @Post('refresh')
  async refresh(@Body() body: { refresh_token: string }) {
    if (!body.refresh_token) {
      throw new BadRequestException('缺少刷新令牌');
    }
    return this.authService.refresh(body.refresh_token);
  }

  @ApiOperation({ summary: '登出，撤销刷新令牌（服务端标记 revoked）' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { refresh_token: { type: 'string' } },
      required: ['refresh_token'],
    },
  })
  @Post('logout')
  async logout(@Body() body: { refresh_token: string }) {
    if (!body.refresh_token) {
      throw new BadRequestException('缺少刷新令牌');
    }
    return this.authService.logout(body.refresh_token);
  }

  @ApiBearerAuth('Authorization')
  @ApiOperation({ summary: '校验当前 token 并返回用户档案' })
  @UseGuards(JwtAuthGuard)
  @Get('verify')
  async verify(@Req() req: any) {
    return this.authService.getProfile(req.user.userId);
  }
}
