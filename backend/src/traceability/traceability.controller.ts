import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { TraceabilityService } from './traceability.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('traceability')
@UseGuards(JwtAuthGuard)
export class TraceabilityController {
  constructor(private readonly traceabilityService: TraceabilityService) {}

  /** 统一检索：自动识别批次/炉批号/工单/销售订单 */
  @Get('search')
  async search(@Query('keyword') keyword: string) {
    return this.traceabilityService.search(keyword);
  }

  /** 按单件序列号追溯 */
  @Get('units/:serialNo')
  async traceBySerial(@Param('serialNo') serialNo: string) {
    return this.traceabilityService.traceBySerial(serialNo);
  }

  @Get('lot/:lotNo')
  async traceByLot(@Param('lotNo') lotNo: string) {
    return this.traceabilityService.traceByLot(lotNo);
  }

  @Get('heat/:heatNo')
  async traceByHeat(@Param('heatNo') heatNo: string) {
    return this.traceabilityService.traceByHeat(heatNo);
  }

  @Get('work-order/:workOrderNo')
  async traceByWorkOrder(@Param('workOrderNo') workOrderNo: string) {
    return this.traceabilityService.traceByWorkOrder(workOrderNo);
  }

  @Get('sales-order/:orderNo')
  async traceBySalesOrder(@Param('orderNo') orderNo: string) {
    return this.traceabilityService.traceBySalesOrder(orderNo);
  }
}
