import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { SupplierApprovalService } from '../common/services/supplier-approval.service';
import { IqcService } from '../quality/iqc.service';
import { SOURCE_TYPES, CERT_TYPES } from '../quality/coc.service';

export interface CreatePurchaseOrderDto {
  supplierId: string;
  requiredDate?: string;
  /** 采购类型：PRODUCTION量产/RND研发/TEMPORARY临时/EMERGENCY紧急 */
  procurementType?: string;
  /** 航空采购：质量要求（IQC标准/检验特性/CoC要求） */
  qualityReq?: string;
  /** 航空采购：包装运输要求（防震/防潮/温度控制） */
  packingReq?: string;
  /** 航空采购：是否要求炉批号/材质证明，默认 true */
  heatNoRequired?: boolean;
  /** 航空采购：付款条件（NET30/NET60） */
  paymentTerms?: string;
  /** 航空采购：币种，默认 CNY */
  currency?: string;
  /** 来源：MRP缺料生成 / 手工创建 */
  sourceType?: string;
  /** 来源引用：MRP运算ID/工单号 */
  sourceRef?: string;
  /** 到货方式：SELF_PICKUP/EXPRESS/LOGISTICS/AIR */
  shipMethod?: string;
  /** 到货地址 */
  shippingAddress?: string;
  /** 附加要求/备注 */
  remarks?: string;
}

export interface CreatePurchaseOrderItemDto {
  purchaseOrderId: string;
  materialId: string;
  quantity: number;
  unitPrice: number;
}

export interface UpdatePurchaseOrderDto {
  requiredDate?: string;
  status?: string;
}

