import { Body, Controller, Post, Req } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(@Body() body: { username: string; password: string }, @Req() req: any) {
    const ipAddress = req.ip || req.connection?.remoteAddress;
    return this.authService.login(body.username, body.password, ipAddress);
  }
}