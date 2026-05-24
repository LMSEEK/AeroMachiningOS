import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';

@Module({
  imports: [PrismaModule, CommonModule],
  controllers: [QualityController],
  providers: [QualityService],
})
export class QualityModule {}
