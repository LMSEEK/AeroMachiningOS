import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { RfqService } from './rfq.service';
import { RfqController } from './rfq.controller';

@Module({
  imports: [PrismaModule, CommonModule],
  providers: [RfqService],
  controllers: [RfqController],
  exports: [RfqService],
})
export class RfqModule {}