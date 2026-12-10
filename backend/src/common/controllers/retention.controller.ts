import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { RetentionService } from '../services/retention.service';

/**
 * 质量记录保存期管理接口（仅管理员）：
 * 输出各类质量记录的保留台账与到期状态，支撑 AS9100 记录保留要求。
 */
@Controller('retention')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class RetentionController {
  constructor(private readonly retentionService: RetentionService) {}

  @Get('config')
  getConfig() {
    return this.retentionService.getConfig();
  }

  @Get('records')
  getRecords(
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('skip') skip?: string,
  ) {
    return this.retentionService.getRecords({
      type,
      status: status as any,
      limit: limit ? parseInt(limit, 10) : undefined,
      skip: skip ? parseInt(skip, 10) : undefined,
    });
  }
}
