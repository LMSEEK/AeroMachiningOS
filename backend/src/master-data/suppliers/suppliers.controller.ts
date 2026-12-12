import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { SuppliersService, CreateSupplierDto, UpdateSupplierDto, CreateSupplierApprovalDto, UpdateSupplierApprovalDto, RequalifyApprovalDto, CreateScarDto, UpdateScarDto } from './suppliers.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('主数据-供应商')
@ApiBearerAuth('Authorization')
@Controller('suppliers')
@UseGuards(JwtAuthGuard)
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @ApiOperation({ summary: '创建供应商' })
  @Post()
  async create(@Body() dto: CreateSupplierDto, @Req() req: any) {
    return this.suppliersService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '查询即将到期的供应商审批' })
  @Get('approvals/expiring')
  async findExpiringApprovals(@Query('days') days?: string) {
    return this.suppliersService.findExpiringApprovals(days ? Number(days) : 30);
  }

  @ApiOperation({ summary: '供应商审批重新鉴定记录' })
  @Get('approvals/:id/requalifications')
  async findRequalifications(@Param('id') id: string) {
    return this.suppliersService.findRequalifications(id);
  }

  @ApiOperation({ summary: '重新鉴定供应商审批' })
  @Post('approvals/:id/requalify')
  async requalifyApproval(
    @Param('id') id: string,
    @Body() dto: RequalifyApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.requalifyApproval(id, dto, req.user.userId);
  }

  /** 供应商绩效清单：外协准时率、IQC 合格率、NCR 与开放 SCAR */
  @ApiOperation({ summary: '供应商绩效清单（准时率/IQC合格率/SCAR）' })
  @Get('performance')
  async findPerformance() {
    return this.suppliersService.findPerformance();
  }

  @ApiOperation({ summary: 'SCAR 问题报告列表' })
  @Get('scars')
  async findScars(
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: string,
  ) {
    return this.suppliersService.findScars(supplierId, status);
  }

  @ApiOperation({ summary: '创建 SCAR 问题报告' })
  @Post('scars')
  async createScar(
    @Body() body: CreateScarDto & { supplierId: string },
    @Req() req: any,
  ) {
    if (!body.supplierId) {
      throw new BadRequestException('必须指定供应商');
    }
    return this.suppliersService.createScar(body.supplierId, body, req.user.userId);
  }

  @ApiOperation({ summary: '更新 SCAR 报告' })
  @Patch('scars/:id')
  async updateScar(@Param('id') id: string, @Body() dto: UpdateScarDto, @Req() req: any) {
    return this.suppliersService.updateScar(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '单个供应商绩效' })
  @Get(':id/performance')
  async findSupplierPerformance(@Param('id') id: string) {
    return this.suppliersService.findSupplierPerformance(id);
  }

  @ApiOperation({ summary: '供应商审批列表' })
  @Get(':id/approvals')
  async findApprovals(@Param('id') id: string) {
    return this.suppliersService.findApprovals(id);
  }

  @ApiOperation({ summary: '创建供应商审批' })
  @Post(':id/approvals')
  async createApproval(
    @Param('id') id: string,
    @Body() dto: CreateSupplierApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.createApproval(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新供应商审批' })
  @Patch('approvals/:id')
  async updateApproval(
    @Param('id') id: string,
    @Body() dto: UpdateSupplierApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.updateApproval(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '撤销供应商审批' })
  @Delete('approvals/:id')
  async revokeApproval(@Param('id') id: string, @Req() req: any) {
    return this.suppliersService.revokeApproval(id, req.user.userId);
  }

  @ApiOperation({ summary: '供应商列表' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.suppliersService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询供应商' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.suppliersService.findOne(id);
  }

  @ApiOperation({ summary: '按编码查询供应商' })
  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.suppliersService.findByCode(code);
  }

  @ApiOperation({ summary: '更新供应商' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateSupplierDto, @Req() req: any) {
    return this.suppliersService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除供应商' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.suppliersService.delete(id, req.user.userId);
  }
}