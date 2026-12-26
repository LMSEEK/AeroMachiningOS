import { Module } from '@nestjs/common';
import { SchedulingController } from './scheduling.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [SchedulingController],
})
export class SchedulingModule {}
