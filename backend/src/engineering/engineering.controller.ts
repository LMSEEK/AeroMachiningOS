import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EngineeringService, CreateDocumentDto, UpdateDocumentDto, CreateRoutingDto, CreateOperationDto, UpdateOperationDto, CreateCharacteristicDto, UpdateCharacteristicDto } from './engineering.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@ApiTags('工程-工艺路线')
@ApiBearerAuth('Authorization')
@Controller('engineering')
@UseGuards(JwtAuthGuard)
export class EngineeringController {
  constructor(private readonly engineeringService: EngineeringService) {}

  @ApiOperation({ summary: '创建质量特性' })
  @Post('characteristics')
  async createCharacteristic(@Body() dto: CreateCharacteristicDto, @Req() req: any) {
    return this.engineeringService.createCharacteristic(dto, req.user.userId);
  }

  @ApiOperation({ summary: '按工单查询质量特性' })
  @Get('characteristics/by-work-order/:workOrderId')
  async getCharacteristicsByWorkOrder(@Param('workOrderId') workOrderId: string) {
    return this.engineeringService.getCharacteristicsByWorkOrder(workOrderId);
  }

  @ApiOperation({ summary: '质量特性列表' })
  @Get('characteristics')
  async getCharacteristics(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.getCharacteristics(productRevisionId);
  }

  @ApiOperation({ summary: '更新质量特性' })
  @Patch('characteristics/:id')
  async updateCharacteristic(
    @Param('id') id: string,
    @Body() dto: UpdateCharacteristicDto,
    @Req() req: any,
  ) {
    return this.engineeringService.updateCharacteristic(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除质量特性' })
  @Delete('characteristics/:id')
  async deleteCharacteristic(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteCharacteristic(id, req.user.userId);
  }

  @ApiOperation({ summary: '创建工程文档' })
  @Post('documents')
  async createDocument(@Body() dto: CreateDocumentDto, @Req() req: any) {
    return this.engineeringService.createDocument(dto, req.user.userId);
  }

  @ApiOperation({ summary: '工程文档列表' })
  @Get('documents')
  async findDocuments(@Query('productId') productId?: string) {
    return this.engineeringService.findDocuments(productId);
  }

  @ApiOperation({ summary: '按 ID 查询文档' })
  @Get('documents/:id')
  async findDocument(@Param('id') id: string) {
    return this.engineeringService.findDocument(id);
  }

  @ApiOperation({ summary: '更新工程文档' })
  @Patch('documents/:id')
  async updateDocument(@Param('id') id: string, @Body() dto: UpdateDocumentDto, @Req() req: any) {
    return this.engineeringService.updateDocument(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '发布工程文档' })
  @Post('documents/:id/release')
  async releaseDocument(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.releaseDocument(id, req.user.userId);
  }

  @ApiOperation({ summary: '产品 BOM 清单' })
  @Get('products/:productId/boms')
  async getProductBoms(@Param('productId') productId: string) {
    return this.engineeringService.getProductBoms(productId);
  }

  @ApiOperation({ summary: '创建产品 BOM 项' })
  @Post('products/:productId/boms')
  async createProductBom(
    @Param('productId') productId: string,
    @Body()
    body: {
      materialId?: string;
      childProductId?: string;
      componentType?: string;
      quantity: number;
      unit: string;
      scrapRate?: number;
      leadTimeOffset?: number;
    },
    @Req() req: any,
  ) {
    return this.engineeringService.createProductBom(productId, body, req.user.userId);
  }

  @ApiOperation({ summary: '更新 BOM 项' })
  @Patch('boms/:id')
  async updateProductBom(
    @Param('id') id: string,
    @Body() body: { quantity?: number; unit?: string; scrapRate?: number; leadTimeOffset?: number },
    @Req() req: any,
  ) {
    return this.engineeringService.updateProductBom(id, body, req.user.userId);
  }

  @ApiOperation({ summary: '删除 BOM 项' })
  @Delete('boms/:id')
  async deleteProductBom(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteProductBom(id, req.user.userId);
  }

  @ApiOperation({ summary: '产品版本列表' })
  @Get('products/:productId/revisions')
  async getProductRevisions(@Param('productId') productId: string) {
    return this.engineeringService.getProductRevisions(productId);
  }

  @ApiOperation({ summary: '创建工艺路线' })
  @Post('routings')
  async createRouting(@Body() dto: CreateRoutingDto, @Req() req: any) {
    return this.engineeringService.createRouting(dto, req.user.userId);
  }

  @ApiOperation({ summary: '工艺路线列表' })
  @Get('routings')
  async getRoutings(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.getRoutings(productRevisionId);
  }

  @ApiOperation({ summary: '按 ID 查询工艺路线' })
  @Get('routings/:id')
  async getRouting(@Param('id') id: string) {
    return this.engineeringService.getRouting(id);
  }

  @ApiOperation({ summary: '发布工艺路线' })
  @Post('routings/:id/release')
  async releaseRouting(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.releaseRouting(id, req.user.userId);
  }

  @ApiOperation({ summary: '创建工序' })
  @Post('operations')
  async createOperation(@Body() dto: CreateOperationDto, @Req() req: any) {
    return this.engineeringService.createOperation(dto, req.user.userId);
  }

  @ApiOperation({ summary: '路线工序列表' })
  @Get('routings/:routingId/operations')
  async getOperations(@Param('routingId') routingId: string) {
    return this.engineeringService.getOperations(routingId);
  }

  @ApiOperation({ summary: '按 ID 查询工序' })
  @Get('operations/:id')
  async getOperation(@Param('id') id: string) {
    return this.engineeringService.getOperation(id);
  }

  @ApiOperation({ summary: '更新工序' })
  @Patch('operations/:id')
  async updateOperation(@Param('id') id: string, @Body() dto: UpdateOperationDto, @Req() req: any) {
    return this.engineeringService.updateOperation(id, dto, req.user.userId);
  }

  @ApiOperation({ summary: '删除工序' })
  @Delete('operations/:id')
  async deleteOperation(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteOperation(id, req.user.userId);
  }
}