import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProductsService, CreateProductDto, UpdateProductDto, CreateProductRevisionDto, UpdateProductRevisionDto } from './products.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('主数据-产品')
@ApiBearerAuth('Authorization')
@Controller('products')
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @ApiOperation({ summary: '创建产品' })
  @Post()
  async create(@Body() dto: CreateProductDto, @Req() req: any) {
    return this.productsService.create(dto, req.user.userId);
  }

  @ApiOperation({ summary: '产品列表（按状态筛选）' })
  @Get()
  async findAll(@Query('status') status?: string) {
    return this.productsService.findAll(status);
  }

  @ApiOperation({ summary: '按 ID 查询产品' })
  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @ApiOperation({ summary: '按编码查询产品' })
  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.productsService.findByCode(code);
  }

  @ApiOperation({ summary: '更新产品' })
  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto, @Req() req: any) {
    return this.productsService.update(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除产品' })
  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.productsService.delete(id, req.user.userId);
  }

  @ApiOperation({ summary: '创建产品版本' })
  @Post('revisions')
  async createRevision(@Body() dto: CreateProductRevisionDto, @Req() req: any) {
    return this.productsService.createRevision(dto, req.user.userId);
  }

  @ApiOperation({ summary: '产品版本列表' })
  @Get(':productId/revisions')
  async findRevisions(@Param('productId') productId: string) {
    return this.productsService.findRevisions(productId);
  }

  @ApiOperation({ summary: '更新产品版本' })
  @Patch('revisions/:id')
  async updateRevision(@Param('id') id: string, @Body() dto: UpdateProductRevisionDto, @Req() req: any) {
    return this.productsService.updateRevision(id, dto, req.user.userId);
  }
}