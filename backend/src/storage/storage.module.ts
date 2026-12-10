import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module';
import { StorageService } from './storage.service';
import { FilesController } from './files.controller';

@Module({
  imports: [CommonModule],
  controllers: [FilesController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
