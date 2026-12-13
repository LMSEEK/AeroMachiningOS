import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { QualityGateService } from '../common/services/quality-gate.service';
import { SignatureService } from '../common/services/signature.service';
import { StorageService } from '../storage/storage.service';
import { ShipmentPdfService, ShipmentDocType } from './shipment-pdf.service';
import { CompanyService } from '../company/company.service';
import { DocumentVerificationService } from '../company/document-verification.service';
import {
  SHIPMENT_STATUS,
  SHIPMENT_PENDING_STATUSES,
} from '../common/constants/status.constants';

export interface CreateShipmentDto {
  salesOrderId: string;
  logisticsNo?: string;
  remarks?: string;
}

export interface UpdateShipmentDto {
  status?: string;
  logisticsNo?: string;
  trackingNo?: string;
  carrier?: string;
  packageCount?: number | null;
  netWeight?: number | string | null;
  grossWeight?: number | string | null;
  packageDimensions?: string;
  shippingMarks?: string;
  remarks?: string;
}

export interface SignShipmentDto {
  logisticsNo?: string;
  remarks?: string;
}

export interface CreateShipmentItemDto {
  workOrderId?: string;
  productId?: string;
  lotNo?: string;
  serialNo?: string;
  packageNo?: string;
  quantity: number;
  remarks?: string;
}

export interface ReleaseShipmentDto {
  /** 授权放行代表（默认当前登录人） */
  authorizedRep?: string;
  remarks?: string;
  /** 电子签名：操作人登录密码（二次身份确认） */
  password?: string;
}

@Injectable()
export class ShipmentService {
  private readonly logger = new Logger(ShipmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly qualityGate: QualityGateService,
    private readonly signatureService: SignatureService,
    private readonly storageService: StorageService,
    private readonly pdfService: ShipmentPdfService,
    private readonly companyService: CompanyService,
    private readonly verificationService: DocumentVerificationService,
  ) {}

  /** 发货放行门禁：销售订单下工单必须完工且检验/关键特性闭环 */
  private async assertReleasable(salesOrderId: string) {
    const blockers = await this.qualityGate.getShipmentBlockers(salesOrderId);
    if (blockers.length > 0) {
      throw new BadRequestException(`不满足发货放行条件：${blockers.join('；')}`);
    }
  }

  /** 发货前必须完成产品放行并生成 CoC */
  private assertShipmentReleased(shipment: { releaseStatus: string; cocNo: string | null }) {
    if (shipment.releaseStatus !== 'RELEASED' || !shipment.cocNo) {
      throw new BadRequestException('发货单尚未完成产品放行，请先执行「放行并生成 CoC」');
    }
  }

  /** 发货明细门禁：必须登记成品批次或序列号，保证出货可追溯 */
  private async assertShipmentItems(shipmentId: string) {
    const count = await this.prisma.shipmentItem.count({ where: { shipmentId } });
    if (count === 0) {
      throw new BadRequestException('发货单缺少成品批次/序列号明细，无法发货');
    }
  }

