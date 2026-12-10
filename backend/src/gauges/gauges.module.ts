import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { GaugesService } from './gauges.service';
import { GaugesController } from './gauges.controller';

@Module({
  imports: [PrismaModule, CommonModule],
  providers: [GaugesService],
  controllers: [GaugesController],
  exports: [GaugesService],
})
export class GaugesModule {}
