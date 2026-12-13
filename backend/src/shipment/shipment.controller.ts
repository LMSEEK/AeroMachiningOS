import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { ShipmentService, CreateShipmentDto, UpdateShipmentDto, SignShipmentDto, CreateShipmentItemDto, ReleaseShipmentDto } from './shipment.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';

@ApiTags('发货管理')
@ApiBearerAuth('Authorization')
@Controller('shipment')
@UseGuards(JwtAuthGuard)
export class ShipmentController {
  constructor(private readonly shipmentService: ShipmentService) {}

  @ApiOperation({ summary: '创建发货单，生成 SHP-YYYYMMDD-### 单号' })
  @Post()
  async createShipment(@Body() dto: CreateShipmentDto, @Req() req: any) {
    return this.shipmentService.createShipment(dto, req.user.userId);
  }

  @ApiOperation({ summary: '按销售订单 / 状态查询发货单列表' })
  @Get()
  async findShipments(
    @Query('salesOrderId') salesOrderId?: string,
    @Query('status') status?: string,
  ) {
    return this.shipmentService.findShipments(salesOrderId, status);
  }

  @ApiOperation({ summary: '发货单详情（含明细 / 交付文件包 / 销售订单）' })
  @Get(':id')
  async findShipment(@Param('id') id: string) {
    return this.shipmentService.findShipment(id);
  }

  /** 产品放行检查（阻断原因 + 交付文件包数据） */
  @ApiOperation({ summary: '产品放行前置检查 — 返回门禁阻断原因 + 终检/NCR/FAI/材料证书数据' })
  @Get(':id/release-check')
  async getReleaseCheck(@Param('id') id: string) {
    return this.shipmentService.getReleaseCheck(id);
  }

  /** 产品放行并生成 CoC 交付文件包 */
  @ApiOperation({
    summary: '产品放行 + 自动生成 CoC / 汇总交付文件包（终检/FAI/材料证书/已关闭 NCR）',
    description: '需密码二次确认（电子签名）。自动生成 COC-YYYYMMDD-### CoC 单号 + ShipmentDocument 包。',
  })
  @Post(':id/release')
  async releaseShipment(
    @Param('id') id: string,
    @Body() dto: ReleaseShipmentDto,
    @Req() req: any,
  ) {
    return this.shipmentService.releaseShipment(id, dto, req.user.userId);
  }

  /** 交付文件包清单 */
  @ApiOperation({ summary: '可下载交付文件目录（送货单 / 装箱单 / CoC / 检验 / FAI / 材料证书 / NCR）' })
  @Get(':id/documents')
  async findDocuments(@Param('id') id: string) {
    return this.shipmentService.findDocuments(id);
  }

  /** 实时生成并下载 PDF，不依赖 MinIO 是否可用 */
  @ApiOperation({ summary: '下载指定交付 PDF（按 docNo 选择同类型的具体质量记录）' })
  @Get(':id/documents/:docType/download')
  async downloadDocument(
    @Param('id') id: string,
    @Param('docType') docType: string,
    @Query('docNo') docNo: string | undefined,
    @Query('stamp') stamp: string | undefined,
    @Req() req: any,
    @Res({ passthrough: true }) res: any,
  ) {
    const document = await this.shipmentService.downloadDocument(
      id,
      docType.toUpperCase(),
      docNo,
      req.user.userId,
      stamp === 'true' || stamp === '1',
      req.headers.origin,
    );
    res.setHeader('X-Verification-No', document.verificationNo);
    res.setHeader('X-PDF-SHA256', document.pdfSha256);
    res.setHeader('X-Verification-Url', encodeURIComponent(document.verifyUrl));
    const encodedFileName = encodeURIComponent(document.fileName);
    return new StreamableFile(document.buffer, {
      type: 'application/pdf',
      length: document.buffer.length,
      disposition: `attachment; filename="${document.fileName}"; filename*=UTF-8''${encodedFileName}`,
    });
  }

  @ApiOperation({ summary: '更新发货单（状态推进 / 物流单号 / 备注）' })
  @Patch(':id')
  async updateShipment(@Param('id') id: string, @Body() dto: UpdateShipmentDto, @Req() req: any) {
    return this.shipmentService.updateShipment(id, dto, req.user.userId);
  }

  /** 确认发货（自动生成应收发票） */
  @ApiOperation({ summary: '确认发货（自动置 SHIPPED + 生成应收发票）' })
  @Post(':id/ship')
  async shipShipment(@Param('id') id: string, @Req() req: any) {
    return this.shipmentService.shipShipment(id, req.user.userId);
  }

  /** 客户签收 */
  @ApiOperation({ summary: '客户签收（SHIPPED → SIGNED）' })
  @Post(':id/sign')
  async signShipment(@Param('id') id: string, @Body() dto: SignShipmentDto, @Req() req: any) {
    return this.shipmentService.signShipment(id, dto, req.user.userId);
  }

  /** 新增发货明细（成品批次/序列号） */
  @ApiOperation({ summary: '新增发货明细 — 必须登记批次号或序列号，完工工单数量门禁' })
  @Post(':id/items')
  async addShipmentItem(
    @Param('id') id: string,
    @Body() dto: CreateShipmentItemDto,
    @Req() req: any,
  ) {
    return this.shipmentService.addShipmentItem(id, dto, req.user.userId);
  }

  /** 删除发货明细 */
  @ApiOperation({ summary: '删除发货明细（仅待发货状态，解绑单件 SN）' })
  @Delete('items/:itemId')
  async deleteShipmentItem(@Param('itemId') itemId: string, @Req() req: any) {
    return this.shipmentService.deleteShipmentItem(itemId, req.user.userId);
  }

  @ApiOperation({ summary: '删除发货单（仅 READY 状态）' })
  @Delete(':id')
  async deleteShipment(@Param('id') id: string, @Req() req: any) {
    return this.shipmentService.deleteShipment(id, req.user.userId);
  }
}
