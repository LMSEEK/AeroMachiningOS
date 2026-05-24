import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ShipmentService, CreateShipmentDto, UpdateShipmentDto } from './shipment.service';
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

  @Patch(':id')
  async updateShipment(@Param('id') id: string, @Body() dto: UpdateShipmentDto, @Req() req: any) {
    return this.shipmentService.updateShipment(id, dto, req.user.userId);
  }

  @Delete(':id')
  async deleteShipment(@Param('id') id: string, @Req() req: any) {
    return this.shipmentService.deleteShipment(id, req.user.userId);
  }
}
