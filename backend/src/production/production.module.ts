import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { ProductionService } from './production.service';
import { ProductionController } from './production.controller';
import { OutsourcingModule } from '../outsourcing/outsourcing.module';

@Module({
  imports: [PrismaModule, CommonModule, OutsourcingModule],
  providers: [ProductionService],
  controllers: [ProductionController],
  exports: [ProductionService],
})
export class ProductionModule {}