import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { EngineeringService, CreateDocumentDto, UpdateDocumentDto, CreateRoutingDto, CreateOperationDto, UpdateOperationDto, CreateCharacteristicDto, UpdateCharacteristicDto } from './engineering.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('engineering')
@UseGuards(JwtAuthGuard)
export class EngineeringController {
  constructor(private readonly engineeringService: EngineeringService) {}

  @Post('characteristics')
  async createCharacteristic(@Body() dto: CreateCharacteristicDto, @Req() req: any) {
    return this.engineeringService.createCharacteristic(dto, req.user.userId);
  }

  @Get('characteristics/by-work-order/:workOrderId')
  async getCharacteristicsByWorkOrder(@Param('workOrderId') workOrderId: string) {
    return this.engineeringService.getCharacteristicsByWorkOrder(workOrderId);
  }

  @Get('characteristics')
  async getCharacteristics(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.getCharacteristics(productRevisionId);
  }

  @Patch('characteristics/:id')
  async updateCharacteristic(
    @Param('id') id: string,
    @Body() dto: UpdateCharacteristicDto,
    @Req() req: any,
  ) {
    return this.engineeringService.updateCharacteristic(id, dto, req.user.userId);
  }

  @Delete('characteristics/:id')
  async deleteCharacteristic(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteCharacteristic(id, req.user.userId);
  }

  @Post('documents')
  async createDocument(@Body() dto: CreateDocumentDto, @Req() req: any) {
    return this.engineeringService.createDocument(dto, req.user.userId);
  }

  @Get('documents')
  async findDocuments(@Query('productId') productId?: string) {
    return this.engineeringService.findDocuments(productId);
  }

  @Get('documents/:id')
  async findDocument(@Param('id') id: string) {
    return this.engineeringService.findDocument(id);
  }

  @Patch('documents/:id')
  async updateDocument(@Param('id') id: string, @Body() dto: UpdateDocumentDto, @Req() req: any) {
    return this.engineeringService.updateDocument(id, dto, req.user.userId);
  }

  @Post('documents/:id/release')
  async releaseDocument(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.releaseDocument(id, req.user.userId);
  }

  @Get('products/:productId/boms')
  async getProductBoms(@Param('productId') productId: string) {
    return this.engineeringService.getProductBoms(productId);
  }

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

  @Patch('boms/:id')
  async updateProductBom(
    @Param('id') id: string,
    @Body() body: { quantity?: number; unit?: string; scrapRate?: number; leadTimeOffset?: number },
    @Req() req: any,
  ) {
    return this.engineeringService.updateProductBom(id, body, req.user.userId);
  }

  @Delete('boms/:id')
  async deleteProductBom(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteProductBom(id, req.user.userId);
  }

  @Get('products/:productId/revisions')
  async getProductRevisions(@Param('productId') productId: string) {
    return this.engineeringService.getProductRevisions(productId);
  }

  @Post('routings')
  async createRouting(@Body() dto: CreateRoutingDto, @Req() req: any) {
    return this.engineeringService.createRouting(dto, req.user.userId);
  }

  @Get('routings')
  async getRoutings(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.getRoutings(productRevisionId);
  }

  @Get('routings/:id')
  async getRouting(@Param('id') id: string) {
    return this.engineeringService.getRouting(id);
  }

  @Post('routings/:id/release')
  async releaseRouting(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.releaseRouting(id, req.user.userId);
  }

  @Post('operations')
  async createOperation(@Body() dto: CreateOperationDto, @Req() req: any) {
    return this.engineeringService.createOperation(dto, req.user.userId);
  }

  @Get('routings/:routingId/operations')
  async getOperations(@Param('routingId') routingId: string) {
    return this.engineeringService.getOperations(routingId);
  }

  @Get('operations/:id')
  async getOperation(@Param('id') id: string) {
    return this.engineeringService.getOperation(id);
  }

  @Patch('operations/:id')
  async updateOperation(@Param('id') id: string, @Body() dto: UpdateOperationDto, @Req() req: any) {
    return this.engineeringService.updateOperation(id, dto, req.user.userId);
  }

  @Delete('operations/:id')
  async deleteOperation(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.deleteOperation(id, req.user.userId);
  }
}