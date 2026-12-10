import { Module } from '@nestjs/common';
import { MrpService } from './mrp.service';
import { MrpController } from './mrp.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [PrismaModule, CommonModule],
  controllers: [MrpController],
  providers: [MrpService],
})
export class MrpModule {}
