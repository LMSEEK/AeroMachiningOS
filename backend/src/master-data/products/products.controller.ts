import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ProductsService, CreateProductDto, UpdateProductDto, CreateProductRevisionDto, UpdateProductRevisionDto } from './products.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('products')
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  async create(@Body() dto: CreateProductDto, @Req() req: any) {
    return this.productsService.create(dto, req.user.userId);
  }

  @Get()
  async findAll(@Query('status') status?: string) {
    return this.productsService.findAll(status);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Get('code/:code')
  async findByCode(@Param('code') code: string) {
    return this.productsService.findByCode(code);
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto, @Req() req: any) {
    return this.productsService.update(id, dto, req.user.userId);
  }

  @Delete(':id')
  async delete(@Param('id') id: string, @Req() req: any) {
    return this.productsService.delete(id, req.user.userId);
  }

  @Post('revisions')
  async createRevision(@Body() dto: CreateProductRevisionDto, @Req() req: any) {
    return this.productsService.createRevision(dto, req.user.userId);
  }

  @Get(':productId/revisions')
  async findRevisions(@Param('productId') productId: string) {
    return this.productsService.findRevisions(productId);
  }

  @Patch('revisions/:id')
  async updateRevision(@Param('id') id: string, @Body() dto: UpdateProductRevisionDto, @Req() req: any) {
    return this.productsService.updateRevision(id, dto, req.user.userId);
  }
}