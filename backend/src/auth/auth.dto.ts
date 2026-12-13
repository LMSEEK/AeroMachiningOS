import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ description: '用户名', maxLength: 255 })
  @IsString({ message: '用户名必须是字符串' })
  @IsNotEmpty({ message: '缺少用户名' })
  @MaxLength(255, { message: '用户名长度不能超过 255 个字符' })
  username: string;

  @ApiProperty({ description: '密码', maxLength: 1024 })
  @IsString({ message: '密码必须是字符串' })
  @IsNotEmpty({ message: '缺少密码' })
  @MaxLength(1024, { message: '密码长度不能超过 1024 个字符' })
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty({ description: '登录时签发的刷新令牌', maxLength: 4096 })
  @IsString({ message: '刷新令牌必须是字符串' })
  @IsNotEmpty({ message: '缺少刷新令牌' })
  @MaxLength(4096, { message: '刷新令牌长度不能超过 4096 个字符' })
  refresh_token: string;
}
