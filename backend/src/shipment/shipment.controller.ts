import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ShipmentService, CreateShipmentDto, UpdateShipmentDto, SignShipmentDto, CreateShipmentItemDto, ReleaseShipmentDto } from './shipment.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('shipment')
@UseGuards(JwtAuthGuard)
export class ShipmentController {
  constructor(private readonly shipmentService: ShipmentService) {}

  @Post()
  async createShipment(@Body() dto: CreateShipmentDto, @Req() req: any) {
    return this.shipmentService.createShipment(dto, req.user.userId);
  }

  @Get()
  async findShipments(
    @Query('salesOrderId') salesOrderId?: string,
    @Query('status') status?: string,
  ) {
    return this.shipmentService.findShipments(salesOrderId, status);
  }

  @Get(':id')
  async findShipment(@Param('id') id: string) {
    return this.shipmentService.findShipment(id);
  }

  /** 产品放行检查（阻断原因 + 交付文件包数据） */
  @Get(':id/release-check')
  async getReleaseCheck(@Param('id') id: string) {
    return this.shipmentService.getReleaseCheck(id);
  }

  /** 产品放行并生成 CoC 交付文件包 */
  @Post(':id/release')
  async releaseShipment(
    @Param('id') id: string,
    @Body() dto: ReleaseShipmentDto,
    @Req() req: any,
  ) {
    return this.shipmentService.releaseShipment(id, dto, req.user.userId);
  }

  /** 交付文件包清单 */
  @Get(':id/documents')
  async findDocuments(@Param('id') id: string) {
    return this.shipmentService.findDocuments(id);
  }

  @Patch(':id')
  async updateShipment(@Param('id') id: string, @Body() dto: UpdateShipmentDto, @Req() req: any) {
    return this.shipmentService.updateShipment(id, dto, req.user.userId);
  }

  /** 确认发货（自动生成应收发票） */
  @Post(':id/ship')
  async shipShipment(@Param('id') id: string, @Req() req: any) {
    return this.shipmentService.shipShipment(id, req.user.userId);
  }

  /** 客户签收 */
  @Post(':id/sign')
  async signShipment(@Param('id') id: string, @Body() dto: SignShipmentDto, @Req() req: any) {
    return this.shipmentService.signShipment(id, dto, req.user.userId);
  }

  /** 新增发货明细（成品批次/序列号） */
  @Post(':id/items')
  async addShipmentItem(
    @Param('id') id: string,
    @Body() dto: CreateShipmentItemDto,
    @Req() req: any,
  ) {
    return this.shipmentService.addShipmentItem(id, dto, req.user.userId);
  }

  /** 删除发货明细 */
  @Delete('items/:itemId')
  async deleteShipmentItem(@Param('itemId') itemId: string, @Req() req: any) {
    return this.shipmentService.deleteShipmentItem(itemId, req.user.userId);
  }

  @Delete(':id')
  async deleteShipment(@Param('id') id: string, @Req() req: any) {
    return this.shipmentService.deleteShipment(id, req.user.userId);
  }
}
