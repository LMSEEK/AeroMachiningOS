import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LoginDto, RefreshTokenDto } from './auth.dto';

@ApiTags('认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @ApiOperation({ summary: '用户名密码登录，返回 access + refresh token' })
  @Post('login')
  async login(@Body() body: LoginDto, @Req() req: any) {
    const ipAddress = req.ip || req.connection?.remoteAddress;
    return this.authService.login(body.username, body.password, ipAddress);
  }

  @ApiOperation({ summary: '用刷新令牌换取新的访问令牌' })
  @Post('refresh')
  async refresh(@Body() body: RefreshTokenDto) {
    return this.authService.refresh(body.refresh_token);
  }

  @ApiOperation({ summary: '登出，撤销刷新令牌（服务端标记 revoked）' })
  @Post('logout')
  async logout(@Body() body: RefreshTokenDto) {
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
