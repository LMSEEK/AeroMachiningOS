import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  async getOverview() {
    return this.dashboardService.getOverview();
  }

  @Get('stats')
  async getStats() {
    return this.dashboardService.getOverview();
  }

  @Get('production')
  async getProductionStats() {
    return this.dashboardService.getProductionStats();
  }

  @Get('quality')
  async getQualityStats() {
    return this.dashboardService.getQualityStats();
  }

  @Get('sales')
  async getSalesStats() {
    return this.dashboardService.getSalesStats();
  }

  @Get('inventory')
  async getInventoryStats() {
    return this.dashboardService.getInventoryStats();
  }

  @Get('activities')
  async getRecentActivities() {
    return this.dashboardService.getRecentActivities();
  }

  @Get('recent-activities')
  async getRecentActivitiesWithLimit(@Query('limit') limit?: number) {
    return this.dashboardService.getRecentActivities(limit || 10);
  }

  /** WorkOrder 按状态分组统计 */
  @Get('workorder-breakdown')
  async getWorkOrderBreakdown() {
    return this.dashboardService.getWorkOrderBreakdown();
  }
}