  async createShipment(dto: CreateShipmentDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({
      where: { id: dto.salesOrderId },
    });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const shipmentNo = await this.numberingService.generateShipmentNo();

    const shipment = await this.prisma.shipment.create({
      data: {
        shipmentNo,
        salesOrderId: dto.salesOrderId,
        status: SHIPMENT_STATUS.READY,
        logisticsNo: dto.logisticsNo,
        remarks: dto.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_SHIPMENT',
      'Shipment',
      shipment.id,
      null,
      { shipmentNo, ...dto },
    );

    return shipment;
  }

  async findShipments(salesOrderId?: string, status?: string) {
    const where: any = {};
    if (salesOrderId) where.salesOrderId = salesOrderId;
    if (status) where.status = status;

    return this.prisma.shipment.findMany({
      where,
      include: { salesOrder: { include: { customer: true } }, items: true },
      orderBy: { shippedAt: 'desc' },
    });
  }

  async findShipment(id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: {
        salesOrder: {
          include: { customer: true, product: true, productRevision: true },
        },
        items: {
          include: {
            workOrder: {
              include: {
                product: true,
                productionOrder: { include: { productRevision: true } },
              },
            },
            units: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        documents: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    return shipment;
  }

  async updateShipment(id: string, dto: UpdateShipmentDto, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    if (shipment.releaseStatus === 'RELEASED') {
      const packagingFields = ['carrier', 'packageCount', 'netWeight', 'grossWeight', 'packageDimensions', 'shippingMarks'] as const;
      if (packagingFields.some((field) => Object.prototype.hasOwnProperty.call(dto, field))) {
        throw new BadRequestException('发货单已放行，包装与承运信息已锁定；如需更正请新建发货单');
      }
    }
    if (dto.packageCount !== undefined && dto.packageCount !== null && (!Number.isInteger(Number(dto.packageCount)) || Number(dto.packageCount) < 0)) {
      throw new BadRequestException('包装件数必须为非负整数');
    }
    for (const field of ['netWeight', 'grossWeight'] as const) {
      const value = dto[field];
      if (value !== undefined && value !== null && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
        throw new BadRequestException(`${field === 'netWeight' ? '净重' : '毛重'}必须为非负数字`);
      }
    }

    const oldValue = {
      status: shipment.status,
      logisticsNo: shipment.logisticsNo,
      carrier: shipment.carrier,
      packageCount: shipment.packageCount,
      netWeight: shipment.netWeight,
      grossWeight: shipment.grossWeight,
      packageDimensions: shipment.packageDimensions,
      shippingMarks: shipment.shippingMarks,
    };

    // UpdateShipmentDto 是 interface，运行时不会产生可供 ValidationPipe 白名单过滤的元类型。
    // 这里必须显式提取可写字段，防止 releaseStatus/cocNo/releasedBy 等放行字段被批量赋值。
    const editableFields = [
      'status', 'logisticsNo', 'remarks', 'trackingNo', 'carrier', 'packageCount',
      'netWeight', 'grossWeight', 'packageDimensions', 'shippingMarks',
    ] as const;
    const data: any = {};
    for (const field of editableFields) {
      if (Object.prototype.hasOwnProperty.call(dto, field)) data[field] = (dto as any)[field];
    }
    for (const field of ['netWeight', 'grossWeight'] as const) {
      if (data[field] === '') data[field] = null;
    }
    for (const field of ['carrier', 'packageDimensions', 'shippingMarks', 'trackingNo', 'logisticsNo', 'remarks'] as const) {
      if (typeof data[field] === 'string') data[field] = data[field].trim() || null;
    }
    if (dto.status === SHIPMENT_STATUS.SHIPPED) {
      this.assertShipmentReleased(shipment);
      await this.assertReleasable(shipment.salesOrderId);
      await this.assertShipmentItems(id);
      data.shippedAt = new Date();
      await this.prisma.productUnit.updateMany({
        where: { shipmentId: id },
        data: { status: 'SHIPPED' },
      });
    } else if (dto.status === SHIPMENT_STATUS.SIGNED) {
      data.signedAt = new Date();
    }

    const updated = await this.prisma.shipment.update({
      where: { id },
      data,
    });

    await this.auditService.log(
      userId,
      'UPDATE_SHIPMENT',
      'Shipment',
      id,
      oldValue,
      data,
    );

    return updated;
  }

  /**
   * 确认发货：发货单置为 SHIPPED，并按销售订单金额自动生成应收发票。
   * 同一销售订单已有发票时不重复开票。
   */
  async shipShipment(id: string, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: { salesOrder: true },
    });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    if (!SHIPMENT_PENDING_STATUSES.includes(shipment.status)) {
      throw new BadRequestException('仅待发货状态的发货单可以执行发货');
    }

    await this.assertShipmentReleased(shipment);
    await this.assertReleasable(shipment.salesOrderId);
    await this.assertShipmentItems(id);

    const existingInvoice = await this.prisma.invoice.findFirst({
      where: { salesOrderId: shipment.salesOrderId },
    });
    // 单号在事务外生成，避免事务内计数未提交导致重复
    const invoiceNo = existingInvoice ? null : await this.numberingService.generateInvoiceNo();

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.shipment.update({
        where: { id },
        data: { status: SHIPMENT_STATUS.SHIPPED, shippedAt: new Date() },
      });

      await tx.productUnit.updateMany({
        where: { shipmentId: id },
        data: { status: 'SHIPPED' },
      });

      let invoice = existingInvoice;
      if (!invoice) {
        const amount = Number(shipment.salesOrder.totalAmount);
        const taxAmount = Number((amount * 0.13).toFixed(2));
        const dueDate = new Date();
        dueDate.setDate(dueDate.getDate() + 30);
        invoice = await tx.invoice.create({
          data: {
            invoiceNo: invoiceNo as string,
            salesOrderId: shipment.salesOrderId,
            amount,
            taxAmount,
            totalAmount: Number((amount + taxAmount).toFixed(2)),
            status: 'ISSUED',
            dueDate,
          },
        });
      }

      return { shipment: updated, invoice, invoiceCreated: !existingInvoice };
    });

    await this.auditService.log(
      userId,
      'SHIP_SHIPMENT',
      'Shipment',
      id,
      { status: shipment.status },
      { status: 'SHIPPED', invoiceNo: result.invoice.invoiceNo },
    );

    if (result.invoiceCreated) {
      await this.auditService.log(
        userId,
        'AUTO_CREATE_INVOICE_FROM_SHIPMENT',
        'Invoice',
        result.invoice.id,
        null,
        {
          invoiceNo: result.invoice.invoiceNo,
          salesOrderId: shipment.salesOrderId,
          totalAmount: result.invoice.totalAmount,
        },
      );
    }

    return {
      shipment: result.shipment,
      invoice: result.invoice,
      invoiceCreated: result.invoiceCreated,
    };
  }

  /** 客户签收：SHIPPED -> SIGNED */
  async signShipment(id: string, dto: SignShipmentDto, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    if (shipment.status !== SHIPMENT_STATUS.SHIPPED) {
      throw new BadRequestException('仅已发货状态的发货单可以登记签收');
    }

    const updated = await this.prisma.shipment.update({
      where: { id },
      data: {
        status: SHIPMENT_STATUS.SIGNED,
        signedAt: new Date(),
        logisticsNo: dto.logisticsNo || shipment.logisticsNo,
        remarks: dto.remarks || shipment.remarks,
      },
    });

    await this.auditService.log(
      userId,
      'SIGN_SHIPMENT',
      'Shipment',
      id,
      { status: shipment.status },
      { status: 'SIGNED', logisticsNo: updated.logisticsNo },
    );

    return updated;
  }

  /** 产品放行检查：返回阻断原因与交付文件包数据 */
  async getReleaseCheck(id: string) {
    const shipment = await this.findShipment(id);
    const workOrderIds = [
      ...new Set(shipment.items.map((item) => item.workOrderId).filter(Boolean)),
    ] as string[];

    const blockers = await this.qualityGate.getShipmentBlockers(shipment.salesOrderId);
    if (shipment.items.length === 0) {
      blockers.unshift('发货单缺少成品批次/序列号明细');
    }
    if (shipment.releaseStatus === 'RELEASED') {
      // 已放行时不再阻断，仅展示放行信息
    }

    let inspections: any[] = [];
    let ncrs: any[] = [];
    let faiReports: any[] = [];
    let lotConsumptions: any[] = [];
    if (workOrderIds.length > 0) {
      [inspections, ncrs, faiReports, lotConsumptions] = await Promise.all([
        this.prisma.inspectionRecord.findMany({
          where: { workOrderId: { in: workOrderIds } },
          include: {
            workOrder: { select: { id: true, workOrderNo: true } },
            defects: true,
            characteristicResults: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.nonconformance.findMany({
          where: { workOrderId: { in: workOrderIds } },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.faiReport.findMany({
          where: { workOrderId: { in: workOrderIds } },
          include: {
            product: true,
            productRevision: true,
            workOrder: { select: { id: true, workOrderNo: true } },
            characteristics: { orderBy: { characteristicNo: 'asc' } },
            processes: { orderBy: { createdAt: 'asc' } },
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.workOrderLotConsumption.findMany({
          where: { workOrderId: { in: workOrderIds } },
          include: {
            materialLot: { include: { material: true, certificates: true } },
          },
          orderBy: { consumedAt: 'asc' },
        }),
      ]);
    }

    const personIds = new Set<string>();
    for (const row of inspections) {
      if (row.inspectorId) personIds.add(row.inspectorId);
    }
    for (const row of faiReports) {
      if (row.preparedById) personIds.add(row.preparedById);
      if (row.approvedById) personIds.add(row.approvedById);
    }
    for (const row of ncrs) {
      if (row.closedBy) personIds.add(row.closedBy);
      if (row.mrbApprovedBy) personIds.add(row.mrbApprovedBy);
    }
    for (const consumption of lotConsumptions) {
      for (const cert of consumption.materialLot?.certificates || []) {
        if (cert.verifiedBy) personIds.add(cert.verifiedBy);
      }
    }
    const users = personIds.size
      ? await this.prisma.user.findMany({
          where: { id: { in: [...personIds] } },
          select: { id: true, displayName: true, username: true },
        })
      : [];
    const userNames = new Map(users.map((user) => [user.id, user.displayName || user.username]));
    const displayName = (id?: string | null) => (id ? userNames.get(id) || '—' : undefined);
    for (const row of inspections) row.inspectorName = displayName(row.inspectorId);
    for (const row of faiReports) {
      row.preparedByName = displayName(row.preparedById);
      row.approvedByName = displayName(row.approvedById);
    }
    for (const row of ncrs) {
      row.closedByName = displayName(row.closedBy);
      row.mrbApprovedByName = displayName(row.mrbApprovedBy);
    }

    const ncrWorkOrderIds = [...new Set(ncrs.map((ncr) => ncr.workOrderId).filter(Boolean))] as string[];
    const ncrWorkOrders = ncrWorkOrderIds.length
      ? await this.prisma.workOrder.findMany({
          where: { id: { in: ncrWorkOrderIds } },
          select: { id: true, workOrderNo: true },
        })
      : [];
    const workOrderNames = new Map(ncrWorkOrders.map((workOrder) => [workOrder.id, workOrder.workOrderNo]));
    for (const ncr of ncrs) {
      ncr.workOrderNo = ncr.workOrderId ? workOrderNames.get(ncr.workOrderId) || '—' : undefined;
    }

    const certMap = new Map<string, any>();
    for (const consumption of lotConsumptions) {
      for (const cert of consumption.materialLot?.certificates || []) {
        certMap.set(cert.id, {
          ...cert,
          lotNo: consumption.materialLot.lotNo,
          heatNo: consumption.materialLot.heatNo,
          oemLotNo: consumption.materialLot.oemLotNo,
          sourceType: consumption.materialLot.sourceType,
          countryOfOrigin: consumption.materialLot.countryOfOrigin,
          dfarsApplicable: consumption.materialLot.dfarsApplicable,
          materialCode: consumption.materialLot.material?.code,
          materialName: consumption.materialLot.material?.name,
          verifiedByName: displayName(cert.verifiedBy),
        });
      }
    }

    return {
      shipment: {
        id: shipment.id,
        shipmentNo: shipment.shipmentNo,
        status: shipment.status,
        releaseStatus: shipment.releaseStatus,
        cocNo: shipment.cocNo,
        authorizedRep: shipment.authorizedRep,
        releaseRemarks: shipment.releaseRemarks,
        releasedBy: shipment.releasedBy,
        releasedAt: shipment.releasedAt,
        salesOrderNo: shipment.salesOrder?.orderNo,
        customerName: shipment.salesOrder?.customer?.name,
        customerPoNo: shipment.salesOrder?.customerPoNo,
        deliveryAddress: shipment.salesOrder?.deliveryAddress || shipment.salesOrder?.customer?.address,
        carrier: shipment.carrier,
        logisticsNo: shipment.logisticsNo,
        packageCount: shipment.packageCount,
        netWeight: shipment.netWeight,
        grossWeight: shipment.grossWeight,
        packageDimensions: shipment.packageDimensions,
        shippingMarks: shipment.shippingMarks,
      },
      blockers,
      items: shipment.items,
      downloadableDocuments: this.getDownloadableDocuments(shipment, this.deliverableEvidence({
        inspections,
        faiReports,
        materialCertificates: [...certMap.values()],
        ncrs,
      })),
      inspections,
      ncrs,
      faiReports,
      lotConsumptions,
      materialCertificates: [...certMap.values()],
      documents: shipment.documents,
    };
  }

  /**
   * 产品放行：汇总终检/NCR/FAI/材料证书形成交付文件包，
   * 生成产品合格证明（CoC）并记录授权放行人。
   */
  async releaseShipment(id: string, dto: ReleaseShipmentDto, userId: string) {
    const { username } = await this.signatureService.verify(userId, dto.password);
    const signedAt = new Date();
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: { salesOrder: { include: { customer: true } } },
    });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    if (!SHIPMENT_PENDING_STATUSES.includes(shipment.status)) {
      throw new BadRequestException('仅待发货状态的发货单可以执行放行');
    }
    if (shipment.releaseStatus === 'RELEASED') {
      throw new BadRequestException(`该发货单已放行（CoC：${shipment.cocNo}）`);
    }

    const check = await this.getReleaseCheck(id);
    if (check.blockers.length > 0) {
      throw new BadRequestException(`不满足放行条件：${check.blockers.join('；')}`);
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const issuedBy = dto.authorizedRep?.trim() || user?.displayName || user?.username || userId;
    const cocNo = await this.numberingService.generateShipmentCocNo();

    const documents: {
      docType: ShipmentDocType;
      docNo: string;
      title?: string;
      issuedAt?: Date;
      issuedBy?: string;
      verified: boolean;
      remarks?: string;
      storageKey?: string;
      fileName?: string;
    }[] = [
      {
        docType: 'COC',
        docNo: cocNo,
        title: '产品合格证明（Certificate of Conformity）',
        issuedAt: new Date(),
        issuedBy,
        verified: true,
        remarks: dto.remarks,
      },
    ];

    for (const inspection of check.inspections) {
      if (!['PASSED', 'WAIVED'].includes(inspection.result)) continue;
      documents.push({
        docType: 'INSPECTION_REPORT',
        docNo: inspection.inspectionNo,
        title: `${inspection.inspectionType} 检验报告（${inspection.result}）`,
        issuedAt: inspection.inspectedAt || inspection.createdAt,
        issuedBy: inspection.inspectorId || undefined,
        verified: true,
      });
    }
    for (const fai of check.faiReports) {
      if (fai.status !== 'APPROVED') continue;
      documents.push({
        docType: 'FAI_REPORT',
        docNo: fai.faiNo,
        title: 'AS9102 首件检验报告',
        issuedAt: fai.approvedAt || fai.createdAt,
        issuedBy: fai.approvedById || fai.preparedById || undefined,
        verified: true,
      });
    }
    for (const cert of check.materialCertificates) {
      documents.push({
        docType: 'MATERIAL_CERT',
        docNo: cert.certNo,
        title: `${cert.certType} · ${cert.issuer || '材料合格证明'}（批次 ${cert.lotNo}）`,
        issuedAt: cert.issuedAt || cert.createdAt,
        issuedBy: cert.issuer || undefined,
        verified: cert.verified,
      });
    }
    for (const ncr of check.ncrs) {
      if (ncr.status !== 'CLOSED') continue;
      documents.push({
        docType: 'NCR',
        docNo: ncr.ncrNo,
        title: `不合格品处置记录 · ${ncr.disposition || '已关闭'}`,
        issuedAt: ncr.closedAt || ncr.createdAt,
        issuedBy: ncr.closedBy || ncr.mrbApprovedBy || undefined,
        verified: true,
      });
    }
    documents.push(
      {
        docType: 'DELIVERY_NOTE',
        docNo: `${shipment.shipmentNo}-DN`,
        title: '送货单（Delivery Note）',
        issuedAt: new Date(),
        issuedBy,
        verified: true,
      },
      {
        docType: 'PACKING_LIST',
        docNo: `${shipment.shipmentNo}-PL`,
        title: '装箱单（Packing List）',
        issuedAt: new Date(),
        issuedBy,
        verified: true,
      },
    );

    // MinIO 仅作为可选归档；下载接口始终按需生成 PDF，不依赖对象存储可用性。
    for (const doc of documents) {
      try {
        const generated = await this.pdfService.generate(
          doc.docType,
          {
            shipment: { ...shipment, cocNo, releaseStatus: 'RELEASED' },
            inspections: check.inspections,
            faiReports: check.faiReports,
            materialCertificates: check.materialCertificates,
            ncrs: check.ncrs,
            items: check.items,
          },
          { docNo: doc.docNo, issuedBy, remarks: dto.remarks, issuedAt: doc.issuedAt },
        );
        doc.fileName = generated.fileName;
        const obj = await this.storageService.upload(
          generated.buffer,
          generated.fileName,
          'application/pdf',
          'shipments',
        );
        doc.storageKey = obj.key;
      } catch (err) {
        this.logger.warn(
          `文档 PDF 归档跳过（shipment=${shipment.id}, docType=${doc.docType}, docNo=${doc.docNo}）: ${(err as Error).message}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.update({
        where: { id },
        data: {
          releaseStatus: 'RELEASED',
          releasedBy: userId,
          releasedAt: new Date(),
          cocNo,
          authorizedRep: issuedBy,
          releaseRemarks: dto.remarks,
        },
      });
      for (const doc of documents) {
        await tx.shipmentDocument.create({
          data: { shipmentId: id, ...doc },
        });
      }
    });

    await this.auditService.log(
      userId,
      'RELEASE_SHIPMENT',
      'Shipment',
      id,
      { releaseStatus: shipment.releaseStatus },
      { releaseStatus: 'RELEASED', cocNo, authorizedRep: issuedBy, documents: documents.length },
      null,
      { signedBy: username, signedAt },
    );

    return this.getReleaseCheck(id);
  }

  async findDocuments(shipmentId: string) {
    const check = await this.getReleaseCheck(shipmentId);
    return check.downloadableDocuments;
  }

  /** 新增发货明细：登记成品批次号/序列号，关联完工工单 */
  async addShipmentItem(shipmentId: string, dto: CreateShipmentItemDto, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    if (!SHIPMENT_PENDING_STATUSES.includes(shipment.status)) {
      throw new BadRequestException('已发货或已签收的发货单不能新增明细');
    }
    if (shipment.releaseStatus === 'RELEASED') {
      throw new BadRequestException('发货单已放行，不能修改明细；如需调整请新建发货单');
    }

    const lotNo = (dto.lotNo || '').trim();
    const serialNo = (dto.serialNo || '').trim();
    const packageNo = (dto.packageNo || '').trim();
    if (!lotNo && !serialNo) {
      throw new BadRequestException('必须填写成品批次号或序列号');
    }
    const qty = Number(dto.quantity);
    if (!qty || qty <= 0) {
      throw new BadRequestException('发货数量必须大于 0');
    }

    let productId = dto.productId;
    let workOrderNo: string | undefined;
    let serializedProduct = false;
    if (dto.workOrderId) {
      const workOrder = await this.prisma.workOrder.findUnique({
        where: { id: dto.workOrderId },
        include: { product: true },
      });
      if (!workOrder) {
        throw new NotFoundException('工单不存在');
      }
      if (workOrder.salesOrderId !== shipment.salesOrderId) {
        throw new BadRequestException('所选工单不属于该发货单的销售订单');
      }
      if (workOrder.status !== 'COMPLETED') {
        throw new BadRequestException(`工单 ${workOrder.workOrderNo} 尚未完工，不能登记发货`);
      }
      const shipped = await this.prisma.shipmentItem.aggregate({
        where: { workOrderId: dto.workOrderId },
        _sum: { quantity: true },
      });
      const shippedQty = Number(shipped._sum.quantity || 0);
      const goodQty = workOrder.goodQty.toNumber();
      if (goodQty > 0 && shippedQty + qty > goodQty + 1e-6) {
        throw new BadRequestException(
          `发运数量超出工单合格数量：工单 ${workOrder.workOrderNo} 合格 ${goodQty}，已登记 ${shippedQty}`,
        );
      }
      productId = productId || workOrder.productId;
      workOrderNo = workOrder.workOrderNo;
      serializedProduct = Boolean(workOrder.product?.isSerialized);
    }

    // 序列号绑定：序列化产品必须绑定已完工的单件
    let linkedUnitId: string | null = null;
    if (serialNo) {
      const unit = await this.prisma.productUnit.findUnique({ where: { serialNo } });
      if (!unit) {
        if (serializedProduct) {
          throw new BadRequestException(`序列号 ${serialNo} 不存在，无法绑定单件产品`);
        }
      } else {
        if (unit.status === 'SCRAPPED') {
          throw new BadRequestException(`序列号 ${serialNo} 已报废，不可发货`);
        }
        if (unit.shipmentItemId) {
          throw new BadRequestException(`序列号 ${serialNo} 已在其他发货明细中登记`);
        }
        if (dto.workOrderId && unit.workOrderId && unit.workOrderId !== dto.workOrderId) {
          throw new BadRequestException(`序列号 ${serialNo} 不属于所选工单`);
        }
        if (qty !== 1) {
          throw new BadRequestException('按序列号发货时数量必须为 1');
        }
        productId = productId || unit.productId;
        linkedUnitId = unit.id;
      }
    }

    const item = await this.prisma.shipmentItem.create({
      data: {
        shipmentId,
        workOrderId: dto.workOrderId || null,
        productId,
        lotNo: lotNo || null,
        serialNo: serialNo || null,
        packageNo: packageNo || null,
        quantity: qty,
        remarks: (dto.remarks || '').trim() || undefined,
      },
      include: { workOrder: { include: { product: true } } },
    });

    if (linkedUnitId) {
      await this.prisma.productUnit.update({
        where: { id: linkedUnitId },
        data: { shipmentItemId: item.id, shipmentId },
      });
    }

    await this.auditService.log(
      userId,
      'ADD_SHIPMENT_ITEM',
      'ShipmentItem',
      item.id,
      null,
      { shipmentId, workOrderNo, lotNo, serialNo, quantity: qty },
    );

    return item;
  }

  /** 删除发货明细（仅待发货状态） */
  async deleteShipmentItem(itemId: string, userId: string) {
    const item = await this.prisma.shipmentItem.findUnique({
      where: { id: itemId },
      include: { shipment: true },
    });
    if (!item) {
      throw new NotFoundException('发货明细不存在');
    }
    if (!SHIPMENT_PENDING_STATUSES.includes(item.shipment.status)) {
      throw new BadRequestException('已发货或已签收的发货单不能删除明细');
    }
    if (item.shipment.releaseStatus === 'RELEASED') {
      throw new BadRequestException('发货单已放行，不能删除明细；如需调整请新建发货单');
    }

    await this.prisma.productUnit.updateMany({
      where: { shipmentItemId: itemId },
      data: { shipmentItemId: null, shipmentId: null },
    });
    await this.prisma.shipmentItem.delete({ where: { id: itemId } });

    await this.auditService.log(
      userId,
      'DELETE_SHIPMENT_ITEM',
      'ShipmentItem',
      itemId,
      { shipmentId: item.shipmentId, lotNo: item.lotNo, serialNo: item.serialNo, quantity: item.quantity },
      null,
    );

    return { success: true };
  }

  async deleteShipment(id: string, userId: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }

    if (shipment.status !== SHIPMENT_STATUS.READY) {
      throw new Error('只能删除待发货状态的发货单');
    }

    await this.prisma.shipment.delete({ where: { id } });

    await this.auditService.log(
      userId,
      'DELETE_SHIPMENT',
      'Shipment',
      id,
      { shipmentNo: shipment.shipmentNo },
      null,
    );

    return { success: true };
  }

  /** 可下载目录：标准送货/装箱单始终可生成，CoC 仅在放行后提供。 */
  private getDownloadableDocuments(
    shipment: any,
    evidence: { inspections: any[]; faiReports: any[]; materialCertificates: any[]; ncrs: any[] } = {
      inspections: [],
      faiReports: [],
      materialCertificates: [],
      ncrs: [],
    },
  ) {
    const result: any[] = [
      {
        docType: 'DELIVERY_NOTE',
        docNo: `${shipment.shipmentNo}-DN`,
        title: '送货单 / Delivery Note',
        verified: shipment.releaseStatus === 'RELEASED',
        available: true,
      },
      {
        docType: 'PACKING_LIST',
        docNo: `${shipment.shipmentNo}-PL`,
        title: '装箱单 / Packing List',
        verified: shipment.releaseStatus === 'RELEASED',
        available: true,
      },
    ];
    if (shipment.releaseStatus === 'RELEASED') {
      result.push({
        docType: 'COC',
        docNo: shipment.cocNo || `${shipment.shipmentNo}-COC`,
        title: '产品合格证明 / CoC',
        issuedAt: shipment.releasedAt,
        issuedBy: shipment.authorizedRep,
        verified: true,
        available: true,
      });
    }

    const addEvidence = (type: ShipmentDocType, rows: any[], title: (row: any) => string, include = (_row: any) => true) => {
      for (const row of rows) {
        if (!include(row)) continue;
        const docNo = this.documentNumber(row, type);
        const archived = (shipment.documents || []).find(
          (doc: any) => doc.docType === type && doc.docNo === docNo,
        );
        result.push({
          id: archived?.id || `${type}-${row.id || docNo}`,
          docType: type,
          docNo,
          title: title(row),
          issuedAt: archived?.issuedAt || row.inspectedAt || row.approvedAt || row.issuedAt || row.closedAt || row.createdAt,
          issuedBy: archived?.issuedBy || row.inspectorId || row.approvedById || row.issuer || row.closedBy,
          verified: archived?.verified ?? row.verified ?? true,
          storageKey: archived?.storageKey || null,
          fileName: archived?.fileName || null,
          available: true,
        });
      }
    };
    addEvidence('INSPECTION_REPORT', evidence.inspections, (row) => `${row.inspectionType} 检验报告（${row.result}）`);
    addEvidence('FAI_REPORT', evidence.faiReports, () => '首件检验报告 / AS9102 style');
    addEvidence('MATERIAL_CERT', evidence.materialCertificates, (row) => `${row.certType} · 批次 ${row.lotNo}`);
    addEvidence('NCR', evidence.ncrs, (row) => `不合格品处置 · ${row.disposition || row.status}`);
    return result;
  }

  private deliverableEvidence(check: any) {
    return {
      inspections: (check.inspections || []).filter((row: any) => ['PASSED', 'WAIVED'].includes(row.result)),
      faiReports: (check.faiReports || []).filter((row: any) => row.status === 'APPROVED'),
      materialCertificates: check.materialCertificates || [],
      ncrs: (check.ncrs || []).filter((row: any) => row.status === 'CLOSED'),
    };
  }

  /** 实时生成并下载交付 PDF；MinIO 仅用于可选归档，不是下载的前置条件。 */
  async downloadDocument(
    shipmentId: string,
    docType: string,
    docNo: string | undefined,
    userId: string,
    stampRequested = false,
    origin?: string,
  ) {
    if (!this.pdfService.isSupported(docType)) {
      throw new BadRequestException(`不支持的交付文件类型：${docType}`);
    }
    const shipment = await this.findShipment(shipmentId);
    const check = await this.getReleaseCheck(shipmentId);
    const evidence = this.deliverableEvidence(check);
    const isStandard = ['DELIVERY_NOTE', 'PACKING_LIST', 'COC'].includes(docType);
    let qualityRows: any[] = [];

    if (docType === 'COC' && shipment.releaseStatus !== 'RELEASED') {
      throw new BadRequestException('产品尚未放行，CoC 尚不可下载；可先下载送货单和装箱单草稿');
    }
    if (!isStandard) {
      qualityRows = {
        INSPECTION_REPORT: evidence.inspections,
        FAI_REPORT: evidence.faiReports,
        MATERIAL_CERT: evidence.materialCertificates,
        NCR: evidence.ncrs,
      }[docType] || [];
      if (!qualityRows.length) {
        throw new NotFoundException(`发货单 ${shipment.shipmentNo} 没有可导出的 ${docType} 记录`);
      }
      if (docNo && !qualityRows.some((row) => this.documentNumber(row, docType) === docNo)) {
        throw new NotFoundException(`文件编号 ${docNo} 不属于该发货单或尚未批准/关闭`);
      }
      if (!docNo && qualityRows.length > 1) {
        throw new BadRequestException(`该发货单有多份 ${docType} 记录，请通过 docNo 指定要下载的文件编号`);
      }
    }

    // 单条质量记录可省略 docNo；多条时必须显式选择，避免汇总内容误用第一条归档编号。
    const selectedDocNo = isStandard
      ? undefined
      : docNo || this.documentNumber(qualityRows[0], docType);
    const archived = selectedDocNo
      ? shipment.documents.find((doc) => doc.docType === docType && doc.docNo === selectedDocNo)
      : shipment.documents.find((doc) => doc.docType === docType);
    const company = await this.companyService.getBranding();
    const verificationNo = this.verificationService.createVerificationNo();
    const verifyUrl = this.buildVerificationUrl(company?.verifyBaseUrl, verificationNo, origin);
    const generated = await this.pdfService.generate(
      docType,
      {
        shipment,
        ...evidence,
        items: shipment.items,
      },
      {
        docNo: selectedDocNo || archived?.docNo || undefined,
        issuedBy: archived?.issuedBy || shipment.authorizedRep || undefined,
        remarks: shipment.releaseRemarks || undefined,
        issuedAt: archived?.issuedAt || shipment.releasedAt || undefined,
        company,
        verification: { verificationNo, verifyUrl },
        stamp: stampRequested,
      },
    );

    // 先持久化最终 PDF 的哈希，再向客户端返回文件；保存失败时不产生“可下载但无法验真”的副本。
    const { pdfSha256 } = await this.verificationService.issue({
      verificationNo,
      shipmentId,
      shipmentNo: shipment.shipmentNo,
      docType,
      docNo: generated.docNo,
      fileName: generated.fileName,
      pdfBuffer: generated.buffer,
      issuedBy: userId,
      stampApplied: generated.stampApplied,
      documentStatus: shipment.releaseStatus === 'RELEASED' ? 'RELEASED' : 'DRAFT',
    });

    await this.auditService.log(
      userId,
      'DOWNLOAD_SHIPMENT_PDF',
      'Shipment',
      shipmentId,
      null,
      {
        docType,
        docNo: generated.docNo,
        fileName: generated.fileName,
        verificationNo,
        pdfSha256,
        stampApplied: generated.stampApplied,
      },
    );

    return { ...generated, shipment, verificationNo, pdfSha256, verifyUrl };
  }

  private buildVerificationUrl(configuredBase: string | null | undefined, verificationNo: string, origin?: string): string {
    let base = String(configuredBase || '').trim().replace(/\/+$/, '');
    if (!base) base = String(process.env.FRONTEND_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!base && process.env.NODE_ENV !== 'production') {
      const candidate = String(origin || '').trim().replace(/\/+$/, '');
      if (/^https?:\/\/[^\s/]+$/i.test(candidate)) base = candidate;
    }
    if (!base) {
      if (process.env.NODE_ENV === 'production') {
        throw new BadRequestException('生产环境未配置公开验真地址，请先在公司资料中设置 HTTPS 验真 URL，或配置 FRONTEND_BASE_URL');
      }
      base = 'http://localhost:5173';
    }
    // 管理员可配置站点根地址、/verify 或完整副本链接，避免重复拼接。
    let verifyBase = `${base}/verify`;
    if (/\/verify$/.test(base)) {
      verifyBase = base;
    } else if (/\/verify\/[^/]+$/.test(base)) {
      verifyBase = base.replace(/\/[^/]+$/, '');
    }
    return `${verifyBase}/${encodeURIComponent(verificationNo)}`;
  }

  private documentNumber(row: any, docType: string): string {
    if (docType === 'INSPECTION_REPORT') return row.inspectionNo;
    if (docType === 'FAI_REPORT') return row.faiNo;
    if (docType === 'MATERIAL_CERT') return row.certNo;
    if (docType === 'NCR') return row.ncrNo;
    return row.docNo;
  }
}
