import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EmployeesService, CreateEmployeeDto, UpdateEmployeeDto } from './employees.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('员工')
@ApiBearerAuth('Authorization')
@Controller('employees')
@UseGuards(JwtAuthGuard)
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  @ApiOperation({ summary: '创建员工' })
  @Post()
  async create(@Body() dto: CreateEmployeeDto, @Req() req: any) {
    return this.employeesService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '员工列表' })
  @Get()
  async findAll(
    @Query('department') department?: string,
    @Query('status') status?: string,
  ) {
    return this.employeesService.findAll(department, status);
  }

  @ApiOperation({ summary: '按 ID 查询员工' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.employeesService.findOne(id);
  }

  @ApiOperation({ summary: '更新员工' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto, @Req() req: any) {
    return this.employeesService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除员工' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.employeesService.delete(id, req.user.userId);
  }
}
