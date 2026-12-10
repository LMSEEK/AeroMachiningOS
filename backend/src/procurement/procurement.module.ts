import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { ProcurementService } from './procurement.service';
import { ProcurementController } from './procurement.controller';
import { QualityModule } from '../quality/quality.module';

@Module({
  imports: [PrismaModule, CommonModule, QualityModule],
  providers: [ProcurementService],
  controllers: [ProcurementController],
  exports: [ProcurementService],
})
export class ProcurementModule {}