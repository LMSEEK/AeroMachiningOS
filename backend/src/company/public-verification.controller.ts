import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DocumentVerificationService } from './document-verification.service';

@ApiTags('公开文件验真')
@Controller('public/verify')
export class PublicVerificationController {
  constructor(private readonly verificationService: DocumentVerificationService) {}

  @ApiOperation({ summary: '按副本编号公开查询签发状态（无需登录）' })
  @Get(':verificationNo')
  getVerification(@Param('verificationNo') verificationNo: string) {
    return this.verificationService.getPublic(verificationNo);
  }

  @ApiOperation({ summary: '上传 PDF 比对 SHA-256（无需登录，最大 10 MB）' })
  @Post(':verificationNo/pdf')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  }))
  verifyPdf(
    @Param('verificationNo') verificationNo: string,
    @UploadedFile() file: any,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('请上传 PDF 文件，字段名为 file');
    const header = file.buffer.subarray(0, 1024).toString('latin1');
    if (!header.includes('%PDF-')) throw new BadRequestException('上传文件不是有效的 PDF');
    return this.verificationService.verifyPdf(verificationNo, file);
  }
}
