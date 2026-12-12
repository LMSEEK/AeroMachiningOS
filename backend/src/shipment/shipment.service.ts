import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { QualityGateService } from '../common/services/quality-gate.service';
import { SignatureService } from '../common/services/signature.service';
import { StorageService } from '../storage/storage.service';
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
        salesOrder: { include: { customer: true } },
        items: {
          include: { workOrder: { include: { product: true } }, units: true },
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

    const oldValue = {
      status: shipment.status,
      logisticsNo: shipment.logisticsNo,
    };

    const data: any = { ...dto };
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
      dto,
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
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.nonconformance.findMany({
          where: { workOrderId: { in: workOrderIds } },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.faiReport.findMany({
          where: { workOrderId: { in: workOrderIds } },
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

    const certMap = new Map<string, any>();
    for (const consumption of lotConsumptions) {
      for (const cert of consumption.materialLot?.certificates || []) {
        certMap.set(cert.id, {
          ...cert,
          lotNo: consumption.materialLot.lotNo,
          materialCode: consumption.materialLot.material?.code,
          materialName: consumption.materialLot.material?.name,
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
      },
      blockers,
      items: shipment.items,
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
      docType: string;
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
        issuedBy: fai.approvedBy || fai.preparedBy || undefined,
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

    // ── MinIO 随货：为 CoC 动态生成 Markdown 并上传 ──────────────
    const cocDoc = documents.find(d => d.docType === 'COC');
    if (cocDoc) {
      try {
        const md = this.buildCocMarkdown(
          shipment,
          cocNo,
          issuedBy,
          dto.remarks,
          check.inspections,
          check.faiReports,
          check.materialCertificates,
          check.ncrs,
        );
        const obj = await this.storageService.upload(
          Buffer.from(md, 'utf-8'),
          `COC-${cocNo}.md`,
          'text/markdown',
          'shipments',
        );
        cocDoc.storageKey = obj.key;
        cocDoc.fileName = obj.key.split('/').pop() || `COC-${cocNo}.md`;
      } catch (err) {
        // MinIO 未配置或上传失败不阻断放行，仅记录日志
        this.logger.warn(
          `CoC MinIO 上传跳过（shipment=${shipment.id}，coc=${cocNo}）: ${(err as Error).message}`,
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
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
    if (!shipment) {
      throw new NotFoundException('发货单不存在');
    }
    return this.prisma.shipmentDocument.findMany({
      where: { shipmentId },
      orderBy: { createdAt: 'asc' },
    });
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

  /**
   * 动态生成 CoC Markdown 报告 — 汇总已放行的检验/FAI/材料证书/关闭 NCR
   * 打包到 MinIO 随货交付。
   */
  private buildCocMarkdown(
    shipment: any,
    cocNo: string,
    issuedBy: string,
    remarks?: string,
    inspections: any[] = [],
    faiReports: any[] = [],
    materialCertificates: any[] = [],
    ncrs: any[] = [],
  ): string {
    const cust = shipment.salesOrder?.customer?.name || '未登记';
    const so = shipment.salesOrder?.orderNo || '-';
    const now = new Date();
    const fmt = (d: any) => (d ? new Date(d).toISOString().slice(0, 10) : '-');

    const md: string[] = [];
    md.push(`# 产品合格证明（Certificate of Conformity）`);
    md.push('');
    md.push(`**CoC 编号:** ${cocNo}`);
    md.push(`**发货单号:** ${shipment.shipmentNo}`);
    md.push(`**销售订单:** ${so}`);
    md.push(`**客户:** ${cust}`);
    md.push(`**发行日期:** ${fmt(now)}`);
    md.push(`**授权放行代表:** ${issuedBy}`);
    md.push('');
    if (remarks) {
      md.push(`> ${remarks}`);
      md.push('');
    }

    md.push('## 交付声明');
    md.push('本证明所附产品符合订单要求的规格与质量标准，已通过公司内部质量体系（AS9100 / NADCAP）规定的全部必检项目。');
    md.push('');

    md.push('## 终检结果');
    if (inspections.length === 0) {
      md.push('_无_');
    } else {
      md.push('| 检验单号 | 类型 | 结果 | 日期 |');
      md.push('|----------|------|------|------|');
      for (const i of inspections) {
        md.push(`| ${i.inspectionNo} | ${i.inspectionType} | **${i.result}** | ${fmt(i.inspectedAt)} |`);
      }
    }
    md.push('');

    md.push('## 首件检验（FAI）');
    if (faiReports.length === 0) {
      md.push('_无_');
    } else {
      md.push('| FAI 编号 | 状态 | 批准日期 |');
      md.push('|----------|------|----------|');
      for (const f of faiReports) {
        md.push(`| ${f.faiNo} | ${f.status} | ${fmt(f.approvedAt)} |`);
      }
    }
    md.push('');

    md.push('## 材料证书');
    if (materialCertificates.length === 0) {
      md.push('_无_');
    } else {
      md.push('| 证书编号 | 类型 | 批次号 | 发行方 | 已验证 |');
      md.push('|----------|------|--------|--------|--------|');
      for (const c of materialCertificates) {
        md.push(`| ${c.certNo} | ${c.certType} | ${c.lotNo} | ${c.issuer || '-'} | ${c.verified ? '✅' : '❌'} |`);
      }
    }
    md.push('');

    md.push('## 关闭的不合格品（NCR）');
    if (ncrs.length === 0) {
      md.push('_无_');
    } else {
      md.push('| NCR 编号 | 处置方式 | 关闭日期 |');
      md.push('|----------|----------|----------|');
      for (const n of ncrs) {
        md.push(`| ${n.ncrNo} | ${n.disposition || '-'} | ${fmt(n.closedAt)} |`);
      }
    }
    md.push('');
    md.push('---');
    md.push(`*本文件由 AeroMachiningOS 系统自动生成，作为交付文件包的一部分随货发出。*`);
    return md.join('\n');
  }
}
