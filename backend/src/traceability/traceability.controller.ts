import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TraceabilityService } from './traceability.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('批次追溯')
@ApiBearerAuth('Authorization')
@Controller('traceability')
@UseGuards(JwtAuthGuard)
export class TraceabilityController {
  constructor(private readonly traceabilityService: TraceabilityService) {}

  /** 统一检索：自动识别批次/炉批号/工单/销售订单 */
  @ApiOperation({ summary: '统一追溯检索（自动识别批次/炉批号/工单/销售订单）' })
  @Get('search')
  async search(@Query('keyword') keyword: string) {
    return this.traceabilityService.search(keyword);
  }

  /** 按单件序列号追溯 */
  @ApiOperation({ summary: '按单件序列号追溯' })
  @Get('units/:serialNo')
  async traceBySerial(@Param('serialNo') serialNo: string) {
    return this.traceabilityService.traceBySerial(serialNo);
  }

  @ApiOperation({ summary: '按批次号追溯' })
  @Get('lot/:lotNo')
  async traceByLot(@Param('lotNo') lotNo: string) {
    return this.traceabilityService.traceByLot(lotNo);
  }

  @ApiOperation({ summary: '按炉批号追溯' })
  @Get('heat/:heatNo')
  async traceByHeat(@Param('heatNo') heatNo: string) {
    return this.traceabilityService.traceByHeat(heatNo);
  }

  @ApiOperation({ summary: '按工单号追溯' })
  @Get('work-order/:workOrderNo')
  async traceByWorkOrder(@Param('workOrderNo') workOrderNo: string) {
    return this.traceabilityService.traceByWorkOrder(workOrderNo);
  }

  @ApiOperation({ summary: '按销售订单追溯' })
  @Get('sales-order/:orderNo')
  async traceBySalesOrder(@Param('orderNo') orderNo: string) {
    return this.traceabilityService.traceBySalesOrder(orderNo);
  }
}
