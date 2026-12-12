import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CustomersService, CreateCustomerDto, UpdateCustomerDto } from './customers.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('主数据-客户')
@ApiBearerAuth('Authorization')
@Controller('customers')
@UseGuards(JwtAuthGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @ApiOperation({ summary: '创建客户' })
  @Post()
  async create(@Body() dto: CreateCustomerDto, @Req() req: any) {
    return this.customersService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '客户列表（按状态筛选）' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.customersService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询客户' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.customersService.findOne(id);
  }

  @ApiOperation({ summary: '按编码查询客户' })
  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.customersService.findByCode(code);
  }

  @ApiOperation({ summary: '更新客户' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateCustomerDto, @Req() req: any) {
    return this.customersService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除客户' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.customersService.delete(id, req.user.userId);
  }
}