import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { EngineeringService } from './engineering.service';
import { EngineeringController } from './engineering.controller';

@Module({
  imports: [PrismaModule, CommonModule],
  providers: [EngineeringService],
  controllers: [EngineeringController],
  exports: [EngineeringService],
})
export class EngineeringModule {}