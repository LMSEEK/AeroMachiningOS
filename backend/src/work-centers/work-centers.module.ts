import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { WorkCentersService } from './work-centers.service';
import { WorkCentersController } from './work-centers.controller';

@Module({
  imports: [PrismaModule, CommonModule],
  providers: [WorkCentersService],
  controllers: [WorkCentersController],
  exports: [WorkCentersService],
})
export class WorkCentersModule {}
