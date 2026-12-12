import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SpcService } from './spc.service';

@ApiTags('质量-统计过程控制 SPC')
@ApiBearerAuth('Authorization')
@Controller('quality/spc')
@UseGuards(JwtAuthGuard)
export class SpcController {
  constructor(private readonly spcService: SpcService) {}

  /** 过程能力清单（按特性聚合 Cp/Cpk/Pp/Ppk 与告警） */
  @ApiOperation({ summary: '过程能力清单（Cp/Cpk/Pp/Ppk 与告警）' })
  @Get('capability')
  async getCapability(
    @Query('characteristicId') characteristicId?: string,
    @Query('productRevisionId') productRevisionId?: string,
    @Query('operationNo') operationNo?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.spcService.getCapability({
      characteristicId,
      productRevisionId,
      operationNo,
      from,
      to,
    });
  }

  /** 单特性趋势（子组均值/极差与控制限） */
  @ApiOperation({ summary: '单特性趋势（子组均值/极差与控制限）' })
  @Get('trend')
  async getTrend(
    @Query('characteristicId') characteristicId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.spcService.getTrend(characteristicId, { from, to });
  }
}
