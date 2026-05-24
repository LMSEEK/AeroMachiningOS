import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { CustomersModule } from './customers/customers.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { MaterialsModule } from './materials/materials.module';
import { ProductsModule } from './products/products.module';
import { EquipmentModule } from './equipment/equipment.module';

@Module({
  imports: [
    PrismaModule,
    CommonModule,
    CustomersModule,
    SuppliersModule,
    MaterialsModule,
    ProductsModule,
    EquipmentModule,
  ],
  exports: [
    CustomersModule,
    SuppliersModule,
    MaterialsModule,
    ProductsModule,
    EquipmentModule,
  ],
})
export class MasterDataModule {}