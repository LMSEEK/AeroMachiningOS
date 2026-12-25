import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  EcnService,
  CreateEcnDto,
  UpdateEcnDto,
  EcnItemDto,
  ImplementEcnDto,
} from './ecn.service';

@ApiTags('工程-工程变更 ECN')
@ApiBearerAuth('Authorization')
@Controller('engineering/ecn')
@UseGuards(JwtAuthGuard)
export class EcnController {
  constructor(private readonly ecnService: EcnService) {}

  @ApiOperation({ summary: 'ECN 变更单列表' })
  @Get()
  async findAll(@Query('status') status?: string, @Query('productId') productId?: string) {
    return this.ecnService.findAll(status, productId);
  }

  @ApiOperation({ summary: '按 ID 查询 ECN' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.ecnService.findOne(id);
  }

  @ApiOperation({ summary: 'ECN 自动影响分析（BOM级联/在制工单/待发货/客户/风险等级）' })
  @Get(':id/impact-analysis')
  async impactAnalysis(@Param('id') id: string) {
    return this.ecnService.impactAnalysis(id);
  }

  @ApiOperation({ summary: '创建 ECN 变更单' })
  @Post()
  async create(@Body() dto: CreateEcnDto, @Req() req: any) {
    return this.ecnService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 ECN' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateEcnDto, @Req() req: any) {
    return this.ecnService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '添加 ECN 变更项' })
  @Post(':id/items')
  async addItem(@Param('id') id: string, @Body() dto: EcnItemDto, @Req() req: any) {
    return this.ecnService.addItem(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新 ECN 变更项' })
  @Patch(':id/items/:itemId')
  async updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: Partial<EcnItemDto>,
    @Req() req: any,
  ) {
    return this.ecnService.updateItem(id, itemId, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除 ECN 变更项' })
  @Delete(':id/items/:itemId')
  async deleteItem(@Param('id') id: string, @Param('itemId') itemId: string, @Req() req: any) {
    return this.ecnService.deleteItem(id, itemId, req.user.userId);
  }

  @ApiOperation({ summary: '提交 ECN 评审' })
  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() req: any) {
    return this.ecnService.submit(id, req.user.userId);
  }

  @ApiOperation({ summary: '审批 ECN' })
  @Post(':id/approve')
  async approve(@Param('id') id: string, @Req() req: any) {
    return this.ecnService.approve(id, req.user.userId);
  }

  @ApiOperation({ summary: '驳回 ECN' })
  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: string }, @Req() req: any) {
    return this.ecnService.reject(id, body.reason || '', req.user.userId);
  }

  @ApiOperation({ summary: '实施 ECN 变更' })
  @Post(':id/implement')
  async implement(@Param('id') id: string, @Body() dto: ImplementEcnDto, @Req() req: any) {
    return this.ecnService.implement(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '关闭 ECN' })
  @Post(':id/close')
  async close(@Param('id') id: string, @Body() body: { remarks?: string }, @Req() req: any) {
    return this.ecnService.close(id, body.remarks, req.user.userId);
  }
}
