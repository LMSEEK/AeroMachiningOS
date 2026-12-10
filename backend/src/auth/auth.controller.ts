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

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: { username: string; password: string }, @Req() req: any) {
    const ipAddress = req.ip || req.connection?.remoteAddress;
    return this.authService.login(body.username, body.password, ipAddress);
  }

  /** 用刷新令牌换取新的访问令牌 */
  @Post('refresh')
  async refresh(@Body() body: { refresh_token: string }) {
    if (!body.refresh_token) {
      throw new BadRequestException('缺少刷新令牌');
    }
    return this.authService.refresh(body.refresh_token);
  }

  /** 登出：撤销刷新令牌 */
  @Post('logout')
  async logout(@Body() body: { refresh_token: string }) {
    if (!body.refresh_token) {
      throw new BadRequestException('缺少刷新令牌');
    }
    return this.authService.logout(body.refresh_token);
  }

  @UseGuards(JwtAuthGuard)
  @Get('verify')
  async verify(@Req() req: any) {
    return this.authService.getProfile(req.user.userId);
  }
}
