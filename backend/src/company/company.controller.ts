import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CompanyService } from './company.service';
import { DocumentVerificationService } from './document-verification.service';
import { RevokeDocumentDto, RevokeVerificationDto, UpdateCompanyProfileDto } from './company.dto';

@ApiTags('公司资料与文件验真')
@ApiBearerAuth('Authorization')
@Controller('company')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CompanyController {
  constructor(
    private readonly companyService: CompanyService,
    private readonly verificationService: DocumentVerificationService,
  ) {}

  @ApiOperation({ summary: '读取公司资料；仅管理员返回 LOGO/印章预览 data URL' })
  @Get('profile')
  getProfile(@Req() req: any) {
    const roles = req?.user?.roles?.map((userRole: any) => userRole.role?.code) || [];
    return this.companyService.getProfile(roles.includes('ADMIN'));
  }

  @ApiOperation({ summary: '更新公司资料、LOGO 与印章（仅管理员）' })
  @Roles('ADMIN')
  @Patch('profile')
  updateProfile(@Body() dto: UpdateCompanyProfileDto, @Req() req: any) {
    return this.companyService.updateProfile(dto, req.user.userId, req.ip);
  }

  @ApiOperation({ summary: '查询某发货单的副本签发与吊销记录' })
  @Get('verifications/shipment/:shipmentId')
  listVerifications(@Param('shipmentId') shipmentId: string) {
    return this.verificationService.listForShipment(shipmentId);
  }

  @ApiOperation({ summary: '按业务文件吊销全部有效副本（仅管理员）' })
  @Roles('ADMIN')
  @Post('verifications/revoke-document')
  revokeDocument(@Body() dto: RevokeDocumentDto, @Req() req: any) {
    return this.verificationService.revokeDocument(dto, dto.reason, req.user.userId, req.ip);
  }

  @ApiOperation({ summary: '吊销单个 PDF 副本（仅管理员）' })
  @Roles('ADMIN')
  @Post('verifications/:verificationNo/revoke')
  revokeOne(
    @Param('verificationNo') verificationNo: string,
    @Body() dto: RevokeVerificationDto,
    @Req() req: any,
  ) {
    return this.verificationService.revokeOne(verificationNo, dto.reason, req.user.userId, req.ip);
  }
}
