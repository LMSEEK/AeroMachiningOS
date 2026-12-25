import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { MetricsService } from '../services/metrics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('可观测性')
@ApiBearerAuth('Authorization')
@Controller('metrics')
@UseGuards(JwtAuthGuard)
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @ApiOperation({ summary: '系统指标汇总（QPS/慢请求/错误率/P95）' })
  @Get('summary')
  async summary(@Query('seconds') seconds?: string) {
    const sec = parseInt(seconds || '60', 10);
    return this.metricsService.getSummary(sec);
  }
}
