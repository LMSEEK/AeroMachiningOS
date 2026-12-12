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
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import {
  GaugesService,
  CreateGaugeDto,
  UpdateGaugeDto,
  CalibrateGaugeDto,
} from './gauges.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('量具校准')
@ApiBearerAuth('Authorization')
@Controller('gauges')
@UseGuards(JwtAuthGuard)
export class GaugesController {
  constructor(private readonly gaugesService: GaugesService) {}

  @ApiOperation({ summary: '创建量具' })
  @Post()
  async create(@Body() dto: CreateGaugeDto, @Req() req: any) {
    return this.gaugesService.create(dto, req.user.userId);
  }

  // 静态路由必须置于 :id 之前
  @ApiOperation({ summary: '逾期未校准量具' })
  @Get('overdue')
  async findOverdue() {
    return this.gaugesService.findOverdue();
  }

  @ApiOperation({ summary: '量具列表' })
  @Get()
  async findAll(
    @Query('status') status?: string,
    @Query('keyword') keyword?: string,
  ) {
    return this.gaugesService.findAll(status, keyword);
  }

  @ApiOperation({ summary: '按 ID 查询量具' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.gaugesService.findOne(id);
  }

  @ApiOperation({ summary: '量具校准记录' })
  @Get(':id/calibration-records')
  async findCalibrationRecords(@Param('id') id: string) {
    return this.gaugesService.findCalibrationRecords(id);
  }

  @ApiOperation({ summary: '执行量具校准' })
  @Post(':id/calibrate')
  async calibrate(
    @Param('id') id: string,
    @Body() dto: CalibrateGaugeDto,
    @Req() req: any,
  ) {
    return this.gaugesService.calibrate(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '更新量具' })
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateGaugeDto,
    @Req() req: any,
  ) {
    return this.gaugesService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '报废量具' })
  @Delete(':id')
  async scrap(@Param('id') id: string, @Req() req: any) {
    return this.gaugesService.scrap(id, req.user.userId);
  }
}
