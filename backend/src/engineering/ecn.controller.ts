import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  EcnService,
  CreateEcnDto,
  UpdateEcnDto,
  EcnItemDto,
  ImplementEcnDto,
} from './ecn.service';

@Controller('engineering/ecn')
@UseGuards(JwtAuthGuard)
export class EcnController {
  constructor(private readonly ecnService: EcnService) {}

  @Get()
  async findAll(@Query('status') status?: string, @Query('productId') productId?: string) {
    return this.ecnService.findAll(status, productId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.ecnService.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateEcnDto, @Req() req: any) {
    return this.ecnService.create(dto, req.user.userId);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateEcnDto, @Req() req: any) {
    return this.ecnService.update(id, dto, req.user.userId);
  }

  @Post(':id/items')
  async addItem(@Param('id') id: string, @Body() dto: EcnItemDto, @Req() req: any) {
    return this.ecnService.addItem(id, dto, req.user.userId);
  }

  @Patch(':id/items/:itemId')
  async updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: Partial<EcnItemDto>,
    @Req() req: any,
  ) {
    return this.ecnService.updateItem(id, itemId, dto, req.user.userId);
  }

  @Delete(':id/items/:itemId')
  async deleteItem(@Param('id') id: string, @Param('itemId') itemId: string, @Req() req: any) {
    return this.ecnService.deleteItem(id, itemId, req.user.userId);
  }

  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() req: any) {
    return this.ecnService.submit(id, req.user.userId);
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @Req() req: any) {
    return this.ecnService.approve(id, req.user.userId);
  }

  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    return this.ecnService.reject(id, body.reason || '', req.user.userId);
  }

  @Post(':id/implement')
  async implement(@Param('id') id: string, @Body() dto: ImplementEcnDto, @Req() req: any) {
    return this.ecnService.implement(id, dto, req.user.userId);
  }

  @Post(':id/close')
  async close(@Param('id') id: string, @Body() body: { remarks?: string }, @Req() req: any) {
    return this.ecnService.close(id, body.remarks, req.user.userId);
  }
}
