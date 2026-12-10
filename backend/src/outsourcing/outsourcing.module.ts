import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { OutsourcingController } from './outsourcing.controller';
import { OutsourcingService } from './outsourcing.service';

@Module({
  imports: [PrismaModule, CommonModule],
  controllers: [OutsourcingController],
  providers: [OutsourcingService],
  exports: [OutsourcingService],
})
export class OutsourcingModule {}