export interface ReceivePurchaseOrderItemDto {
  itemId: string;
  receivedQty: number;
  /** 航空件炉批号，收货入库时写入批次 */
  heatNo?: string;
  /** 库位，默认 DEFAULT */
  location?: string;
  /** 来源：ORIGINAL_MANUFACTURER / AUTHORIZED_DISTRIBUTOR / INDEPENDENT_DISTRIBUTOR / BROKER */
  sourceType?: string;
  /** 原厂批号 */
  oemLotNo?: string;
  countryOfOrigin?: string;
  dfarsApplicable?: boolean;
  /** 合格证明编号，要求 CoC 的物料必填 */
  cocNo?: string;
  cocIssuer?: string;
  cocType?: string;
  cocIssuedAt?: string;
}

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly supplierApprovalService: SupplierApprovalService,
    private readonly iqcService: IqcService,
  ) {}

  async createPurchaseOrder(dto: CreatePurchaseOrderDto, userId: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplierId } });
    if (!supplier) {
      throw new NotFoundException('供应商不存在');
    }
    // 量产采购必须用已批准供应商；研发/临时/紧急允许 PENDING_APPROVAL/TEMPORARY
    const procurementType = dto.procurementType || 'PRODUCTION';
    if (procurementType === 'PRODUCTION' && supplier.status !== 'ACTIVE') {
      throw new BadRequestException(`量产采购必须选择已批准供应商，当前供应商状态: ${supplier.status}`);
    }

    const poNo = await this.numberingService.generatePoNo();

    const purchaseOrder = await this.prisma.purchaseOrder.create({
      data: {
        poNo,
        supplierId: dto.supplierId,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : null,
        status: 'CREATED',
        procurementType,
        qualityReq: dto.qualityReq ?? null,
        packingReq: dto.packingReq ?? null,
        heatNoRequired: dto.heatNoRequired ?? true,
        paymentTerms: dto.paymentTerms ?? null,
        currency: dto.currency ?? 'CNY',
        sourceType: dto.sourceType ?? 'MANUAL',
        sourceRef: dto.sourceRef ?? null,
        orderDate: new Date(),
        shipMethod: dto.shipMethod ?? null,
        shippingAddress: dto.shippingAddress ?? null,
        remarks: dto.remarks ?? null,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_PURCHASE_ORDER',
      'PurchaseOrder',
      purchaseOrder.id,
      null,
      { poNo, ...dto },
    );

    return purchaseOrder;
  }

  async findPurchaseOrders(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.purchaseOrder.findMany({
      where,
      include: { supplier: true, items: { include: { material: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPurchaseOrder(id: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { material: true } } },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    return purchaseOrder;
  }

  async findByPoNo(poNo: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { poNo },
      include: { supplier: true, items: { include: { material: true } } },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    return purchaseOrder;
  }

  async addPurchaseOrderItem(dto: CreatePurchaseOrderItemDto, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id: dto.purchaseOrderId } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) {
      throw new NotFoundException('物料不存在');
    }

    const item = await this.prisma.purchaseOrderItem.create({
      data: dto,
    });

    await this.auditService.log(
      userId,
      'ADD_PURCHASE_ORDER_ITEM',
      'PurchaseOrderItem',
      item.id,
      null,
      dto,
    );

    return item;
  }

  async updatePurchaseOrder(id: string, dto: UpdatePurchaseOrderDto, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }

    const oldValue = {
      requiredDate: purchaseOrder.requiredDate,
      status: purchaseOrder.status,
    };

    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        ...dto,
        requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : undefined,
      },
    });

    await this.auditService.log(
      userId,
      'UPDATE_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      oldValue,
      dto,
    );

    return updated;
  }

  /** 审批金额阈值（元）：低于 LOW 自动通过；LOW~HIGH 主管审批；高于 HIGH 总经理审批 */
  static readonly APPROVAL_LOW_THRESHOLD = 5000;
  static readonly APPROVAL_HIGH_THRESHOLD = 50000;

  /** 计算采购单总金额（Σ 数量×单价，未税） */
  private async calcPurchaseOrderTotal(id: string): Promise<number> {
    const items = await this.prisma.purchaseOrderItem.findMany({
      where: { purchaseOrderId: id },
      select: { quantity: true, unitPrice: true },
    });
    return Number(
      items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unitPrice), 0).toFixed(2),
    );
  }

  /**
   * 提交采购订单：按金额分级路由
   * - total < 5,000：自动 APPROVED（小额免审）
   * - 5,000 ≤ total < 50,000：SUBMITTED（待主管审批）
   * - total ≥ 50,000：HIGH_VALUE_PENDING（待总经理审批）
   */
  async submitPurchaseOrder(id: string, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    if (!['CREATED', 'REJECTED'].includes(purchaseOrder.status)) {
      throw new BadRequestException(`当前状态 ${purchaseOrder.status} 不可提交`);
    }

    const totalAmount = await this.calcPurchaseOrderTotal(id);
    if (totalAmount <= 0) {
      throw new BadRequestException('采购订单无有效金额，请先添加明细');
    }

    let nextStatus: string;
    let approvalLevel: string;
    if (totalAmount < ProcurementService.APPROVAL_LOW_THRESHOLD) {
      nextStatus = 'APPROVED';
      approvalLevel = 'AUTO_APPROVED';
    } else if (totalAmount < ProcurementService.APPROVAL_HIGH_THRESHOLD) {
      nextStatus = 'SUBMITTED';
      approvalLevel = 'SUPERVISOR';
    } else {
      nextStatus = 'HIGH_VALUE_PENDING';
      approvalLevel = 'GENERAL_MANAGER';
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: nextStatus },
    });

    await this.auditService.log(
      userId,
      'SUBMIT_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status, totalAmount },
      { status: nextStatus, approvalLevel, totalAmount },
    );

    const detail = await this.findPurchaseOrder(id);
    return { ...detail, totalAmount, approvalLevel };
  }

  /** 驳回采购订单：SUBMITTED / HIGH_VALUE_PENDING → REJECTED，可修改后重新提交 */
  async rejectPurchaseOrder(id: string, userId: string, reason?: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    if (!['SUBMITTED', 'HIGH_VALUE_PENDING'].includes(purchaseOrder.status)) {
      throw new BadRequestException(`当前状态 ${purchaseOrder.status} 不可驳回`);
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'REJECTED' },
    });

    await this.auditService.log(
      userId,
      'REJECT_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status },
      { status: 'REJECTED', reason: reason || null },
    );

    return this.findPurchaseOrder(id);
  }

  /** 采购订单审批：SUBMITTED -> APPROVED，审批前校验供应商 ASL 覆盖全部物料类别 */
  async approvePurchaseOrder(id: string, userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: { include: { material: true } } },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    if (!['SUBMITTED', 'HIGH_VALUE_PENDING'].includes(purchaseOrder.status)) {
      throw new BadRequestException(`当前状态 ${purchaseOrder.status} 不可审批`);
    }
    if (purchaseOrder.items.length === 0) {
      throw new BadRequestException('采购订单没有明细，不可审批');
    }

    const materialTypes = [...new Set(purchaseOrder.items.map((item) => item.material.materialType))];
    for (const materialType of materialTypes) {
      await this.supplierApprovalService.assertMaterialApproved(
        purchaseOrder.supplierId,
        materialType,
      );
    }

    await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    await this.auditService.log(
      userId,
      'APPROVE_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status },
      { status: 'APPROVED' },
    );

    return this.findPurchaseOrder(id);
  }

  /**
   * 采购收货：按明细数量自动生成物料批次（含炉批号）并写入库存流水，
   * 支持部分收货；全部收齐后采购单状态置为 RECEIVED。
   */
  async receivePurchaseOrder(id: string, items: ReceivePurchaseOrderItemDto[], userId: string) {
    const purchaseOrder = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { material: true } } },
    });
    if (!purchaseOrder) {
      throw new NotFoundException('采购订单不存在');
    }
    if (!['SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED'].includes(purchaseOrder.status)) {
      throw new BadRequestException('仅已提交、已审批或部分收货的采购订单可以收货');
    }
    if (!items || items.length === 0) {
      throw new BadRequestException('请至少填写一条收货明细');
    }

    // ASL 门禁：收货时再次校验供应商批准仍然有效（防止审批后批准过期）
    const materialTypes = [...new Set(purchaseOrder.items.map((item) => item.material.materialType))];
    for (const materialType of materialTypes) {
      await this.supplierApprovalService.assertMaterialApproved(
        purchaseOrder.supplierId,
        materialType,
      );
    }

    // 先校验全部明细，避免部分写入
    const verified: {
      poItem: (typeof purchaseOrder.items)[number];
      receivedQty: number;
      heatNo?: string;
      location: string;
      iqcRequired: boolean;
      plan: any;
      checklist: string[];
      inspectionNo?: string;
      sourceType?: string;
      oemLotNo?: string;
      countryOfOrigin?: string;
      dfarsApplicable: boolean;
      cocNo?: string;
      cocIssuer?: string;
      cocType?: string;
      cocIssuedAt?: string;
    }[] = [];
    for (const item of items) {
      const poItem = purchaseOrder.items.find((i) => i.id === item.itemId);
      if (!poItem) {
        throw new NotFoundException(`采购订单行项不存在: ${item.itemId}`);
      }
      const receivedQty = Number(item.receivedQty);
      if (!receivedQty || receivedQty <= 0) {
        throw new BadRequestException('收货数量必须大于 0');
      }
      const remaining = Number(poItem.quantity) - Number(poItem.receivedQty);
      if (receivedQty > remaining + 1e-6) {
        throw new BadRequestException(
          `${poItem.material.code} 收货数量超出未收数量，剩余 ${remaining}`,
        );
      }
      const sourceType = item.sourceType ? String(item.sourceType).toUpperCase() : undefined;
      if (sourceType && !SOURCE_TYPES.includes(sourceType)) {
        throw new BadRequestException(
          `${poItem.material.code} 来源类型无效，仅支持原厂/授权分销/独立分销/经纪商`,
        );
      }
      const cocNo = item.cocNo?.trim() || undefined;
      if (poItem.material.cocRequired && !cocNo) {
        throw new BadRequestException(
          `${poItem.material.code} 要求合格证明（CoC），收货时必须填写 CoC 证书编号`,
        );
      }
      const cocType = item.cocType ? String(item.cocType).toUpperCase() : undefined;
      if (cocType && !CERT_TYPES.includes(cocType)) {
        throw new BadRequestException('证书类型仅支持 COC / COA / TEST_REPORT');
      }
      verified.push({
        poItem,
        receivedQty,
        heatNo: item.heatNo,
        location: item.location || 'DEFAULT',
        iqcRequired: true,
        plan: null,
        checklist: [],
        sourceType,
        oemLotNo: item.oemLotNo?.trim() || undefined,
        countryOfOrigin: item.countryOfOrigin?.trim() || undefined,
        dfarsApplicable: !!item.dfarsApplicable,
        cocNo,
        cocIssuer: item.cocIssuer?.trim() || undefined,
        cocType,
        cocIssuedAt: item.cocIssuedAt,
      });
    }

    // 按物料/供应商检验方案判定是否需来料检验；要求 CoC 的物料强制走 IQC 放行
    for (const line of verified) {
      const plan = await this.iqcService.resolvePlan(line.poItem.materialId, purchaseOrder.supplierId);
      line.plan = plan;
      line.iqcRequired = line.poItem.material.cocRequired
        ? true
        : plan
          ? plan.iqcRequired
          : line.poItem.material.iqcRequired;
      line.checklist = (plan?.checklist || '')
        .split(/\r?\n/)
        .map((text) => text.trim())
        .filter(Boolean);
    }

    // 单号在事务外预生成并偏移，避免事务内计数未提交导致重复
    const lotNos: string[] = [];
    const txnNos: string[] = [];
    for (let idx = 0; idx < verified.length; idx++) {
      lotNos.push(
        await this.numberingService.generateLotNo(
          verified[idx].poItem.material.code,
          purchaseOrder.supplier.code,
          idx,
        ),
      );
      txnNos.push(await this.numberingService.generateTransactionNo('IN', idx));
    }

    // 待检批次的 IQC 检验单号（计数器原子递增，事务外预生成）
    for (const line of verified) {
      if (line.iqcRequired) {
        line.inspectionNo = await this.numberingService.generateInspectionNo();
      }
    }

    // 应付账款：按本次实收金额累计（13% 税），同一采购单一条应付，部分收货可累加
    const receivedAmount = Number(
      verified.reduce((sum, v) => sum + v.receivedQty * Number(v.poItem.unitPrice), 0).toFixed(2),
    );
    const receivedTax = Number((receivedAmount * 0.13).toFixed(2));
    const receivedTotal = Number((receivedAmount + receivedTax).toFixed(2));
    const existingPayable = await this.prisma.payable.findUnique({
      where: { purchaseOrderId: id },
    });
    const payableNo = existingPayable ? null : await this.numberingService.generatePayableNo();

    const result = await this.prisma.$transaction(async (tx) => {
      const createdLots = [];
      for (let idx = 0; idx < verified.length; idx++) {
        const {
          poItem,
          receivedQty,
          heatNo,
          location,
          iqcRequired,
          plan,
          checklist,
          inspectionNo,
          sourceType,
          oemLotNo,
          countryOfOrigin,
          dfarsApplicable,
          cocNo,
          cocIssuer,
          cocType,
          cocIssuedAt,
        } = verified[idx];

        await tx.purchaseOrderItem.update({
          where: { id: poItem.id },
          data: { receivedQty: { increment: receivedQty } },
        });

        const lot = await tx.materialLot.create({
          data: {
            lotNo: lotNos[idx],
            materialId: poItem.materialId,
            quantity: receivedQty,
            unit: poItem.material.unit,
            location,
            status: iqcRequired ? 'PENDING' : 'INSTOCK',
            heatNo: heatNo || null,
            purchaseOrderId: id,
            purchaseOrderItemId: poItem.id,
            iqcRequired,
            iqcStatus: iqcRequired ? 'PENDING' : null,
            sourceType: sourceType || null,
            oemLotNo: oemLotNo || null,
            countryOfOrigin: countryOfOrigin || null,
            dfarsApplicable,
            cocNo: cocNo || null,
            certificates: cocNo
              ? {
                  create: {
                    certType: cocType || 'COC',
                    certNo: cocNo,
                    issuer: cocIssuer || null,
                    issuedAt: cocIssuedAt ? new Date(cocIssuedAt) : null,
                  },
                }
              : undefined,
          },
        });

        if (iqcRequired) {
          const record = await tx.inspectionRecord.create({
            data: {
              inspectionNo: inspectionNo as string,
              sourceType: 'IQC',
              sourceId: id,
              inspectionType: 'IQC',
              inspectorId: userId,
              result: 'PENDING',
              materialLotId: lot.id,
              purchaseOrderId: id,
              supplierId: purchaseOrder.supplierId,
              iqcSamplingPlan: plan?.samplingPlan || null,
              remarks: `采购收货待检 ${purchaseOrder.poNo}`,
              iqcItems: checklist.length
                ? {
                    create: checklist.map((itemName) => ({ itemName })),
                  }
                : undefined,
            },
          });
          await tx.materialLot.update({
            where: { id: lot.id },
            data: { iqcRecordId: record.id },
          });
          lot.iqcRecordId = record.id;
        }

        await tx.inventoryTransaction.create({
          data: {
            transactionNo: txnNos[idx],
            type: 'IN',
            materialLotId: lot.id,
            quantity: receivedQty,
            location,
            notes: `采购收货 ${purchaseOrder.poNo}${iqcRequired ? '（待检）' : ''}`,
          },
        });

        createdLots.push(lot);
      }

      // 依据收货后数量判定整体状态
      const freshItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: id },
      });
      const allReceived = freshItems.every(
        (i) => Number(i.receivedQty) >= Number(i.quantity) - 1e-6,
      );
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED' },
      });

      // 收发存联动：同步生成/累加应付账款
      if (existingPayable) {
        await tx.payable.update({
          where: { id: existingPayable.id },
          data: {
            amount: { increment: receivedAmount },
            taxAmount: { increment: receivedTax },
            totalAmount: { increment: receivedTotal },
            // 补收货导致应付增加时，已付清状态需回到部分付款以保留未付余额
            ...(existingPayable.status === 'PAID' ? { status: 'PARTIALLY_PAID' } : {}),
          },
        });
      } else {
        await tx.payable.create({
          data: {
            payableNo: payableNo as string,
            purchaseOrderId: id,
            supplierId: purchaseOrder.supplierId,
            amount: receivedAmount,
            taxAmount: receivedTax,
            totalAmount: receivedTotal,
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            status: 'UNPAID',
          },
        });
      }

      return createdLots;
    });

    await this.auditService.log(
      userId,
      'RECEIVE_PURCHASE_ORDER',
      'PurchaseOrder',
      id,
      { status: purchaseOrder.status },
      {
        receivedItems: items,
        createdLots: result.map((l) => ({
          lotNo: l.lotNo,
          quantity: l.quantity,
          heatNo: l.heatNo,
          status: l.status,
          iqcRequired: l.iqcRequired,
          sourceType: l.sourceType,
          countryOfOrigin: l.countryOfOrigin,
          dfarsApplicable: l.dfarsApplicable,
          cocNo: l.cocNo,
        })),
        iqcPendingCount: result.filter((l) => l.status === 'PENDING').length,
      },
    );

    await this.auditService.log(
      userId,
      'AUTO_GENERATE_PAYABLE',
      'Payable',
      id,
      null,
      {
        purchaseOrderNo: purchaseOrder.poNo,
        payableNo: payableNo || existingPayable?.payableNo,
        receivedAmount,
        receivedTax,
        receivedTotal,
      },
    );

    const purchaseOrderDetail = await this.findPurchaseOrder(id);
    const iqcLots = result
      .filter((lot) => lot.status === 'PENDING')
      .map((lot) => ({ lotNo: lot.lotNo, quantity: lot.quantity, iqcRecordId: lot.iqcRecordId }));
    return { ...purchaseOrderDetail, iqcLots };
  }

  /**
   * MRP 一键生成采购单：按供应商分组缺料物料，每个供应商生成一张 PO
   * 仅适用于量产采购（PRODUCTION），使用已批准供应商
   */
  async generateFromMrp(
    items: { materialId: string; quantity: number; unitPrice?: number; supplierId: string; requiredDate?: string }[],
    userId: string,
  ) {
    // 按供应商分组
    const grouped: Record<string, typeof items> = {};
    for (const item of items) {
      if (!grouped[item.supplierId]) grouped[item.supplierId] = [];
      grouped[item.supplierId].push(item);
    }

    const results = [];
    for (const [supplierId, supplierItems] of Object.entries(grouped)) {
      // 找到该组最早需求日
      const earliestDate = supplierItems
        .map((i) => i.requiredDate)
        .filter(Boolean)
        .sort()[0];

      const po = await this.createPurchaseOrder(
        {
          supplierId,
          requiredDate: earliestDate,
          procurementType: 'PRODUCTION',
          sourceType: 'MRP_SHORTAGE',
          sourceRef: `MRP-${new Date().toISOString().slice(0, 10)}`,
          currency: 'CNY',
          heatNoRequired: true,
        },
        userId,
      );

      // 创建明细
      for (const item of supplierItems) {
        await this.addPurchaseOrderItem({
          purchaseOrderId: po.id,
          materialId: item.materialId,
          quantity: item.quantity,
          unitPrice: item.unitPrice || 0,
        }, userId);
      }

      results.push({
        poId: po.id,
        poNo: po.poNo,
        supplierId,
        itemCount: supplierItems.length,
      });
    }

    return { generatedCount: results.length, orders: results };
  }
}