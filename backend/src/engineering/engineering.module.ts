import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { EngineeringService } from './engineering.service';
import { EngineeringController } from './engineering.controller';
import { EcnService } from './ecn.service';
import { EcnController } from './ecn.controller';

@Module({
  imports: [PrismaModule, CommonModule],
  providers: [EngineeringService, EcnService],
  controllers: [EngineeringController, EcnController],
  exports: [EngineeringService],
})
export class EngineeringModule {}