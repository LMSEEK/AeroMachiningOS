import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { SuppliersService, CreateSupplierDto, UpdateSupplierDto, CreateSupplierApprovalDto, UpdateSupplierApprovalDto, RequalifyApprovalDto, CreateScarDto, UpdateScarDto } from './suppliers.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('suppliers')
@UseGuards(JwtAuthGuard)
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Post()
  async create(@Body() dto: CreateSupplierDto, @Req() req: any) {
    return this.suppliersService.create(dto, req.user.userId);
  }

  @Get('approvals/expiring')
  async findExpiringApprovals(@Query('days') days?: string) {
    return this.suppliersService.findExpiringApprovals(days ? Number(days) : 30);
  }

  @Get('approvals/:id/requalifications')
  async findRequalifications(@Param('id') id: string) {
    return this.suppliersService.findRequalifications(id);
  }

  @Post('approvals/:id/requalify')
  async requalifyApproval(
    @Param('id') id: string,
    @Body() dto: RequalifyApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.requalifyApproval(id, dto, req.user.userId);
  }

  /** 供应商绩效清单：外协准时率、IQC 合格率、NCR 与开放 SCAR */
  @Get('performance')
  async findPerformance() {
    return this.suppliersService.findPerformance();
  }

  @Get('scars')
  async findScars(
    @Query('supplierId') supplierId?: string,
    @Query('status') status?: string,
  ) {
    return this.suppliersService.findScars(supplierId, status);
  }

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

  @Patch('scars/:id')
  async updateScar(@Param('id') id: string, @Body() dto: UpdateScarDto, @Req() req: any) {
    return this.suppliersService.updateScar(id, dto, req.user.userId);
  }

  @Get(':id/performance')
  async findSupplierPerformance(@Param('id') id: string) {
    return this.suppliersService.findSupplierPerformance(id);
  }

  @Get(':id/approvals')
  async findApprovals(@Param('id') id: string) {
    return this.suppliersService.findApprovals(id);
  }

  @Post(':id/approvals')
  async createApproval(
    @Param('id') id: string,
    @Body() dto: CreateSupplierApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.createApproval(id, dto, req.user.userId);
  }

  @Patch('approvals/:id')
  async updateApproval(
    @Param('id') id: string,
    @Body() dto: UpdateSupplierApprovalDto,
    @Req() req: any,
  ) {
    return this.suppliersService.updateApproval(id, dto, req.user.userId);
  }

  @Delete('approvals/:id')
  async revokeApproval(@Param('id') id: string, @Req() req: any) {
    return this.suppliersService.revokeApproval(id, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.suppliersService.findAll(status);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.suppliersService.findOne(id);
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.suppliersService.findByCode(code);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateSupplierDto, @Req() req: any) {
    return this.suppliersService.update(id, dto, req.user.userId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.suppliersService.delete(id, req.user.userId);
  }
}