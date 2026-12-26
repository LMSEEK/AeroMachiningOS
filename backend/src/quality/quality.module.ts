import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';
import { FaiController } from './fai.controller';
import { FaiService } from './fai.service';
import { FaiPdfService } from './fai-pdf.service';
import { IqcController } from './iqc.controller';
import { IqcService } from './iqc.service';
import { CocController } from './coc.controller';
import { CocService } from './coc.service';
import { SpcController } from './spc.controller';
import { SpcService } from './spc.service';
import { NadcapController } from './nadcap.controller';
import { NadcapService } from './nadcap.service';
import { CompanyModule } from '../company/company.module';

@Module({
  imports: [PrismaModule, CommonModule, CompanyModule],
  controllers: [QualityController, FaiController, IqcController, CocController, SpcController, NadcapController],
  providers: [QualityService, FaiService, FaiPdfService, IqcService, CocService, SpcService, NadcapService],
  exports: [IqcService, CocService],
})
export class QualityModule {}
