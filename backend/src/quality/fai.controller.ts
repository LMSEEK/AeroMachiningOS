import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  FaiService,
  CreateFaiDto,
  UpdateFaiDto,
  FaiCharacteristicDto,
  UpdateFaiCharacteristicDto,
  FaiProcessDto,
} from './fai.service';

@Controller('quality/fai')
@UseGuards(JwtAuthGuard)
export class FaiController {
  constructor(private readonly faiService: FaiService) {}

  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('productId') productId?: string,
    @Query('workOrderId') workOrderId?: string,
  ) {
    return this.faiService.findAll(status, productId, workOrderId);
  }

  /** 查询产品版本 FAI 要求与批准状态（静态路由需在 :id 前） */
  @Get('check')
  async checkRequirement(@Query('productRevisionId') productRevisionId: string) {
    return this.faiService.checkRequirement(productRevisionId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.faiService.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateFaiDto, @Req() req: any) {
    return this.faiService.create(dto, req.user.userId);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateFaiDto, @Req() req: any) {
    return this.faiService.update(id, dto, req.user.userId);
  }

  @Post(':id/characteristics')
  async addCharacteristic(
    @Param('id') id: string,
    @Body() dto: FaiCharacteristicDto,
    @Req() req: any,
  ) {
    return this.faiService.addCharacteristic(id, dto, req.user.userId);
  }

  @Patch(':id/characteristics/:characteristicId')
  async updateCharacteristic(
    @Param('id') id: string,
    @Param('characteristicId') characteristicId: string,
    @Body() dto: UpdateFaiCharacteristicDto,
    @Req() req: any,
  ) {
    return this.faiService.updateCharacteristic(id, characteristicId, dto, req.user.userId);
  }

  @Delete(':id/characteristics/:characteristicId')
  async deleteCharacteristic(
    @Param('id') id: string,
    @Param('characteristicId') characteristicId: string,
    @Req() req: any,
  ) {
    return this.faiService.deleteCharacteristic(id, characteristicId, req.user.userId);
  }

  @Post(':id/processes')
  async addProcess(@Param('id') id: string, @Body() dto: FaiProcessDto, @Req() req: any) {
    return this.faiService.addProcess(id, dto, req.user.userId);
  }

  @Patch(':id/processes/:processId')
  async updateProcess(
    @Param('id') id: string,
    @Param('processId') processId: string,
    @Body() dto: Partial<FaiProcessDto>,
    @Req() req: any,
  ) {
    return this.faiService.updateProcess(id, processId, dto, req.user.userId);
  }

  @Delete(':id/processes/:processId')
  async deleteProcess(
    @Param('id') id: string,
    @Param('processId') processId: string,
    @Req() req: any,
  ) {
    return this.faiService.deleteProcess(id, processId, req.user.userId);
  }

  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() req: any) {
    return this.faiService.submit(id, req.user.userId);
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @Body() body: { password?: string }, @Req() req: any) {
    return this.faiService.approve(id, req.user.userId, body.password);
  }

  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    return this.faiService.reject(id, body.reason || '', req.user.userId);
  }
}
