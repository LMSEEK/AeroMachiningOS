import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { EngineeringService, CreateDocumentDto, UpdateDocumentDto, CreateBomDto, CreateBomItemDto, CreateRoutingDto, CreateOperationDto } from './engineering.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('engineering')
@UseGuards(JwtAuthGuard)
export class EngineeringController {
  constructor(private readonly engineeringService: EngineeringService) {}

  @Post('documents')
  async createDocument(@Body() dto: CreateDocumentDto, @Req() req: any) {
    return this.engineeringService.createDocument(dto, req.user.userId);
  }

  @Get('documents')
  async findDocuments(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.findDocuments(productRevisionId);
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

  @Post('boms')
  async createBom(@Body() dto: CreateBomDto, @Req() req: any) {
    return this.engineeringService.createBom(dto, req.user.userId);
  }

  @Get('boms')
  async findBoms(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.findBoms(productRevisionId);
  }

  @Get('boms/:id')
  async findBom(@Param('id') id: string) {
    return this.engineeringService.findBom(id);
  }

  @Post('bom-items')
  async addBomItem(@Body() dto: CreateBomItemDto, @Req() req: any) {
    return this.engineeringService.addBomItem(dto, req.user.userId);
  }

  @Post('routings')
  async createRouting(@Body() dto: CreateRoutingDto, @Req() req: any) {
    return this.engineeringService.createRouting(dto, req.user.userId);
  }

  @Get('routings')
  async findRoutings(@Query('productRevisionId') productRevisionId?: string) {
    return this.engineeringService.findRoutings(productRevisionId);
  }

  @Get('routings/:id')
  async findRouting(@Param('id') id: string) {
    return this.engineeringService.findRouting(id);
  }

  @Post('operations')
  async addOperation(@Body() dto: CreateOperationDto, @Req() req: any) {
    return this.engineeringService.addOperation(dto, req.user.userId);
  }

  @Post('routings/:id/release')
  async releaseRouting(@Param('id') id: string, @Req() req: any) {
    return this.engineeringService.releaseRouting(id, req.user.userId);
  }
}