import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './services/audit.service';
import { NumberingService } from './services/numbering.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [PrismaModule],
  providers: [AuditService, NumberingService, JwtAuthGuard, RolesGuard],
  exports: [AuditService, NumberingService, JwtAuthGuard, RolesGuard],
})
export class CommonModule {}