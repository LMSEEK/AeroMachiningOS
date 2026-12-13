import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { CompanyController } from './company.controller';
import { PublicVerificationController } from './public-verification.controller';
import { CompanyService } from './company.service';
import { DocumentVerificationService } from './document-verification.service';

@Module({
  imports: [PrismaModule, CommonModule],
  controllers: [CompanyController, PublicVerificationController],
  providers: [CompanyService, DocumentVerificationService],
  exports: [CompanyService, DocumentVerificationService],
})
export class CompanyModule {}
