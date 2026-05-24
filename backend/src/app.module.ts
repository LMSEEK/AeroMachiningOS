import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { MasterDataModule } from './master-data/master-data.module';
import { RfqModule } from './rfq/rfq.module';
import { QuoteModule } from './quote/quote.module';
import { SalesOrderModule } from './sales-order/sales-order.module';
import { EngineeringModule } from './engineering/engineering.module';
import { ProcurementModule } from './procurement/procurement.module';
import { InventoryModule } from './inventory/inventory.module';
import { ProductionModule } from './production/production.module';
import { QualityModule } from './quality/quality.module';
import { OutsourcingModule } from './outsourcing/outsourcing.module';
import { ShipmentModule } from './shipment/shipment.module';
import { FinanceModule } from './finance/finance.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UsersModule,
    MasterDataModule,
    RfqModule,
    QuoteModule,
    SalesOrderModule,
    EngineeringModule,
    ProcurementModule,
    InventoryModule,
    ProductionModule,
    QualityModule,
    OutsourcingModule,
    ShipmentModule,
    FinanceModule,
    DashboardModule,
  ],
})
export class AppModule {}