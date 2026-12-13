import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { StorageModule } from '../storage/storage.module';
import { CompanyModule } from '../company/company.module';
import { ShipmentController } from './shipment.controller';
import { ShipmentService } from './shipment.service';
import { ShipmentPdfService } from './shipment-pdf.service';

@Module({
  imports: [PrismaModule, CommonModule, StorageModule, CompanyModule],
  controllers: [ShipmentController],
  providers: [ShipmentService, ShipmentPdfService],
})
export class ShipmentModule {}
