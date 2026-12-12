import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService, CreateUserDto, UpdateUserDto } from './users.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('用户管理')
@ApiBearerAuth('Authorization')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiOperation({ summary: '创建用户' })
  @Post()
  async create(@Body() dto: CreateUserDto, @Req() req: any) {
    return this.usersService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '用户列表' })
  @Get()
  async findAll() {
    return this.usersService.findAll();
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @ApiOperation({ summary: '角色列表' })
  @Get('roles')
  async listRoles() {
    return this.usersService.listRoles();
  }

  @ApiOperation({ summary: '按 ID 查询用户' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @ApiOperation({ summary: '更新用户信息' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto, @Req() req: any) {
    return this.usersService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '修改用户密码' })
  @Patch(':id/password')
  async updatePassword(@Param('id') id: string, @Body() body: { newPassword: string }, @Req() req: any) {
    return this.usersService.updatePassword(id, body.newPassword, req.user.userId);
  }

  @ApiOperation({ summary: '删除用户' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.usersService.delete(id, req.user.userId);
  }
}