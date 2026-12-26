import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NadcapService } from './nadcap.service';

@Controller('nadcap')
@UseGuards(AuthGuard('jwt'))
export class NadcapController {
  constructor(private readonly nadcapService: NadcapService) {}

  // ── 炉温均匀性 TUS ──
  @Get('tus')
  listTus(@Query() query: any) {
    return this.nadcapService.listTus(query);
  }

  @Post('tus')
  createTus(@Body() body: any) {
    return this.nadcapService.createTus(body);
  }

  // ── 槽液分析 ──
  @Get('tank')
  listTank(@Query() query: any) {
    return this.nadcapService.listTank(query);
  }

  @Post('tank')
  createTank(@Body() body: any) {
    return this.nadcapService.createTank(body);
  }

  // ── NDT 人员资格 ──
  @Get('ndt')
  listNdt(@Query() query: any) {
    return this.nadcapService.listNdt(query);
  }

  @Post('ndt')
  createNdt(@Body() body: any) {
    return this.nadcapService.createNdt(body);
  }

  // ── 到期预警 ──
  @Get('expiring')
  getExpiring(@Query('daysAhead') daysAhead?: string) {
    return this.nadcapService.getExpiring(daysAhead ? parseInt(daysAhead) : 30);
  }
}
