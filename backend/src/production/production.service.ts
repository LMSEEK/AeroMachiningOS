import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/services/audit.service';
import { NumberingService } from '../common/services/numbering.service';
import { QualityGateService } from '../common/services/quality-gate.service';
import { OutsourcingService } from '../outsourcing/outsourcing.service';
import {
  WORK_ORDER_STATUS,
  WORK_ORDER_ACTIVE_STATUSES,
  WORK_ORDER_COMPLETION_STATUSES,
  PRODUCTION_ORDER_STATUS,
  canTransitionWorkOrder,
} from '../common/constants/status.constants';

export interface CreateProductionOrderDto {
  salesOrderId: string;
  productId?: string;
  productRevisionId?: string;
  plannedQty: number;
  plannedStart?: string;
  plannedEnd?: string;
}

export interface CreateWorkOrderDto {
  productionOrderId: string;
  routingId?: string;
  operationNo: string;
  operationName?: string;
  sequenceNo?: number;
  equipmentId?: string;
  plannedQty: number;
}

export interface ProductionReportDto {
  workOrderId: string;
  operatorId?: string;
  equipmentId?: string;
  goodQty: number;
  defectQty: number;
  actualHours?: number;
  remarks?: string;
}

@Injectable()
export class ProductionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly qualityGate: QualityGateService,
    private readonly outsourcingService: OutsourcingService,
  ) {}

  async createProductionOrder(dto: CreateProductionOrderDto, userId: string) {
    const salesOrder = await this.prisma.salesOrder.findUnique({ where: { id: dto.salesOrderId } });
    if (!salesOrder) {
      throw new NotFoundException('销售订单不存在');
    }

    const productionNo = await this.numberingService.generateProductionNo(salesOrder.orderNo);

    const productionOrder = await this.prisma.productionOrder.create({
      data: {
        productionNo,
        salesOrderId: dto.salesOrderId,
        productId: dto.productId,
        productRevisionId: dto.productRevisionId,
        plannedQty: dto.plannedQty,
        plannedStart: dto.plannedStart ? new Date(dto.plannedStart) : null,
        plannedEnd: dto.plannedEnd ? new Date(dto.plannedEnd) : null,
        status: PRODUCTION_ORDER_STATUS.CREATED,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_PRODUCTION_ORDER',
      'ProductionOrder',
      productionOrder.id,
      null,
      { productionNo, ...dto },
    );

    return productionOrder;
  }

  async findProductionOrders(status?: string) {
    const where: any = {};
    if (status) where.status = status;

    return this.prisma.productionOrder.findMany({
      where,
      include: {
        salesOrder: { include: { customer: true } },
        workOrders: {
          orderBy: { sequenceNo: 'asc' },
          include: { materialLot: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findProductionOrder(id: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({
      where: { id },
      include: {
        salesOrder: { include: { customer: true } },
        workOrders: {
          orderBy: { sequenceNo: 'asc' },
          include: { materialLot: true, equipment: true },
        },
      },
    });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }
    return productionOrder;
  }

  async releaseProductionOrder(id: string, userId: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({ where: { id } });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }

    await this.prisma.productionOrder.update({
      where: { id },
      data: { status: PRODUCTION_ORDER_STATUS.RELEASED, actualStart: new Date() },
    });

    await this.auditService.log(
      userId,
      'RELEASE_PRODUCTION_ORDER',
      'ProductionOrder',
      id,
      { status: productionOrder.status },
      { status: 'RELEASED' },
    );

    return this.findProductionOrder(id);
  }

  async createWorkOrder(dto: CreateWorkOrderDto, userId: string) {
    if (!dto.operationNo?.trim()) {
      throw new BadRequestException('工序号不能为空');
    }
    if (!dto.plannedQty || dto.plannedQty <= 0) {
      throw new BadRequestException('计划数量必须大于 0');
    }

    const productionOrder = await this.prisma.productionOrder.findUnique({
      where: { id: dto.productionOrderId },
    });
    if (!productionOrder) {
      throw new NotFoundException('生产订单不存在');
    }

    // 手工建单必须基于已发布工艺路线，工艺参数以路线为准
    let routing: any;
    if (dto.routingId) {
      routing = await this.prisma.routing.findUnique({
        where: { id: dto.routingId },
        include: { operations: true },
      });
      if (!routing) {
        throw new NotFoundException('工艺路线不存在');
      }
      if (routing.status !== 'RELEASED') {
        throw new BadRequestException('工艺路线未发布，不能用于建单');
      }
      if (
        productionOrder.productRevisionId &&
        routing.productRevisionId !== productionOrder.productRevisionId
      ) {
        throw new BadRequestException('工艺路线与生产订单的产品版本不匹配');
      }
    } else {
      if (!productionOrder.productRevisionId) {
        throw new BadRequestException('生产订单未关联产品版本，请指定工艺路线');
      }
      routing = await this.prisma.routing.findFirst({
        where: {
          productRevisionId: productionOrder.productRevisionId,
          status: 'RELEASED',
        },
        include: { operations: true },
        orderBy: { createdAt: 'desc' },
      });
      if (!routing) {
        throw new BadRequestException('该生产订单无已发布工艺路线，无法创建工单');
      }
    }

    const operationNo = dto.operationNo.trim();
    const operation = routing.operations.find(
      (op: any) => op.operationNo === operationNo,
    );
    if (!operation) {
      throw new BadRequestException(
        `工序号 ${operationNo} 不在工艺路线 ${routing.routingNo} 中`,
      );
    }

    const duplicated = await this.prisma.workOrder.findFirst({
      where: {
        productionOrderId: dto.productionOrderId,
        operationNo,
      },
    });
    if (duplicated) {
      throw new ConflictException(
        `该生产订单已存在工序 ${operationNo} 的工单（${duplicated.workOrderNo}）`,
      );
    }

    const sequenceNo = dto.sequenceNo ?? Math.round(operation.sequenceNo.toNumber());
    if (!Number.isFinite(sequenceNo) || sequenceNo <= 0) {
      throw new BadRequestException('工序顺序号必须大于 0');
    }

    const workOrderNo = await this.numberingService.generateWorkOrderNo(
      productionOrder.productionNo,
      sequenceNo,
    );

    const keyCharacteristics = await this.prisma.productCharacteristic.findMany({
      where: {
        productRevisionId: routing.productRevisionId,
        status: 'ACTIVE',
        category: { in: ['CRITICAL', 'KEY'] },
        operationNo,
      },
    });

    const workOrder = await this.prisma.workOrder.create({
      data: {
        workOrderNo,
        productionOrderId: dto.productionOrderId,
        salesOrderId: productionOrder.salesOrderId,
        productId: productionOrder.productId || '',
        operationNo,
        operationName: operation.name,
        routingId: routing.id,
        operationId: operation.id,
        workCenter: operation.workCenter,
        standardHours: operation.standardHours,
        inspectionRequired: operation.inspectionRequired ?? false,
        isKeyOperation: operation.isKeyOperation ?? false,
        isSpecialProcess: operation.isSpecialProcess ?? false,
        isOutsourcing: operation.isOutsourcing ?? false,
        keyCharacteristicCount: keyCharacteristics.length,
        sequenceNo,
        quantity: dto.plannedQty,
        plannedQty: dto.plannedQty,
        status: WORK_ORDER_STATUS.CREATED,
      },
    });

    await this.auditService.log(
      userId,
      'CREATE_WORK_ORDER',
      'WorkOrder',
      workOrder.id,
      null,
      { workOrderNo, ...dto, routingNo: routing.routingNo },
    );

    return workOrder;
  }

  async findWorkOrders(productionOrderId?: string, status?: string, salesOrderId?: string) {
    const where: any = {};
    if (productionOrderId) where.productionOrderId = productionOrderId;
    if (status) where.status = status;
    if (salesOrderId) where.salesOrderId = salesOrderId;

    return this.prisma.workOrder.findMany({
      where,
      include: {
        productionOrder: { include: { salesOrder: { include: { customer: true } } } },
        equipment: true,
        materialLot: true,
        units: { orderBy: { serialNo: 'asc' } },
        lotConsumptions: {
          include: { materialLot: { include: { material: true } } },
          orderBy: { consumedAt: 'desc' },
        },
      },
      orderBy: { sequenceNo: 'asc' },
    });
  }

  async findWorkOrder(id: string) {
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id },
      include: {
        productionOrder: { include: { salesOrder: { include: { customer: true } } } },
        equipment: true,
        materialLot: true,
        units: { orderBy: { serialNo: 'asc' } },
        reports: { orderBy: { createdAt: 'desc' } },
        inspectionRecords: true,
        lotConsumptions: {
          include: { materialLot: { include: { material: true } } },
          orderBy: { consumedAt: 'desc' },
        },
      },
    });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    return workOrder;
  }

  async dispatchWorkOrder(id: string, operatorId: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.DISPATCHED)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许派工`);
    }

    // 外协工序在派工时按工序指定/有效批准的供应商创建外协订单
    if (workOrder.isOutsourcing) {
      await this.outsourcingService.ensureOutsourcingOrderForWorkOrder(id, userId);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.DISPATCHED, operatorId },
    });

    await this.auditService.log(
      userId,
      'DISPATCH_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'DISPATCHED', operatorId },
    );

    return this.findWorkOrder(id);
  }

  async startWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.RUNNING)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许开工`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.RUNNING, startedAt: new Date(), actualStart: new Date() },
    });

    await this.auditService.log(
      userId,
      'START_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'RUNNING' },
    );

    return this.findWorkOrder(id);
  }

  async pauseWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.PAUSED)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许暂停`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.PAUSED },
    });

    await this.auditService.log(
      userId,
      'PAUSE_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'PAUSED' },
    );

    return this.findWorkOrder(id);
  }

  async resumeWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.RUNNING)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许恢复`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.RUNNING },
    });

    await this.auditService.log(
      userId,
      'RESUME_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'RUNNING' },
    );

    return this.findWorkOrder(id);
  }

  async holdWorkOrder(id: string, reason: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.QC_HOLD)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许冻结`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.QC_HOLD },
    });

    await this.auditService.log(
      userId,
      'HOLD_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'QC_HOLD', reason },
    );

    return this.findWorkOrder(id);
  }

  async releaseWorkOrderFromHold(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.RUNNING)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许解除冻结`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.RUNNING },
    });

    await this.auditService.log(
      userId,
      'RELEASE_WORK_ORDER_FROM_HOLD',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'RUNNING' },
    );

    return this.findWorkOrder(id);
  }

  private async triggerWorkOrderCompletionLogic(workOrderId: string, userId: string) {
    const wo = await this.prisma.workOrder.findUnique({
      where: { id: workOrderId },
      include: { productionOrder: true },
    });
    if (!wo || !wo.productionOrderId) return;

    const productionOrderId = wo.productionOrderId;

    const allWOs = await this.prisma.workOrder.findMany({
      where: { productionOrderId },
      orderBy: { sequenceNo: 'asc' },
    });

    const sortedWOs = allWOs.sort((a, b) => a.sequenceNo.toNumber() - b.sequenceNo.toNumber());
    const currentIdx = sortedWOs.findIndex((w) => w.id === workOrderId);

    if (currentIdx >= 0 && currentIdx < sortedWOs.length - 1) {
      const nextWO = sortedWOs[currentIdx + 1];
      if (nextWO.status === WORK_ORDER_STATUS.CREATED) {
        await this.prisma.workOrder.update({
          where: { id: nextWO.id },
          data: { status: WORK_ORDER_STATUS.DISPATCHED },
        });

        await this.auditService.log(
          userId,
          'AUTO_DISPATCH_NEXT_WORK_ORDER',
          'WorkOrder',
          nextWO.id,
          { status: nextWO.status },
          { status: 'DISPATCHED', reason: `上道工序 ${wo.operationNo} 完工自动流转` },
        );
      }
    }

    const hasActive = sortedWOs.some((w) => WORK_ORDER_ACTIVE_STATUSES.includes(w.status));
    const completedCount = sortedWOs.filter((w) => WORK_ORDER_COMPLETION_STATUSES.includes(w.status)).length;
    const totalCount = sortedWOs.length;

    if (!hasActive && totalCount > 0) {
      const allCompleted = sortedWOs.every((w) => WORK_ORDER_COMPLETION_STATUSES.includes(w.status));
      if (allCompleted) {
        // 末道工单的良品数量即生产订单的实际完工数量
        const finalWorkOrder = sortedWOs[sortedWOs.length - 1];
        const actualQty = finalWorkOrder.goodQty.toNumber();
        const po = await this.prisma.productionOrder.update({
          where: { id: productionOrderId },
          data: {
            status: PRODUCTION_ORDER_STATUS.COMPLETED,
            actualEnd: new Date(),
            actualQty,
          },
        });

        await this.auditService.log(
          userId,
          'AUTO_COMPLETE_PRODUCTION_ORDER',
          'ProductionOrder',
          productionOrderId,
          { status: wo.productionOrder?.status || po.status },
          { status: 'COMPLETED', reason: `全部 ${completedCount}/${totalCount} 工单完成` },
        );

        // 序列化产品：生产订单全部完工后按合格数量生成单件序列号
        try {
          await this.generateProductUnits(productionOrderId, userId);
        } catch (error) {
          console.error('生成产品序列号失败', error);
        }
      }
    } else {
      await this.prisma.productionOrder.update({
        where: { id: productionOrderId },
        data: { status: PRODUCTION_ORDER_STATUS.IN_PROGRESS },
      });
    }
  }

  /** 外协工单完工门禁：必须已回厂且回厂检验合格/让步放行，返回阻断原因 */
  private async getOutsourcingCompletionBlocker(workOrder: {
    id: string;
    isOutsourcing: boolean;
  }): Promise<string | null> {
    if (!workOrder.isOutsourcing) {
      return null;
    }
    const outsourcingOrders = await this.prisma.outsourcingOrder.findMany({
      where: { workOrderId: workOrder.id },
    });
    if (outsourcingOrders.length === 0) {
      return '该外协工单尚未创建外协订单，请先派工并由系统按批准供应商建单';
    }
    const returnedOrders = outsourcingOrders.filter((order) =>
      ['RETURNED', 'REJECTED'].includes(order.status),
    );
    if (returnedOrders.length === 0) {
      return '外协工序尚未登记回厂，不可完工';
    }
    const accepted = returnedOrders.find((order) => {
      const passed = ['PASSED', 'WAIVED'].includes(order.inspectionResult || '');
      const returnedQty = Number(order.returnedQty);
      const sentQty = Number(order.sentQty);
      const quantityComplete = sentQty <= 0 || returnedQty + Number(order.scrapQty) >= sentQty;
      return passed && returnedQty > 0 && quantityComplete;
    });
    if (accepted) {
      return null;
    }
    const failed = returnedOrders.find((order) => order.inspectionResult === 'FAILED');
    return failed
      ? `外协单 ${failed.orderNo} 回厂检验不合格，需完成返工/退货/让步处置后方可完工`
      : '外协回厂检验尚未完成或未合格，不可完工';
  }

  /** 序列化产品：生产订单全部完工后按合格数量生成单件序列号 */
  private async generateProductUnits(productionOrderId: string, userId: string) {
    const productionOrder = await this.prisma.productionOrder.findUnique({
      where: { id: productionOrderId },
      include: {
        workOrders: { include: { product: true }, orderBy: { sequenceNo: 'asc' } },
      },
    });
    if (!productionOrder || productionOrder.workOrders.length === 0) return;

    const finalWorkOrder =
      productionOrder.workOrders[productionOrder.workOrders.length - 1];
    const product = finalWorkOrder.product;
    if (!product?.isSerialized) return;

    const workOrderIds = productionOrder.workOrders.map((item) => item.id);
    const existing = await this.prisma.productUnit.count({
      where: { workOrderId: { in: workOrderIds } },
    });
    if (existing > 0) return;

    const quantity = Math.floor(
      Number(productionOrder.actualQty) > 0
        ? Number(productionOrder.actualQty)
        : Number(finalWorkOrder.goodQty),
    );
    if (quantity <= 0) return;

    const serialNos = await this.numberingService.generateSerialNos(product.code, quantity);
    const completedAt = new Date();
    await this.prisma.productUnit.createMany({
      data: serialNos.map((serialNo) => ({
        serialNo,
        productId: product.id,
        workOrderId: finalWorkOrder.id,
        productionOrderId,
        salesOrderId: productionOrder.salesOrderId,
        status: 'COMPLETED',
        completedAt,
        materialLotId: finalWorkOrder.materialLotId,
      })),
    });

    await this.auditService.log(
      userId,
      'GENERATE_PRODUCT_UNITS',
      'ProductionOrder',
      productionOrderId,
      null,
      {
        productCode: product.code,
        quantity,
        serialNoCount: serialNos.length,
        firstSerialNo: serialNos[0],
        lastSerialNo: serialNos[serialNos.length - 1],
      },
    );
  }

  async completeWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.COMPLETED)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许完工`);
    }

    // 外协工序：必须已回厂并完成回厂检验合格/让步放行
    const outsourcingBlocker = await this.getOutsourcingCompletionBlocker(workOrder);
    if (outsourcingBlocker) {
      throw new BadRequestException(outsourcingBlocker);
    }

    // 必需检验工序：须有合格或让步放行的检验记录才能完工
    if (workOrder.inspectionRequired) {
      const passedInspection = await this.prisma.inspectionRecord.findFirst({
        where: {
          workOrderId: id,
          result: { in: ['PASSED', 'WAIVED'] },
        },
      });
      if (!passedInspection) {
        throw new BadRequestException(
          '该工序为必需检验工序，需完成检验且结果合格或让步放行后方可完工',
        );
      }
    }

    // 报工数量：累计报工必须达到计划数量
    const releaseBlockers = await this.qualityGate.getReleaseBlockers(id);
    if (!releaseBlockers.quantityMet) {
      throw new BadRequestException(
        `累计报工数量 ${releaseBlockers.reportedQty} 未达到计划数量 ${releaseBlockers.plannedQty}，不可完工`,
      );
    }

    // 关键特性：必须全部检验合格
    const missingKeyCharacteristics = releaseBlockers.missingKeyCharacteristics;
    if (missingKeyCharacteristics.length > 0) {
      throw new BadRequestException(
        `关键特性 ${missingKeyCharacteristics.join('、')} 尚未检验合格，不可完工`,
      );
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: {
        status: WORK_ORDER_STATUS.COMPLETED,
        completedAt: new Date(),
        actualEnd: new Date(),
        completedQty: workOrder.goodQty,
      },
    });

    await this.auditService.log(
      userId,
      'COMPLETE_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'COMPLETED' },
    );

    await this.triggerWorkOrderCompletionLogic(id, userId);

    return this.findWorkOrder(id);
  }

  async scrapWorkOrder(id: string, reason: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.SCRAPPED)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许报废`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.SCRAPPED, completedAt: new Date(), actualEnd: new Date() },
    });

    await this.auditService.log(
      userId,
      'SCRAP_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'SCRAPPED', reason },
    );

    return this.findWorkOrder(id);
  }

  async cancelWorkOrder(id: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (!canTransitionWorkOrder(workOrder.status, WORK_ORDER_STATUS.CANCELLED)) {
      throw new BadRequestException(`当前状态 ${workOrder.status} 不允许取消`);
    }

    await this.prisma.workOrder.update({
      where: { id },
      data: { status: WORK_ORDER_STATUS.CANCELLED },
    });

    await this.auditService.log(
      userId,
      'CANCEL_WORK_ORDER',
      'WorkOrder',
      id,
      { status: workOrder.status },
      { status: 'CANCELLED' },
    );

    return this.findWorkOrder(id);
  }

  async reportProduction(dto: ProductionReportDto, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: dto.workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    if (workOrder.status !== WORK_ORDER_STATUS.RUNNING) {
      throw new BadRequestException(`工单状态为 ${workOrder.status}，只允许在 RUNNING 状态下报工`);
    }

    if (dto.goodQty < 0 || dto.defectQty < 0) {
      throw new BadRequestException('报工数量不能为负数');
    }

    const report = await this.prisma.productionReport.create({
      data: {
        workOrderId: dto.workOrderId,
        operatorId: dto.operatorId,
        equipmentId: dto.equipmentId,
        goodQty: dto.goodQty,
        defectQty: dto.defectQty,
        actualHours: dto.actualHours ?? null,
        remarks: dto.remarks,
      },
    });

    const currentGoodQty = workOrder.goodQty.toNumber();
    const currentDefectQty = workOrder.defectQty.toNumber();
    const newGoodQty = currentGoodQty + dto.goodQty;
    const newDefectQty = currentDefectQty + dto.defectQty;
    const newCompletedQty = newGoodQty;

    const totalReported = newGoodQty + newDefectQty;
    const plannedQty = workOrder.plannedQty.toNumber();
    const cumulativeActualHours = workOrder.actualHours.toNumber() + (dto.actualHours ?? 0);

    const data: any = {
      goodQty: newGoodQty,
      defectQty: newDefectQty,
      completedQty: newCompletedQty,
      actualHours: cumulativeActualHours,
    };

    let autoCompleted = false;
    let blockedByInspection = false;
    let blockedByKeyCharacteristic = false;
    let blockedByOutsourcing = false;
    let outsourcingBlocker: string | null = null;
    let missingKeyCharacteristics: string[] = [];
    if (totalReported >= plannedQty && plannedQty > 0) {
      if (workOrder.inspectionRequired) {
        const passedInspection = await this.prisma.inspectionRecord.findFirst({
          where: { workOrderId: dto.workOrderId, result: { in: ['PASSED', 'WAIVED'] } },
        });
        blockedByInspection = !passedInspection;
      }
      missingKeyCharacteristics = await this.qualityGate.getMissingKeyCharacteristics(dto.workOrderId);
      blockedByKeyCharacteristic = missingKeyCharacteristics.length > 0;
      outsourcingBlocker = await this.getOutsourcingCompletionBlocker(workOrder);
      blockedByOutsourcing = Boolean(outsourcingBlocker);
      if (!blockedByInspection && !blockedByKeyCharacteristic && !blockedByOutsourcing) {
        data.status = WORK_ORDER_STATUS.COMPLETED;
        data.completedAt = new Date();
        data.actualEnd = new Date();
        autoCompleted = true;
      }
    }

    await this.prisma.workOrder.update({
      where: { id: dto.workOrderId },
      data,
    });

    await this.auditService.log(
      userId,
      'PRODUCTION_REPORT',
      'ProductionReport',
      report.id,
      null,
      {
        ...dto,
        cumulativeGood: newGoodQty,
        cumulativeDefect: newDefectQty,
        cumulativeActualHours,
        autoCompleted,
        blockedByInspection,
        blockedByKeyCharacteristic,
        blockedByOutsourcing,
        missingKeyCharacteristics,
      },
    );

    if (blockedByInspection || blockedByKeyCharacteristic || blockedByOutsourcing) {
      await this.auditService.log(
        userId,
        'AUTO_COMPLETE_BLOCKED_INSPECTION',
        'WorkOrder',
        dto.workOrderId,
        { status: workOrder.status },
        {
          status: workOrder.status,
          reason: blockedByInspection
            ? '必需检验工序未合格或让步放行，报工达标后不自动完工'
            : blockedByKeyCharacteristic
              ? `关键特性未检验合格: ${missingKeyCharacteristics.join('、')}`
              : outsourcingBlocker,
        },
      );
    }

    if (autoCompleted) {
      await this.auditService.log(
        userId,
        'AUTO_COMPLETE_WORK_ORDER',
        'WorkOrder',
        dto.workOrderId,
        { status: workOrder.status },
        { status: 'COMPLETED', reason: '报工数量达到计划数量' },
      );

      await this.triggerWorkOrderCompletionLogic(dto.workOrderId, userId);
    }

    return {
      report,
      autoCompleted,
      blockedByInspection,
      blockedByKeyCharacteristic,
      blockedByOutsourcing,
      missingKeyCharacteristics,
      outsourcingBlocker,
      message: blockedByInspection
        ? '报工成功，但该工序为必需检验工序，需检验合格或让步放行后方可自动完工'
        : blockedByKeyCharacteristic
          ? `报工成功，但关键特性 ${missingKeyCharacteristics.join('、')} 尚未检验合格，暂不自动完工`
          : blockedByOutsourcing
            ? `报工成功，但${outsourcingBlocker}，暂不自动完工`
            : undefined,
      cumulativeGoodQty: newGoodQty,
      cumulativeDefectQty: newDefectQty,
      cumulativeActualHours,
    };
  }

  async getWorkHoursSummary(startDate?: string, endDate?: string) {
    const where: any = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const workOrders = await this.prisma.workOrder.findMany({ where });
    const summaryMap = new Map<string, any>();

    for (const workOrder of workOrders) {
      const key = workOrder.workCenter || '未指定';
      const item = summaryMap.get(key) || {
        workCenter: key,
        workOrderCount: 0,
        plannedQty: 0,
        completedQty: 0,
        standardHoursTotal: 0,
        actualHoursTotal: 0,
      };
      item.workOrderCount += 1;
      item.plannedQty += workOrder.plannedQty.toNumber();
      item.completedQty += workOrder.completedQty.toNumber();
      item.standardHoursTotal += (workOrder.standardHours?.toNumber() ?? 0) * workOrder.plannedQty.toNumber();
      item.actualHoursTotal += workOrder.actualHours.toNumber();
      summaryMap.set(key, item);
    }

    return Array.from(summaryMap.values())
      .map((item) => ({
        ...item,
        standardHoursTotal: Number(item.standardHoursTotal.toFixed(2)),
        actualHoursTotal: Number(item.actualHoursTotal.toFixed(2)),
        varianceHours: Number((item.actualHoursTotal - item.standardHoursTotal).toFixed(2)),
        efficiencyRate:
          item.actualHoursTotal > 0 && item.standardHoursTotal > 0
            ? Number(((item.standardHoursTotal / item.actualHoursTotal) * 100).toFixed(1))
            : null,
      }))
      .sort((a, b) => b.varianceHours - a.varianceHours);
  }

  async bindMaterialLot(workOrderId: string, materialLotId: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    const materialLot = await this.prisma.materialLot.findUnique({ where: { id: materialLotId } });
    if (!materialLot) {
      throw new NotFoundException('材料批次不存在');
    }
    if (materialLot.status !== 'INSTOCK') {
      throw new BadRequestException(
        `批次 ${materialLot.lotNo} 当前状态为 ${materialLot.status}，仅本库中在库批次可绑定工单`,
      );
    }

    const oldLotId = workOrder.materialLotId;

    const updated = await this.prisma.workOrder.update({
      where: { id: workOrderId },
      data: { materialLotId },
      include: { materialLot: true },
    });

    await this.prisma.inventoryTransaction.create({
      data: {
        transactionNo: `TRN-${Date.now()}`,
        type: 'BIND_TO_WORK_ORDER',
        materialLotId,
        quantity: 0,
        notes: `工单 ${workOrder.workOrderNo} 绑定批次 ${materialLot.lotNo}`,
      },
    });

    await this.auditService.log(
      userId,
      'BIND_MATERIAL_LOT_TO_WORK_ORDER',
      'WorkOrder',
      workOrderId,
      { materialLotId: oldLotId },
      { materialLotId },
    );

    return updated;
  }

  /**
   * 工单批次消耗：支持一个工单消耗多个材料批次，扣减库存并留存消耗记录，
   * 作为批次级正向/反向追溯的依据。
   */
  async consumeMaterialLot(
    workOrderId: string,
    materialLotId: string,
    quantity: number,
    remarks: string | undefined,
    userId: string,
  ) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }
    if (['COMPLETED', 'SCRAPPED', 'CANCELLED'].includes(workOrder.status)) {
      throw new BadRequestException('已完工、报废或取消的工单不能继续消耗材料');
    }

    const materialLot = await this.prisma.materialLot.findUnique({ where: { id: materialLotId } });
    if (!materialLot) {
      throw new NotFoundException('材料批次不存在');
    }
    if (materialLot.status !== 'INSTOCK') {
      throw new BadRequestException(
        `批次 ${materialLot.lotNo} 当前状态为 ${materialLot.status}，仅本库中在库批次可消耗`,
      );
    }

    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      throw new BadRequestException('消耗数量必须大于 0');
    }
    const current = Number(materialLot.quantity);
    if (qty > current + 1e-6) {
      throw new BadRequestException(`消耗数量超出批次库存，当前可用 ${current}`);
    }

    const transactionNo = await this.numberingService.generateTransactionNo('OUT');
    const remaining = Number((current - qty).toFixed(4));
    const consumedRemarks = (remarks || '').trim();

    const [updatedLot, transaction, consumption] = await this.prisma.$transaction([
      this.prisma.materialLot.update({
        where: { id: materialLotId },
        data: {
          quantity: remaining,
          status: remaining <= 1e-6 ? 'CONSUMED' : 'INSTOCK',
        },
      }),
      this.prisma.inventoryTransaction.create({
        data: {
          transactionNo,
          type: 'OUT',
          materialLotId,
          quantity: -qty,
          location: materialLot.location,
          notes: `工单 ${workOrder.workOrderNo} 消耗批次 ${materialLot.lotNo}`,
        },
      }),
      this.prisma.workOrderLotConsumption.create({
        data: {
          workOrderId,
          materialLotId,
          quantity: qty,
          transactionNo,
          consumedById: userId,
          remarks: consumedRemarks || undefined,
        },
        include: { materialLot: { include: { material: true } } },
      }),
    ]);

    // 未绑定主批次时，以首次消耗批次作为工单主批次
    if (!workOrder.materialLotId) {
      await this.prisma.workOrder.update({
        where: { id: workOrderId },
        data: { materialLotId },
      });
    }

    await this.auditService.log(
      userId,
      'CONSUME_MATERIAL_LOT',
      'WorkOrder',
      workOrderId,
      { lotId: materialLotId, quantity: current },
      { lotId: materialLotId, consumedQty: qty, remaining, transactionNo },
    );

    return { lot: updatedLot, transaction, consumption };
  }

  async updateWorkOrderEquipment(workOrderId: string, equipmentId: string, userId: string) {
    const workOrder = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!workOrder) {
      throw new NotFoundException('工单不存在');
    }

    const updated = await this.prisma.workOrder.update({
      where: { id: workOrderId },
      data: { equipmentId },
      include: { equipment: true },
    });

    await this.auditService.log(
      userId,
      'UPDATE_WORK_ORDER_EQUIPMENT',
      'WorkOrder',
      workOrderId,
      { equipmentId: workOrder.equipmentId },
      { equipmentId },
    );

    return updated;
  }
}
