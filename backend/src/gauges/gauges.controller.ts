import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  GaugesService,
  CreateGaugeDto,
  UpdateGaugeDto,
  CalibrateGaugeDto,
} from './gauges.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('gauges')
@UseGuards(JwtAuthGuard)
export class GaugesController {
  constructor(private readonly gaugesService: GaugesService) {}

  @Post()
  async create(@Body() dto: CreateGaugeDto, @Req() req: any) {
    return this.gaugesService.create(dto, req.user.userId);
  }

  // 静态路由必须置于 :id 之前
  @Get('overdue')
  async findOverdue() {
    return this.gaugesService.findOverdue();
  }

  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('keyword') keyword?: string,
  ) {
    return this.gaugesService.findAll(status, keyword);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.gaugesService.findOne(id);
  }

  @Get(':id/calibration-records')
  async findCalibrationRecords(@Param('id') id: string) {
    return this.gaugesService.findCalibrationRecords(id);
  }

  @Post(':id/calibrate')
  async calibrate(
    @Param('id') id: string,
    @Body() dto: CalibrateGaugeDto,
    @Req() req: any,
  ) {
    return this.gaugesService.calibrate(id, dto, req.user.userId);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateGaugeDto,
    @Req() req: any,
  ) {
    return this.gaugesService.update(id, dto, req.user.userId);
  }

  @Delete(':id')
  async scrap(@Param('id') id: string, @Req() req: any) {
    return this.gaugesService.scrap(id, req.user.userId);
  }
}
