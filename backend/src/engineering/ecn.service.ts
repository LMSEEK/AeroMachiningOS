import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';

export interface CreateEcnDto {
  title: string;
  changeType?: string;
  productRevisionId?: string;
  routingId?: string;
  documentId?: string;
  description: string;
  reason?: string;
  impactAssessment?: string;
  remarks?: string;
}

export interface UpdateEcnDto {
  title?: string;
  changeType?: string;
  productRevisionId?: string;
  routingId?: string;
  documentId?: string;
  description?: string;
  reason?: string;
  impactAssessment?: string;
  remarks?: string;
}

export interface EcnItemDto {
  targetType?: string;
  targetName: string;
  oldValue?: string;
  newValue?: string;
  remarks?: string;
}

export interface ImplementEcnDto {
  effectiveAt?: string;
}

const CHANGE_TYPES = ['DESIGN', 'PROCESS', 'MATERIAL', 'DOCUMENT'];

/**
 * ECN 工程变更闭环：
 * 创建 → 提交评审 → 批准/驳回 → 实施（自动生成新版本/新路线）→ 关闭。
 */
@Injectable()
export class EcnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
  ) {}

  async create(dto: CreateEcnDto, userId: string) {
    const changeType = dto.changeType || 'DESIGN';
    if (!CHANGE_TYPES.includes(changeType)) {
      throw new BadRequestException('变更类型仅支持 DESIGN / PROCESS / MATERIAL / DOCUMENT');
    }
    const ecnNo = await this.numberingService.generateEcnNo();

    let productId: string | undefined;
    if (dto.productRevisionId) {
      const revision = await this.prisma.productRevision.findUnique({
        where: { id: dto.productRevisionId },
      });
      if (!revision) {
        throw new NotFoundException('产品版本不存在');
      }
      productId = revision.productId;
    }

    const change = await this.prisma.engineeringChange.create({
      data: {
        ecnNo,
        title: dto.title,
        changeType,
        productId,
        productRevisionId: dto.productRevisionId,
        routingId: dto.routingId,
        documentId: dto.documentId,
        description: dto.description,
        reason: dto.reason,
        impactAssessment: dto.impactAssessment,
        remarks: dto.remarks,
        status: 'DRAFT',
        requestedById: userId,
      },
    });

    await this.auditService.log(userId, 'CREATE_ECN', 'EngineeringChange', change.id, null, {
      ecnNo,
      changeType,
      productRevisionId: dto.productRevisionId,
    });
    return this.findOne(change.id);
  }

  async findAll(status?: string, productId?: string) {
    const where: any = {};
    if (status) where.status = status;
    if (productId) where.productId = productId;

    const list = await this.prisma.engineeringChange.findMany({
      where,
      include: { _count: { select: { items: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return this.enrich(list);
  }

  async findOne(id: string) {
    const change = await this.prisma.engineeringChange.findUnique({
      where: { id },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    const [enriched] = await this.enrich([change as any]);
    return enriched;
  }

  /** 补齐产品、版本、路线、文档与人员姓名，便于前端展示 */
  private async enrich(changes: any[]) {
    const productIds = Array.from(new Set(changes.map((c) => c.productId).filter(Boolean)));
    const revisionIds = Array.from(
      new Set([
        ...changes.map((c) => c.productRevisionId),
        ...changes.map((c) => c.newRevisionId),
      ].filter(Boolean)),
    );
    const routingIds = Array.from(
      new Set([...changes.map((c) => c.routingId), ...changes.map((c) => c.newRoutingId)].filter(Boolean)),
    );
    const documentIds = Array.from(new Set(changes.map((c) => c.documentId).filter(Boolean)));
    const userIds = Array.from(
      new Set(changes.flatMap((c) => [c.requestedById, c.approvedById]).filter(Boolean)),
    );

    const [products, revisions, routings, documents, users] = await Promise.all([
      productIds.length ? this.prisma.product.findMany({ where: { id: { in: productIds } } }) : [],
      revisionIds.length
        ? this.prisma.productRevision.findMany({ where: { id: { in: revisionIds } } })
        : [],
      routingIds.length ? this.prisma.routing.findMany({ where: { id: { in: routingIds } } }) : [],
      documentIds.length
        ? this.prisma.engineeringDocument.findMany({ where: { id: { in: documentIds } } })
        : [],
      userIds.length ? this.prisma.user.findMany({ where: { id: { in: userIds } } }) : [],
    ]);

    const productMap = new Map<string, any>(products.map((item) => [item.id, item] as [string, any]));
    const revisionMap = new Map<string, any>(revisions.map((item) => [item.id, item] as [string, any]));
    const routingMap = new Map<string, any>(routings.map((item) => [item.id, item] as [string, any]));
    const documentMap = new Map<string, any>(documents.map((item) => [item.id, item] as [string, any]));
    const userMap = new Map<string, any>(
      users.map((item) => [item.id, item.displayName || item.username] as [string, any]),
    );

    return changes.map((change) => ({
      ...change,
      product: change.productId ? productMap.get(change.productId) || null : null,
      productRevision: change.productRevisionId
        ? revisionMap.get(change.productRevisionId) || null
        : null,
      newRevision: change.newRevisionId ? revisionMap.get(change.newRevisionId) || null : null,
      routing: change.routingId ? routingMap.get(change.routingId) || null : null,
      newRouting: change.newRoutingId ? routingMap.get(change.newRoutingId) || null : null,
      document: change.documentId ? documentMap.get(change.documentId) || null : null,
      requestedByName: change.requestedById ? userMap.get(change.requestedById) || null : null,
      approvedByName: change.approvedById ? userMap.get(change.approvedById) || null : null,
    }));
  }

  private async getEditable(id: string) {
    const change = await this.prisma.engineeringChange.findUnique({ where: { id } });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (!['DRAFT', 'REJECTED'].includes(change.status)) {
      throw new BadRequestException('仅草稿或驳回状态的 ECN 可以修改');
    }
    return change;
  }

  async update(id: string, dto: UpdateEcnDto, userId: string) {
    const change = await this.getEditable(id);
    if (dto.changeType && !CHANGE_TYPES.includes(dto.changeType)) {
      throw new BadRequestException('变更类型仅支持 DESIGN / PROCESS / MATERIAL / DOCUMENT');
    }

    let productId = change.productId;
    if (dto.productRevisionId && dto.productRevisionId !== change.productRevisionId) {
      const revision = await this.prisma.productRevision.findUnique({
        where: { id: dto.productRevisionId },
      });
      if (!revision) {
        throw new NotFoundException('产品版本不存在');
      }
      productId = revision.productId;
    }

    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: { ...dto, productId },
    });
    await this.auditService.log(userId, 'UPDATE_ECN', 'EngineeringChange', id, change, dto);
    return this.findOne(updated.id);
  }

  async addItem(id: string, dto: EcnItemDto, userId: string) {
    await this.getEditable(id);
    if (!dto.targetName?.trim()) {
      throw new BadRequestException('变更对象不能为空');
    }
    const item = await this.prisma.engineeringChangeItem.create({
      data: {
        changeId: id,
        targetType: dto.targetType || 'DOCUMENT',
        targetName: dto.targetName.trim(),
        oldValue: dto.oldValue,
        newValue: dto.newValue,
        remarks: dto.remarks,
      },
    });
    await this.auditService.log(userId, 'ADD_ECN_ITEM', 'EngineeringChangeItem', item.id, null, dto);
    return item;
  }

  async updateItem(id: string, itemId: string, dto: Partial<EcnItemDto>, userId: string) {
    await this.getEditable(id);
    const item = await this.prisma.engineeringChangeItem.findUnique({ where: { id: itemId } });
    if (!item || item.changeId !== id) {
      throw new NotFoundException('变更明细不存在');
    }
    const updated = await this.prisma.engineeringChangeItem.update({ where: { id: itemId }, data: dto });
    await this.auditService.log(userId, 'UPDATE_ECN_ITEM', 'EngineeringChangeItem', itemId, item, dto);
    return updated;
  }

  async deleteItem(id: string, itemId: string, userId: string) {
    await this.getEditable(id);
    const item = await this.prisma.engineeringChangeItem.findUnique({ where: { id: itemId } });
    if (!item || item.changeId !== id) {
      throw new NotFoundException('变更明细不存在');
    }
    await this.prisma.engineeringChangeItem.delete({ where: { id: itemId } });
    await this.auditService.log(userId, 'DELETE_ECN_ITEM', 'EngineeringChangeItem', itemId, item, null);
    return { success: true };
  }

  /** 提交评审：必须有变更对象、原因和影响分析 */
  async submit(id: string, userId: string) {
    const change = await this.prisma.engineeringChange.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (!['DRAFT', 'REJECTED'].includes(change.status)) {
      throw new BadRequestException('仅草稿或驳回状态的 ECN 可以提交');
    }
    if (change.items.length === 0) {
      throw new BadRequestException('ECN 至少需要一条变更明细');
    }
    if (!change.reason?.trim()) {
      throw new BadRequestException('提交评审前必须填写变更原因');
    }
    if (!change.impactAssessment?.trim()) {
      throw new BadRequestException('提交评审前必须填写影响分析（产品/在制/库存/客户）');
    }
    if (change.changeType === 'DESIGN' && !change.productRevisionId) {
      throw new BadRequestException('设计变更必须关联产品版本');
    }
    if (change.changeType === 'PROCESS' && !change.routingId) {
      throw new BadRequestException('工艺变更必须关联工艺路线');
    }
    if (change.changeType === 'DOCUMENT' && !change.documentId) {
      throw new BadRequestException('文档变更必须关联工程文档');
    }

    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: { status: 'SUBMITTED', submittedAt: new Date(), rejectedReason: null },
    });
    await this.auditService.log(userId, 'SUBMIT_ECN', 'EngineeringChange', id, { status: change.status }, { status: 'SUBMITTED' });
    return this.findOne(updated.id);
  }

  async approve(id: string, userId: string) {
    const change = await this.prisma.engineeringChange.findUnique({ where: { id } });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (change.status !== 'SUBMITTED') {
      throw new BadRequestException('仅已提交的 ECN 可以批准');
    }

    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: { status: 'APPROVED', approvedById: userId, approvedAt: new Date() },
    });
    await this.auditService.log(userId, 'APPROVE_ECN', 'EngineeringChange', id, { status: change.status }, { status: 'APPROVED' });
    return this.findOne(updated.id);
  }

  async reject(id: string, reason: string, userId: string) {
    const change = await this.prisma.engineeringChange.findUnique({ where: { id } });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (change.status !== 'SUBMITTED') {
      throw new BadRequestException('仅已提交的 ECN 可以驳回');
    }
    if (!reason?.trim()) {
      throw new BadRequestException('驳回 ECN 必须填写原因');
    }

    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: { status: 'REJECTED', rejectedReason: reason.trim(), approvedById: null, approvedAt: null },
    });
    await this.auditService.log(userId, 'REJECT_ECN', 'EngineeringChange', id, { status: change.status }, { status: 'REJECTED', reason });
    return this.findOne(updated.id);
  }

  /**
   * 实施变更：
   * - 设计变更自动创建新版本（复制路线/工序/特性），旧版本置为 SUPERSEDED；
   * - 工艺变更自动创建新路线版本，并复制工序。
   */
  async implement(id: string, dto: ImplementEcnDto, userId: string) {
    const change = await this.prisma.engineeringChange.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (change.status !== 'APPROVED') {
      throw new BadRequestException('仅已批准的 ECN 可以实施');
    }

    const effectiveAt = dto.effectiveAt ? new Date(dto.effectiveAt) : new Date();
    let newRevisionId: string | null = null;
    let newRoutingId: string | null = null;

    if (change.changeType === 'DESIGN' && change.productRevisionId) {
      const cloned = await this.cloneRevision(change.productRevisionId, change.ecnNo, effectiveAt);
      newRevisionId = cloned.newRevisionId;
      newRoutingId = cloned.firstRoutingId;
    } else if (change.changeType === 'PROCESS' && change.routingId) {
      const clonedRouting = await this.cloneRouting(change.routingId, effectiveAt);
      newRoutingId = clonedRouting.id;
    }

    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: {
        status: 'IMPLEMENTED',
        implementedAt: new Date(),
        effectiveAt,
        newRevisionId,
        newRoutingId,
      },
    });

    await this.auditService.log(
      userId,
      'IMPLEMENT_ECN',
      'EngineeringChange',
      id,
      { status: change.status },
      { status: 'IMPLEMENTED', newRevisionId, newRoutingId, effectiveAt },
    );
    return this.findOne(updated.id);
  }

  async close(id: string, remarks: string | undefined, userId: string) {
    const change = await this.prisma.engineeringChange.findUnique({ where: { id } });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }
    if (change.status !== 'IMPLEMENTED') {
      throw new BadRequestException('仅已实施的 ECN 可以关闭');
    }
    const updated = await this.prisma.engineeringChange.update({
      where: { id },
      data: { status: 'CLOSED', remarks: (remarks || '').trim() || change.remarks },
    });
    await this.auditService.log(userId, 'CLOSE_ECN', 'EngineeringChange', id, { status: change.status }, { status: 'CLOSED', remarks });
    return this.findOne(updated.id);
  }

  /** 复制产品版本、路线、工序与特性 */
  private async cloneRevision(revisionId: string, ecnNo: string, effectiveAt: Date) {
    const revision = await this.prisma.productRevision.findUnique({
      where: { id: revisionId },
      include: {
        routings: { include: { operations: true } },
        characteristics: true,
      },
    });
    if (!revision) {
      throw new NotFoundException('待变更产品版本不存在');
    }

    const revisionNo = await this.nextRevisionNo(revision.productId, revision.revisionNo);
    const newRevision = await this.prisma.productRevision.create({
      data: {
        productId: revision.productId,
        revisionNo,
        description: `ECN ${ecnNo} 变更生效`,
        status: 'ACTIVE',
        effectiveAt,
      },
    });

    if (revision.characteristics.length > 0) {
      await this.prisma.productCharacteristic.createMany({
        data: revision.characteristics.map((item) => ({
          productRevisionId: newRevision.id,
          characteristicNo: item.characteristicNo,
          name: item.name,
          type: item.type,
          category: item.category,
          requirement: item.requirement,
          inspectionMethod: item.inspectionMethod,
          samplePlan: item.samplePlan,
          source: item.source,
          operationNo: item.operationNo,
          status: 'ACTIVE',
        })),
      });
    }

    let firstRoutingId: string | null = null;
    for (const routing of revision.routings) {
      const routingNo = await this.numberingService.generateRoutingNo();
      const created = await this.prisma.routing.create({
        data: {
          routingNo,
          productRevisionId: newRevision.id,
          revision: this.bumpRevision(routing.revision),
          status: routing.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
          effectiveAt,
        },
      });
      if (!firstRoutingId) {
        firstRoutingId = created.id;
      }
      if (routing.operations.length > 0) {
        await this.prisma.operation.createMany({
          data: routing.operations.map((op) => ({
            routingId: created.id,
            operationNo: op.operationNo,
            name: op.name,
            sequenceNo: op.sequenceNo,
            workCenter: op.workCenter,
            standardHours: op.standardHours,
            isOutsourcing: op.isOutsourcing,
            inspectionRequired: op.inspectionRequired,
            isKeyOperation: op.isKeyOperation,
            isSpecialProcess: op.isSpecialProcess,
            specialProcessType: op.specialProcessType,
            processApprovalNo: op.processApprovalNo,
          })),
        });
      }
    }

    // 旧版本标记为已被替代
    await this.prisma.productRevision.update({
      where: { id: revisionId },
      data: { status: 'SUPERSEDED' },
    });

    return { newRevisionId: newRevision.id, firstRoutingId, revisionNo };
  }

  /** 复制工艺路线并提升版本 */
  private async cloneRouting(routingId: string, effectiveAt: Date) {
    const routing = await this.prisma.routing.findUnique({
      where: { id: routingId },
      include: { operations: true },
    });
    if (!routing) {
      throw new NotFoundException('待变更工艺路线不存在');
    }

    const routingNo = await this.numberingService.generateRoutingNo();
    const created = await this.prisma.routing.create({
      data: {
        routingNo,
        productRevisionId: routing.productRevisionId,
        revision: this.bumpRevision(routing.revision),
        status: 'ACTIVE',
        effectiveAt,
      },
    });

    if (routing.operations.length > 0) {
      await this.prisma.operation.createMany({
        data: routing.operations.map((op) => ({
          routingId: created.id,
          operationNo: op.operationNo,
          name: op.name,
          sequenceNo: op.sequenceNo,
          workCenter: op.workCenter,
          standardHours: op.standardHours,
          isOutsourcing: op.isOutsourcing,
          inspectionRequired: op.inspectionRequired,
          isKeyOperation: op.isKeyOperation,
          isSpecialProcess: op.isSpecialProcess,
          specialProcessType: op.specialProcessType,
          processApprovalNo: op.processApprovalNo,
        })),
      });
    }

    await this.prisma.routing.update({ where: { id: routingId }, data: { status: 'SUPERSEDED' } });
    return created;
  }

  /** 版本号递增：A→B、Z→AA、数字+1，其他追加 -1 */
  private bumpRevision(value: string) {
    const text = (value || 'A').trim().toUpperCase();
    if (/^[A-Z]+$/.test(text)) {
      let number = 0;
      for (const char of text) {
        number = number * 26 + (char.charCodeAt(0) - 64);
      }
      number += 1;
      let result = '';
      while (number > 0) {
        const remainder = (number - 1) % 26;
        result = String.fromCharCode(65 + remainder) + result;
        number = Math.floor((number - 1) / 26);
      }
      return result;
    }
    if (/^\d+$/.test(text)) {
      return String(Number(text) + 1);
    }
    return `${text}-1`;
  }

  private async nextRevisionNo(productId: string, current: string) {
    let candidate = this.bumpRevision(current);
    let attempt = 0;
    while (
      await this.prisma.productRevision.findFirst({
        where: { productId, revisionNo: candidate },
      })
    ) {
      attempt += 1;
      candidate = `${this.bumpRevision(current)}-${attempt}`;
      if (attempt > 50) {
        throw new BadRequestException('无法生成新的产品版本号');
      }
    }
    return candidate;
  }

  /**
   * 自动影响分析：
   * - BOM 级联：该产品的 BOM 物料/子件清单
   * - 在制工单：引用该产品版本的未完工工单
   * - 待发货：关联的 READY 状态发货单
   * - 客户：关联的销售订单客户
   * - 风险等级：基于受影响数量自动判定
   */
  async impactAnalysis(id: string) {
    const change = await this.prisma.engineeringChange.findUnique({ where: { id } });
    if (!change) {
      throw new NotFoundException('工程变更单不存在');
    }

    const result = {
      ecnNo: change.ecnNo,
      changeType: change.changeType,
      productId: change.productId,
      productRevisionId: change.productRevisionId,
      bom: [] as any[],
      openWorkOrders: [] as any[],
      pendingShipments: [] as any[],
      affectedCustomers: [] as any[],
      riskLevel: 'LOW' as 'LOW' | 'MEDIUM' | 'HIGH',
      summary: '',
    };

    // 1. BOM 级联
    if (change.productId) {
      const boms = await this.prisma.productBOM.findMany({
        where: { productId: change.productId },
        include: { material: true, childProduct: true },
      });
      result.bom = boms.map((b) => ({
        componentType: b.componentType,
        materialName: b.material?.name || null,
        childProductName: b.childProduct?.name || null,
        quantity: Number(b.quantity),
        unit: b.unit,
        scrapRate: Number(b.scrapRate),
      }));
    }

    // 2. 在制工单（引用该产品的未完工工单）
    if (change.productId) {
      const wos = await this.prisma.workOrder.findMany({
        where: {
          productId: change.productId,
          status: { notIn: ['COMPLETED', 'CANCELLED'] },
        },
        select: { id: true, workOrderNo: true, status: true, quantity: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      });
      result.openWorkOrders = wos.map((w) => ({
        workOrderNo: w.workOrderNo,
        status: w.status,
        quantity: Number(w.quantity),
        createdAt: w.createdAt,
      }));
    }

    // 3. 待发货（该产品关联的 READY 发货单）
    if (change.productId) {
      // Shipment 通过 salesOrder 关联客户，通过 shipmentItem 关联 productUnit
      const shipments = await this.prisma.shipment.findMany({
        where: { status: 'READY' },
        include: {
          salesOrder: { include: { customer: true } },
        },
      });
      // 查这些发货单的明细是否包含目标产品
      const shipmentIds = shipments.map((s) => s.id);
      const items = shipmentIds.length
        ? await this.prisma.shipmentItem.findMany({
            where: { shipmentId: { in: shipmentIds } },
            select: { shipmentId: true, productId: true },
          })
        : [];
      const itemMap = new Map<string, typeof items>();
      for (const item of items) {
        const arr = itemMap.get(item.shipmentId) || [];
        arr.push(item);
        itemMap.set(item.shipmentId, arr);
      }

      const related = shipments.filter((s) => {
        const its = itemMap.get(s.id) || [];
        return its.some((it) => it.productId === change.productId);
      });
      result.pendingShipments = related.map((s) => ({
        shipmentNo: s.shipmentNo,
        status: s.status,
        shippedAt: s.shippedAt,
        customerName: s.salesOrder?.customer?.name || null,
      }));

      // 4. 受影响客户（去重）
      const customerSet = new Set<string>();
      for (const s of related) {
        const name = s.salesOrder?.customer?.name;
        if (name) customerSet.add(name);
      }
      result.affectedCustomers = Array.from(customerSet);
    }

    // 5. 风险等级判定
    const impactCount =
      result.bom.length +
      result.openWorkOrders.length +
      result.pendingShipments.length;
    if (impactCount >= 10 || result.affectedCustomers.length >= 3) {
      result.riskLevel = 'HIGH';
    } else if (impactCount >= 3) {
      result.riskLevel = 'MEDIUM';
    }

    result.summary =
      `BOM ${result.bom.length} 项 | 在制工单 ${result.openWorkOrders.length} 单 | ` +
      `待发货 ${result.pendingShipments.length} 单 | 受影响客户 ${result.affectedCustomers.length} 家 | ` +
      `风险等级: ${result.riskLevel}`;

    return result;
  }
}
