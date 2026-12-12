import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { StorageService } from './storage.service';

@ApiTags('MinIO 文件存储')
@ApiBearerAuth('Authorization')
@Controller('files')
@UseGuards(JwtAuthGuard)
export class FilesController {
  constructor(private readonly storageService: StorageService) {}

  /**
   * 通用文件上传：multipart/form-data，字段名 file。
   * 上传成功后返回对象键 key，业务单据（如外协文件）保存该 key 作为 fileObjectId。
   */
  @ApiOperation({ summary: '通用文件上传（Multipart Form，字段名 file）' })
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  async upload(
    @UploadedFile() file: any,
    @Query('folder') folder?: string,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('未接收到上传文件');
    }
    return this.storageService.upload(
      file.buffer,
      file.originalname,
      file.mimetype,
      folder,
    );
  }

  /** 为已上传的对象生成临时下载链接 */
  @ApiOperation({ summary: '生成已上传对象的临时下载链接' })
  @Get('url')
  async getUrl(@Query('key') key: string) {
    if (!key) {
      throw new BadRequestException('缺少文件 key');
    }
    return { url: await this.storageService.getPresignedUrl(key) };
  }
}
