import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditService } from './services/audit.service';
import { NumberingService } from './services/numbering.service';
import { QualityGateService } from './services/quality-gate.service';
import { SupplierApprovalService } from './services/supplier-approval.service';
import { AlertNotificationService } from './services/alert-notification.service';
import { RetentionService } from './services/retention.service';
import { SignatureService } from './services/signature.service';
import { AuditEvidenceService } from './services/audit-evidence.service';
import { RequestLoggingInterceptor } from './interceptors/request-logging.interceptor';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuditController } from './controllers/audit.controller';
import { RetentionController } from './controllers/retention.controller';

@Module({
  imports: [PrismaModule],
  controllers: [AuditController, RetentionController],
  providers: [
    AuditService,
    NumberingService,
    QualityGateService,
    SupplierApprovalService,
    AlertNotificationService,
    RetentionService,
    SignatureService,
    AuditEvidenceService,
    RequestLoggingInterceptor,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    AuditService,
    NumberingService,
    QualityGateService,
    SupplierApprovalService,
    AlertNotificationService,
    RetentionService,
    SignatureService,
    AuditEvidenceService,
    RequestLoggingInterceptor,
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class CommonModule {}
