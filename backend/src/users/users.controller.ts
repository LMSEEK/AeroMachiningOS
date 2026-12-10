import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { UsersService, CreateUserDto, UpdateUserDto } from './users.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  async create(@Body() dto: CreateUserDto, @Req() req: any) {
    return this.usersService.create(dto, req.user.userId);
  }

  @Get()
  async findAll() {
    return this.usersService.findAll();
  }

  /** 静态路径需在 :id 之前，避免被动态参数捕获 */
  @Get('roles')
  async listRoles() {
    return this.usersService.listRoles();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto, @Req() req: any) {
    return this.usersService.update(id, dto, req.user.userId);
  }

  @Patch(':id/password')
  async updatePassword(@Param('id') id: string, @Body() body: { newPassword: string }, @Req() req: any) {
    return this.usersService.updatePassword(id, body.newPassword, req.user.userId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.usersService.delete(id, req.user.userId);
  }
}