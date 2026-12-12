import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('仪表盘')
@ApiBearerAuth('Authorization')
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @ApiOperation({ summary: '仪表盘总览数据' })
  @Get('overview')
  async getOverview() {
    return this.dashboardService.getOverview();
  }

  @ApiOperation({ summary: '仪表盘统计数据' })
  @Get('stats')
  async getStats() {
    return this.dashboardService.getOverview();
  }

  @ApiOperation({ summary: '生产统计' })
  @Get('production')
  async getProductionStats() {
    return this.dashboardService.getProductionStats();
  }

  @ApiOperation({ summary: '质量统计' })
  @Get('quality')
  async getQualityStats() {
    return this.dashboardService.getQualityStats();
  }

  @ApiOperation({ summary: '销售统计' })
  @Get('sales')
  async getSalesStats() {
    return this.dashboardService.getSalesStats();
  }

  @ApiOperation({ summary: '库存统计' })
  @Get('inventory')
  async getInventoryStats() {
    return this.dashboardService.getInventoryStats();
  }

  @ApiOperation({ summary: '最近活动' })
  @Get('activities')
  async getRecentActivities() {
    return this.dashboardService.getRecentActivities();
  }

  @ApiOperation({ summary: '最近活动（支持自定义条数）' })
  @Get('recent-activities')
  async getRecentActivitiesWithLimit(@Query('limit') limit?: number) {
    return this.dashboardService.getRecentActivities(limit || 10);
  }

  /** WorkOrder 按状态分组统计 */
  @ApiOperation({ summary: '工单按状态分组统计' })
  @Get('workorder-breakdown')
  async getWorkOrderBreakdown() {
    return this.dashboardService.getWorkOrderBreakdown();
  }
}
