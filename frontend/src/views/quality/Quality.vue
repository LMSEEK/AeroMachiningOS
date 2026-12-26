<template>
  <div class="quality">
    <el-tabs v-model="activeTab" @tab-change="onTabChange">
      <el-tab-pane label="检验记录" name="inspections">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>检验记录</span>
              <div>
                <el-button size="small" type="primary" @click="openCreateInspection">新建检验</el-button>
                <el-button size="small" :icon="Refresh" @click="fetchInspections">刷新</el-button>
              </div>
            </div>
          </template>
          <el-table :data="inspections" v-loading="loading">
            <el-table-column prop="inspectionNo" label="检验单号" width="160" />
            <el-table-column prop="sourceType" label="来源类型" width="110" />
            <el-table-column prop="inspectionType" label="检验类型" width="110" />
            <el-table-column label="所属工单" min-width="160">
              <template #default="{ row }">{{ row.workOrder?.workOrderNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="工序" width="130">
              <template #default="{ row }">
                {{ formatOperation(row) }}
              </template>
            </el-table-column>
            <el-table-column label="特性" width="90">
              <template #default="{ row }">
                <el-tag
                  v-if="row.characteristicResults?.length"
                  :type="row.characteristicResults.some((item: any) => item.result === 'FAILED') ? 'danger' : 'success'"
                  size="small"
                >
                  {{ row.characteristicResults.filter((item: any) => item.result === 'PASSED').length }}/{{ row.characteristicResults.length }}
                </el-tag>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="结果" width="110">
              <template #default="{ row }">
                <el-tag :type="resultType(row.result)">{{ resultLabel(row.result) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="检验时间" width="170">
              <template #default="{ row }">{{ formatTime(row.inspectedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" min-width="240">
              <template #default="{ row }">
                <template v-if="row.result === 'PENDING'">
                  <el-button size="small" type="success" link @click="handleApprove(row)">合格通过</el-button>
                  <el-button size="small" type="danger" link @click="openDefectDialog(row)">判定不合格</el-button>
                  <el-button size="small" link type="warning" @click="handleSimpleAction(row, 'waive')">让步放行</el-button>
                  <el-button size="small" link @click="handleSimpleAction(row, 'reject')">返工</el-button>
                </template>
                <span v-else class="muted">已处理</span>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="SPC 过程能力" name="spc">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>SPC 过程能力与趋势监控</span>
              <div class="header-actions">
                <el-input
                  v-model="spcKeyword"
                  placeholder="特性编号 / 名称"
                  clearable
                  size="small"
                  style="width: 170px"
                />
                <el-input
                  v-model="spcOperationNo"
                  placeholder="工序号"
                  clearable
                  size="small"
                  style="width: 110px"
                />
                <el-date-picker
                  v-model="spcDateRange"
                  type="daterange"
                  value-format="YYYY-MM-DD"
                  range-separator="至"
                  start-placeholder="开始日期"
                  end-placeholder="结束日期"
                  size="small"
                  style="width: 240px"
                />
                <el-button size="small" :icon="Refresh" @click="fetchSpc">刷新</el-button>
              </div>
            </div>
          </template>

          <el-row :gutter="12" class="trace-stats" v-if="spcSummary">
            <el-col :span="6">
              <div class="stat"><div class="stat-value">{{ spcSummary.characteristicCount }}</div><div class="stat-label">受控特性</div></div>
            </el-col>
            <el-col :span="6">
              <div class="stat"><div class="stat-value">{{ spcSummary.sampleCount }}</div><div class="stat-label">读数样本</div></div>
            </el-col>
            <el-col :span="6">
              <div class="stat"><div class="stat-value">{{ spcSummary.incapableCount }}</div><div class="stat-label">能力临界/不足</div></div>
            </el-col>
            <el-col :span="6">
              <div class="stat"><div class="stat-value">{{ spcSummary.alertCount }}</div><div class="stat-label">趋势告警</div></div>
            </el-col>
          </el-row>

          <el-table
            :data="filteredSpcItems"
            v-loading="spcLoading"
            size="small"
            highlight-current-row
            empty-text="暂无计量型检验读数（检验时需录入实测读数）"
            @current-change="selectSpcItem"
          >
            <el-table-column label="特性" min-width="220">
              <template #default="{ row }">
                <div>{{ row.characteristicNo }} · {{ row.name }}</div>
                <div class="muted">{{ row.productCode || '-' }} / {{ row.revisionNo || '-' }} · 工序 {{ row.operationNo || '-' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="样本/子组" width="95">
              <template #default="{ row }">{{ row.sampleSize }} / {{ row.subgroupCount }}</template>
            </el-table-column>
            <el-table-column label="均值 ± 组内σ" width="150">
              <template #default="{ row }">{{ fmtNum(row.stats.mean) }} ± {{ fmtNum(row.stats.withinSigma, 3) }}</template>
            </el-table-column>
            <el-table-column label="Cp" width="75">
              <template #default="{ row }">{{ fmtNum(row.stats.cp) }}</template>
            </el-table-column>
            <el-table-column label="Cpk" width="75">
              <template #default="{ row }"><strong>{{ fmtNum(row.stats.cpk) }}</strong></template>
            </el-table-column>
            <el-table-column label="Pp" width="75">
              <template #default="{ row }">{{ fmtNum(row.stats.pp) }}</template>
            </el-table-column>
            <el-table-column label="Ppk" width="75">
              <template #default="{ row }">{{ fmtNum(row.stats.ppk) }}</template>
            </el-table-column>
            <el-table-column label="超差" width="65">
              <template #default="{ row }">
                <span :class="{ 'text-danger': row.stats.outOfSpecCount > 0 }">{{ row.stats.outOfSpecCount }}</span>
              </template>
            </el-table-column>
            <el-table-column label="判定" width="100">
              <template #default="{ row }">
                <el-tag size="small" :type="spcJudgementType(row.judgement)">{{ spcJudgementLabel(row.judgement) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="趋势告警" min-width="190">
              <template #default="{ row }">
                <el-tag
                  v-for="alert in row.alerts"
                  :key="alert.code"
                  size="small"
                  :type="spcAlertType(alert.level)"
                  class="spc-alert-tag"
                  :title="alert.message"
                >{{ spcAlertLabel(alert.code) }}</el-tag>
                <span v-if="!row.alerts.length" class="muted">正常</span>
              </template>
            </el-table-column>
          </el-table>

          <div v-if="selectedSpc" class="spc-chart-panel">
            <div class="spc-chart-head">
              <div>
                <strong>{{ selectedSpc.characteristicNo }} {{ selectedSpc.name }}</strong>
                <span class="muted"> · 公差 {{ spcToleranceText(selectedSpc) }} · 单位 {{ selectedSpc.unit || '-' }}</span>
              </div>
              <el-tag size="small" :type="spcJudgementType(selectedSpc.judgement)">
                Cpk {{ fmtNum(selectedSpc.stats.cpk) }} · {{ spcJudgementLabel(selectedSpc.judgement) }}
              </el-tag>
            </div>

            <div class="spc-chart-title">X̄ 控制图（子组均值）</div>
            <svg v-if="spcChart" :viewBox="`0 0 ${SPC_CHART.width} ${SPC_CHART.height}`" class="spc-chart">
              <rect
                :x="spcChart.plot.left"
                :y="spcChart.plot.top"
                :width="spcChart.plot.width"
                :height="spcChart.plot.height"
                fill="#fafafa"
                stroke="#ebeef5"
              />
              <line
                v-for="line in spcChart.hLines"
                :key="line.key"
                :x1="spcChart.plot.left"
                :x2="spcChart.plot.left + spcChart.plot.width"
                :y1="line.y"
                :y2="line.y"
                :stroke="line.color"
                :stroke-dasharray="line.dash"
                stroke-width="1"
              />
              <text
                v-for="line in spcChart.hLines"
                :key="`${line.key}-label`"
                :x="spcChart.plot.left - 6"
                :y="line.y + 4"
                text-anchor="end"
                class="spc-axis-label"
                :fill="line.color"
              >{{ line.label }}</text>
              <polyline :points="spcChart.line" fill="none" stroke="#409eff" stroke-width="2" />
              <circle
                v-for="point in spcChart.points"
                :key="`mean-${point.index}`"
                :cx="point.x"
                :cy="point.y"
                :r="point.out ? 4.5 : 3"
                :fill="point.out ? '#f56c6c' : '#409eff'"
              >
                <title>#{{ point.index + 1 }} 均值 {{ fmtNum(point.value, 3) }}</title>
              </circle>
              <text
                v-for="label in spcChart.xLabels"
                :key="`x-${label.index}`"
                :x="label.x"
                :y="spcChart.plot.top + spcChart.plot.height + 16"
                text-anchor="middle"
                class="spc-axis-label"
              >{{ label.label }}</text>
            </svg>
            <el-empty v-else description="无子组数据" :image-size="60" />

            <div class="spc-chart-title">R 控制图（子组极差）</div>
            <svg v-if="spcRangeChart" :viewBox="`0 0 ${SPC_RANGE_CHART.width} ${SPC_RANGE_CHART.height}`" class="spc-chart spc-range-chart">
              <rect
                :x="spcRangeChart.plot.left"
                :y="spcRangeChart.plot.top"
                :width="spcRangeChart.plot.width"
                :height="spcRangeChart.plot.height"
                fill="#fafafa"
                stroke="#ebeef5"
              />
              <line
                v-for="line in spcRangeChart.hLines"
                :key="line.key"
                :x1="spcRangeChart.plot.left"
                :x2="spcRangeChart.plot.left + spcRangeChart.plot.width"
                :y1="line.y"
                :y2="line.y"
                :stroke="line.color"
                :stroke-dasharray="line.dash"
                stroke-width="1"
              />
              <text
                v-for="line in spcRangeChart.hLines"
                :key="`${line.key}-label`"
                :x="spcRangeChart.plot.left - 6"
                :y="line.y + 4"
                text-anchor="end"
                class="spc-axis-label"
                :fill="line.color"
              >{{ line.label }}</text>
              <polyline :points="spcRangeChart.line" fill="none" stroke="#909399" stroke-width="2" />
              <circle
                v-for="point in spcRangeChart.points"
                :key="`range-${point.index}`"
                :cx="point.x"
                :cy="point.y"
                r="3"
                fill="#909399"
              >
                <title>#{{ point.index + 1 }} 极差 {{ fmtNum(point.value, 3) }}</title>
              </circle>
            </svg>
            <el-empty v-else description="无子组数据" :image-size="60" />

            <el-table :data="selectedSpc.series" size="small" max-height="220" class="spc-subgroup-table">
              <el-table-column label="子组" width="70">
                <template #default="{ row }">#{{ row.index }}</template>
              </el-table-column>
              <el-table-column prop="inspectionNo" label="检验单" width="160" />
              <el-table-column label="检验时间" width="170">
                <template #default="{ row }">{{ formatTime(row.inspectedAt) }}</template>
              </el-table-column>
              <el-table-column prop="n" label="读数" width="70" />
              <el-table-column label="均值" width="100">
                <template #default="{ row }">{{ fmtNum(row.mean, 3) }}</template>
              </el-table-column>
              <el-table-column label="极差" width="100">
                <template #default="{ row }">{{ fmtNum(row.range, 3) }}</template>
              </el-table-column>
              <el-table-column label="最小/最大" width="130">
                <template #default="{ row }">{{ fmtNum(row.min, 3) }} / {{ fmtNum(row.max, 3) }}</template>
              </el-table-column>
              <el-table-column label="判定" width="90">
                <template #default="{ row }">
                  <el-tag size="small" :type="row.outOfSpec ? 'danger' : 'success'">{{ row.outOfSpec ? '超差' : '受控' }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </div>
          <el-empty v-else description="选择特性查看控制图与趋势" />
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="不合格品 NCR" name="ncr">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>不合格品处理单</span>
              <div class="header-actions">
                <el-select v-model="ncrStatusFilter" placeholder="全部状态" clearable size="small" style="width: 150px" @change="fetchNcrs">
                  <el-option label="待处理 OPEN" value="OPEN" />
                  <el-option label="评审中 IN_REVIEW" value="IN_REVIEW" />
                  <el-option label="已处置 DISPOSITIONED" value="DISPOSITIONED" />
                  <el-option label="已关闭 CLOSED" value="CLOSED" />
                </el-select>
                <el-button size="small" :icon="Refresh" @click="fetchNcrs">刷新</el-button>
              </div>
            </div>
          </template>
          <el-table :data="ncrs" v-loading="ncrLoading">
            <el-table-column prop="ncrNo" label="NCR 编号" width="150" />
            <el-table-column label="来源工单" width="170">
              <template #default="{ row }">{{ row.sourceWorkOrder?.workOrderNo || '-' }}</template>
            </el-table-column>
            <el-table-column prop="description" label="问题描述" min-width="200" show-overflow-tooltip />
            <el-table-column label="不合格数" width="90">
              <template #default="{ row }">{{ row.quantity }}</template>
            </el-table-column>
            <el-table-column label="处置方式" width="110">
              <template #default="{ row }">{{ dispositionLabel(row.disposition) }}</template>
            </el-table-column>
            <el-table-column label="返工工单" width="170">
              <template #default="{ row }">
                <div>{{ row.reworkWorkOrder?.workOrderNo || '-' }}</div>
                <div v-if="row.reworkWorkOrder" class="muted">
                  {{ row.reworkWorkOrder.status }}
                </div>
              </template>
            </el-table-column>
            <el-table-column label="复检" width="120">
              <template #default="{ row }">
                <el-tag v-if="row.reinspection" size="small" :type="resultType(row.reinspection.result)">
                  {{ resultLabel(row.reinspection.result) }}
                </el-tag>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="120">
              <template #default="{ row }">
                <el-tag :type="ncrStatusType(row.status)">{{ ncrStatusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="170">
              <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="130" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="row.status !== 'CLOSED'"
                  size="small"
                  link
                  type="primary"
                  @click="openNcrDialog(row)"
                >
                  处理
                </el-button>
                <el-button
                  v-if="row.status !== 'CLOSED'"
                  size="small"
                  link
                  type="success"
                  @click="closeNcr(row)"
                >
                  关闭
                </el-button>
                <span v-if="row.status === 'CLOSED'" class="muted">已关闭</span>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="首件检验 FAI" name="fai">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>AS9102 首件检验报告</span>
              <div class="header-actions">
                <el-select v-model="faiStatusFilter" placeholder="全部状态" clearable size="small" style="width: 150px" @change="fetchFai">
                  <el-option label="草稿 DRAFT" value="DRAFT" />
                  <el-option label="已提交 SUBMITTED" value="SUBMITTED" />
                  <el-option label="已批准 APPROVED" value="APPROVED" />
                  <el-option label="已驳回 REJECTED" value="REJECTED" />
                </el-select>
                <el-button size="small" type="primary" @click="openCreateFai">新建 FAI</el-button>
                <el-button size="small" :icon="Refresh" @click="fetchFai">刷新</el-button>
              </div>
            </div>
          </template>
          <el-table :data="faiList" v-loading="faiLoading">
            <el-table-column prop="faiNo" label="FAI 编号" width="160" />
            <el-table-column label="产品 / 版本" min-width="180">
              <template #default="{ row }">
                {{ row.product?.code }} {{ row.product?.name }}
                <span class="muted">/ {{ row.productRevision?.revisionNo || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="工单" width="180">
              <template #default="{ row }">{{ row.workOrder?.workOrderNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="类型" width="90">
              <template #default="{ row }">{{ faiTypeLabel(row.faiType) }}</template>
            </el-table-column>
            <el-table-column label="特性数" width="90">
              <template #default="{ row }">{{ row._count?.characteristics ?? 0 }}</template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="faiStatusType(row.status)">{{ faiStatusLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="创建时间" width="170">
              <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button size="small" link type="primary" @click="openFaiDetail(row.id)">查看</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="来料检验 IQC" name="iqc">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>来料检验（IQC）</span>
              <div class="header-actions">
                <el-select
                  v-model="iqcStatusFilter"
                  placeholder="全部状态"
                  clearable
                  size="small"
                  style="width: 160px"
                  @change="fetchIqc"
                >
                  <el-option label="待检 PENDING" value="PENDING" />
                  <el-option label="合格 PASSED" value="PASSED" />
                  <el-option label="不合格 FAILED" value="FAILED" />
                  <el-option label="紧急放行 WAIVED" value="WAIVED" />
                </el-select>
                <el-button size="small" :icon="Refresh" @click="fetchIqc">刷新</el-button>
                <el-button size="small" @click="openPlans">检验方案</el-button>
              </div>
            </div>
          </template>
          <el-table :data="iqcList" v-loading="iqcLoading">
            <el-table-column prop="inspectionNo" label="检验单号" width="160" />
            <el-table-column label="采购单" width="160">
              <template #default="{ row }">{{ row.purchaseOrder?.poNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="批次" width="170">
              <template #default="{ row }">{{ row.lot?.lotNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="物料" min-width="180">
              <template #default="{ row }">
                {{ row.lot?.material?.code }} {{ row.lot?.material?.name }}
              </template>
            </el-table-column>
            <el-table-column label="供应商" min-width="140">
              <template #default="{ row }">{{ row.supplier?.name || '-' }}</template>
            </el-table-column>
            <el-table-column label="炉批号" width="130">
              <template #default="{ row }">{{ row.lot?.heatNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="数量" width="110">
              <template #default="{ row }">{{ row.lot?.quantity }} {{ row.lot?.unit }}</template>
            </el-table-column>
            <el-table-column label="检查项" width="100">
              <template #default="{ row }">
                {{ (row.iqcItems || []).filter((item: any) => item.result !== 'PENDING').length }}/{{ (row.iqcItems || []).length }}
              </template>
            </el-table-column>
            <el-table-column label="结论" width="110">
              <template #default="{ row }">
                <el-tag :type="iqcResultType(row.result)">{{ iqcResultLabel(row.result) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="检验时间" width="170">
              <template #default="{ row }">{{ formatTime(row.inspectedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button size="small" link type="primary" @click="openIqcDetail(row)">处理</el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无来料检验记录，需检物料收货后自动生成待检批次" />
            </template>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="批次追溯" name="trace">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>炉批号 / 批次追溯</span>
              <span class="muted">支持批次号、炉批号、工单号、销售订单号</span>
            </div>
          </template>
          <div class="trace-search">
            <el-input
              v-model="traceKeyword"
              placeholder="输入批次号 / 炉批号 / 工单号 / 销售订单号 / 序列号"
              clearable
              style="max-width: 420px"
              @keyup.enter="runTrace"
            />
            <el-button type="primary" :loading="traceLoading" @click="runTrace">追溯</el-button>
            <el-divider direction="vertical" />
            <el-input
              v-model="serialKeyword"
              placeholder="单件序列号 SN-…"
              clearable
              style="max-width: 300px"
              @keyup.enter="runSerialTrace"
            />
            <el-button type="primary" plain :loading="serialLoading" @click="runSerialTrace">单件追溯</el-button>
          </div>

          <el-empty v-if="!traceResult" description="输入关键字开始追溯" />

          <div v-else>
            <el-alert :title="traceTitle" type="success" :closable="false" show-icon class="trace-alert" />

            <el-descriptions
              v-if="traceResult.unit"
              :column="4"
              border
              size="small"
              class="trace-alert"
            >
              <el-descriptions-item label="序列号">
                <strong>{{ traceResult.unit.serialNo }}</strong>
              </el-descriptions-item>
              <el-descriptions-item label="产品">
                {{ traceResult.unit.product?.code }} {{ traceResult.unit.product?.name }}
              </el-descriptions-item>
              <el-descriptions-item label="单件状态">
                <el-tag size="small" :type="unitStatusType(traceResult.unit.status)">
                  {{ unitStatusLabel(traceResult.unit.status) }}
                </el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="完工时间">
                {{ traceResult.unit.completedAt ? formatTime(traceResult.unit.completedAt) : '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="发货单">
                {{ traceResult.shipment?.shipmentNo || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="CoC 编号">
                {{ traceResult.cocNo || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="客户">
                {{ traceResult.shipment?.salesOrder?.customer?.name || '-' }}
              </el-descriptions-item>
              <el-descriptions-item label="运单号">
                {{ traceResult.shipment?.logisticsNo || '-' }}
              </el-descriptions-item>
            </el-descriptions>

            <el-row :gutter="12" class="trace-stats">
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.lotCount }}</div><div class="stat-label">材料批次</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.workOrderCount }}</div><div class="stat-label">工单</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.productionOrderCount }}</div><div class="stat-label">生产订单</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.salesOrderCount }}</div><div class="stat-label">销售订单</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.inspectionCount }}</div><div class="stat-label">检验记录</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.nonconformanceCount }}</div><div class="stat-label">NCR</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.shipmentCount }}</div><div class="stat-label">发货单</div></div>
              </el-col>
              <el-col :span="3">
                <div class="stat"><div class="stat-value">{{ traceResult.summary.invoiceCount }}</div><div class="stat-label">发票</div></div>
              </el-col>
            </el-row>

            <div v-if="traceResult.lots.length" class="trace-section">
              <h4>材料批次</h4>
              <el-table :data="traceResult.lots" size="small">
                <el-table-column prop="lotNo" label="批次号" width="150" />
                <el-table-column label="物料" min-width="180">
                  <template #default="{ row }">{{ row.material?.code }} {{ row.material?.name }}</template>
                </el-table-column>
                <el-table-column prop="heatNo" label="炉批号" width="140" />
                <el-table-column label="化学成分报告" width="130">
                  <template #default="{ row }">
                    <el-link v-if="row.chemistryReportUrl" :href="row.chemistryReportUrl" target="_blank" type="primary">
                      查看报告
                    </el-link>
                    <span v-else class="muted">-</span>
                  </template>
                </el-table-column>
                <el-table-column prop="quantity" label="数量" width="90" />
                <el-table-column prop="location" label="库位" width="110" />
                <el-table-column prop="status" label="状态" width="100" />
              </el-table>
            </div>

            <div v-if="traceResult.workOrders.length" class="trace-section">
              <h4>工单链路</h4>
              <el-table :data="traceResult.workOrders" size="small">
                <el-table-column prop="workOrderNo" label="工单号" width="180" />
                <el-table-column label="产品" min-width="160">
                  <template #default="{ row }">{{ row.product?.code }} {{ row.product?.name }}</template>
                </el-table-column>
                <el-table-column prop="operationName" label="工序" width="120" />
                <el-table-column label="绑定批次" width="140">
                  <template #default="{ row }">{{ row.materialLot?.lotNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="销售订单" width="160">
                  <template #default="{ row }">{{ row.salesOrder?.orderNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="设备" width="130">
                  <template #default="{ row }">{{ row.equipment?.name || '-' }}</template>
                </el-table-column>
                <el-table-column label="操作员" width="100">
                  <template #default="{ row }">{{ row.employee?.name || '-' }}</template>
                </el-table-column>
                <el-table-column label="状态" width="110">
                  <template #default="{ row }">
                    <el-tag size="small">{{ row.status }}</el-tag>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.lotConsumptions?.length" class="trace-section">
              <h4>材料批次消耗</h4>
              <el-table :data="traceResult.lotConsumptions" size="small">
                <el-table-column label="工单号" width="180">
                  <template #default="{ row }">{{ row.workOrder?.workOrderNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="批次号" width="170">
                  <template #default="{ row }">{{ row.materialLot?.lotNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="物料" min-width="160">
                  <template #default="{ row }">
                    {{ row.materialLot?.material?.code }} {{ row.materialLot?.material?.name }}
                  </template>
                </el-table-column>
                <el-table-column label="炉批号" width="130">
                  <template #default="{ row }">{{ row.materialLot?.heatNo || '-' }}</template>
                </el-table-column>
                <el-table-column prop="quantity" label="消耗数量" width="100" />
                <el-table-column label="消耗时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.consumedAt) }}</template>
                </el-table-column>
                <el-table-column label="备注" min-width="130">
                  <template #default="{ row }">{{ row.remarks || '-' }}</template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.productionOrders.length" class="trace-section">
              <h4>生产订单</h4>
              <el-table :data="traceResult.productionOrders" size="small">
                <el-table-column prop="productionNo" label="生产订单号" width="200" />
                <el-table-column prop="plannedQty" label="计划数量" width="100" />
                <el-table-column prop="actualQty" label="实际数量" width="100" />
                <el-table-column prop="status" label="状态" width="120" />
              </el-table>
            </div>

            <div v-if="traceResult.salesOrders.length" class="trace-section">
              <h4>销售订单与客户</h4>
              <el-table :data="traceResult.salesOrders" size="small">
                <el-table-column prop="orderNo" label="销售订单号" width="180" />
                <el-table-column label="客户" min-width="180">
                  <template #default="{ row }">{{ row.customer?.name || '-' }}</template>
                </el-table-column>
                <el-table-column label="产品" min-width="160">
                  <template #default="{ row }">{{ row.product?.code }} {{ row.product?.name }}</template>
                </el-table-column>
                <el-table-column prop="quantity" label="数量" width="90" />
                <el-table-column prop="status" label="状态" width="110" />
              </el-table>
            </div>

            <div v-if="traceResult.inspections.length" class="trace-section">
              <h4>检验记录</h4>
              <el-table :data="traceResult.inspections" size="small">
                <el-table-column prop="inspectionNo" label="检验单号" width="170" />
                <el-table-column prop="inspectionType" label="检验类型" width="120" />
                <el-table-column label="结果" width="100">
                  <template #default="{ row }">
                    <el-tag size="small" :type="resultType(row.result)">{{ resultLabel(row.result) }}</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="缺陷数" width="90">
                  <template #default="{ row }">{{ row.defects?.length || 0 }}</template>
                </el-table-column>
                <el-table-column label="检验时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.inspectedAt) }}</template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.nonconformances.length" class="trace-section">
              <h4>不合格品 NCR</h4>
              <el-table :data="traceResult.nonconformances" size="small">
                <el-table-column prop="ncrNo" label="NCR 编号" width="160" />
                <el-table-column prop="description" label="问题描述" min-width="220" show-overflow-tooltip />
                <el-table-column label="处置方式" width="120">
                  <template #default="{ row }">{{ dispositionLabel(row.disposition) }}</template>
                </el-table-column>
                <el-table-column label="状态" width="110">
                  <template #default="{ row }">
                    <el-tag size="small" :type="ncrStatusType(row.status)">{{ row.status }}</el-tag>
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.shipments.length" class="trace-section">
              <h4>发货记录</h4>
              <el-table :data="traceResult.shipments" size="small">
                <el-table-column prop="shipmentNo" label="发货单号" width="170" />
                <el-table-column prop="status" label="状态" width="120" />
                <el-table-column prop="trackingNo" label="运单号" width="160" />
                <el-table-column label="发货时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.shippedAt) }}</template>
                </el-table-column>
                <el-table-column label="签收时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.signedAt) }}</template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.shipmentItems?.length" class="trace-section">
              <h4>发货批次 / 序列号</h4>
              <el-table :data="traceResult.shipmentItems" size="small">
                <el-table-column label="发货单号" width="170">
                  <template #default="{ row }">{{ row.shipment?.shipmentNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="工单号" width="170">
                  <template #default="{ row }">{{ row.workOrder?.workOrderNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="成品批次号" width="150">
                  <template #default="{ row }">{{ row.lotNo || '-' }}</template>
                </el-table-column>
                <el-table-column label="序列号" width="140">
                  <template #default="{ row }">{{ row.serialNo || '-' }}</template>
                </el-table-column>
                <el-table-column prop="quantity" label="数量" width="90" />
                <el-table-column label="发货时间" width="170">
                  <template #default="{ row }">{{ formatTime(row.shipment?.shippedAt) }}</template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.invoices.length" class="trace-section">
              <h4>发票</h4>
              <el-table :data="traceResult.invoices" size="small">
                <el-table-column prop="invoiceNo" label="发票号" width="170" />
                <el-table-column prop="totalAmount" label="价税合计" width="120" />
                <el-table-column prop="status" label="状态" width="120" />
                <el-table-column label="到期日" width="140">
                  <template #default="{ row }">{{ formatTime(row.dueDate) }}</template>
                </el-table-column>
              </el-table>
            </div>

            <div v-if="traceResult.outsourcingOrders.length" class="trace-section">
              <h4>外协记录</h4>
              <el-table :data="traceResult.outsourcingOrders" size="small">
                <el-table-column prop="orderNo" label="外协单号" width="170" />
                <el-table-column label="供应商" min-width="160">
                  <template #default="{ row }">{{ row.supplier?.name || '-' }}</template>
                </el-table-column>
                <el-table-column prop="status" label="状态" width="120" />
                <el-table-column label="预计回厂" width="140">
                  <template #default="{ row }">{{ formatTime(row.expectedReturnAt) }}</template>
                </el-table-column>
              </el-table>
            </div>
          </div>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="合格证明/假冒件" name="coc">
        <el-card>
          <template #header>
            <div class="card-header">
              <div>
                <span>假冒件防控与合格证明</span>
                <span class="muted" style="margin-left: 8px">
                  要求 CoC 的物料须登记并校验证书后才能 IQC 合格放行；发现可疑件立即隔离
                </span>
              </div>
              <div class="header-actions">
                <el-button size="small" :icon="Refresh" @click="fetchCocAll">刷新</el-button>
                <el-button size="small" type="primary" @click="openCertDialog">登记证书</el-button>
                <el-button size="small" type="danger" @click="openReportDialog">报告可疑件</el-button>
              </div>
            </div>
          </template>

          <div class="section-title">合格证明（CoC / CoA / 检测报告）</div>
          <el-table :data="cocList" v-loading="cocLoading" size="small" border>
            <el-table-column prop="certNo" label="证书编号" width="160" />
            <el-table-column label="类型" width="120">
              <template #default="{ row }">{{ certTypeLabel(row.certType) }}</template>
            </el-table-column>
            <el-table-column label="批次" width="190">
              <template #default="{ row }">{{ row.lot?.lotNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="物料" min-width="150">
              <template #default="{ row }">
                {{ row.lot?.material?.code }} {{ row.lot?.material?.name }}
              </template>
            </el-table-column>
            <el-table-column prop="issuer" label="签发方" min-width="130">
              <template #default="{ row }">{{ row.issuer || '-' }}</template>
            </el-table-column>
            <el-table-column label="签发日期" width="110">
              <template #default="{ row }">{{ formatTime(row.issuedAt).slice(0, 10) }}</template>
            </el-table-column>
            <el-table-column label="校验状态" width="150">
              <template #default="{ row }">
                <el-tag :type="row.verified ? 'success' : 'warning'" size="small">
                  {{ row.verified ? '已校验' : '未校验' }}
                </el-tag>
                <div v-if="row.verified" class="muted">
                  {{ row.verifiedByName || '-' }} {{ formatTime(row.verifiedAt) }}
                </div>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button
                  size="small"
                  link
                  :type="row.verified ? 'warning' : 'success'"
                  @click="toggleCocVerify(row)"
                >
                  {{ row.verified ? '取消校验' : '校验通过' }}
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无合格证明" :image-size="60" />
            </template>
          </el-table>

          <div class="section-title" style="margin-top: 18px">
            <span>假冒件嫌疑报告（SPR）</span>
            <el-select
              v-model="reportStatusFilter"
              size="small"
              clearable
              placeholder="全部状态"
              style="width: 130px; margin-left: 12px"
              @change="fetchReports"
            >
              <el-option label="待处理 OPEN" value="OPEN" />
              <el-option label="已确认 CONFIRMED" value="CONFIRMED" />
              <el-option label="已关闭 CLOSED" value="CLOSED" />
            </el-select>
          </div>
          <el-table :data="reports" v-loading="reportsLoading" size="small" border>
            <el-table-column prop="reportNo" label="报告单号" width="150" />
            <el-table-column label="批次" width="180">
              <template #default="{ row }">{{ row.lot?.lotNo || '-' }}</template>
            </el-table-column>
            <el-table-column label="物料" min-width="140">
              <template #default="{ row }">
                {{ row.lot?.material?.code }} {{ row.lot?.material?.name }}
              </template>
            </el-table-column>
            <el-table-column prop="description" label="可疑描述" min-width="200" show-overflow-tooltip />
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <el-tag :type="reportStatusType(row.status)" size="small">
                  {{ reportStatusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="处置" width="100">
              <template #default="{ row }">{{ sprDispositionLabel(row.disposition) }}</template>
            </el-table-column>
            <el-table-column label="报告" width="150">
              <template #default="{ row }">
                <div>{{ row.reportedByName || '-' }}</div>
                <div class="muted">{{ formatTime(row.reportedAt) }}</div>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button
                  v-if="row.status !== 'CLOSED'"
                  size="small"
                  link
                  type="primary"
                  @click="openCloseReport(row)"
                >
                  处置
                </el-button>
                <span v-else class="muted">
                  {{ row.closedByName || '-' }}
                </span>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="暂无假冒件嫌疑报告" :image-size="60" />
            </template>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <!-- 新建检验 -->
    <el-dialog v-model="inspectionVisible" title="新建检验" width="520px">
      <el-form :model="inspectionForm" label-width="100px">
        <el-form-item label="工单" required>
          <el-select
            v-model="inspectionForm.workOrderId"
            filterable
            placeholder="请选择工单"
            style="width: 100%"
            @change="loadInspectionCharacteristics"
          >
            <el-option
              v-for="wo in activeWorkOrders"
              :key="wo.id"
              :label="woOptionLabel(wo)"
              :value="wo.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="检验类型">
          <el-select v-model="inspectionForm.inspectionType" style="width: 100%">
            <el-option label="首件检验" value="FIRST_ARTICLE" />
            <el-option label="过程检验" value="IN_PROCESS" />
            <el-option label="最终检验" value="FINAL" />
            <el-option label="外协回厂检验" value="OUTSOURCING_RETURN" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="inspectionForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <div v-if="inspectionCharacteristics.length" class="characteristic-block">
        <div class="block-title">该工序特性（逐项录入实测值并判定，关键/重要特性不得缺项）</div>
        <el-table :data="inspectionCharacteristics" size="small">
          <el-table-column prop="characteristicNo" label="编号" width="90" />
          <el-table-column prop="name" label="特性" width="110" />
          <el-table-column label="类别" width="80">
            <template #default="{ row }">
              <el-tag :type="characteristicCategoryType(row.category)" size="small">
                {{ characteristicCategoryLabel(row.category) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="requirement" label="规范/公差" min-width="110" />
          <el-table-column label="实测值" width="130">
            <template #default="{ row }">
              <el-input
                v-model="row.measuredValue"
                size="small"
                :placeholder="row.category === 'GENERAL' ? '实测' : '必填'"
              />
            </template>
          </el-table-column>
          <el-table-column label="判定" width="110">
            <template #default="{ row }">
              <el-select v-model="row.result" size="small" placeholder="待判定">
                <el-option label="合格" value="PASSED" />
                <el-option label="不合格" value="FAILED" />
              </el-select>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <el-button @click="inspectionVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitInspection">创建</el-button>
      </template>
    </el-dialog>

    <!-- 判定不合格：填写缺陷 -->
    <el-dialog v-model="defectVisible" title="判定不合格" width="520px">
      <el-form label-width="90px">
        <el-form-item label="检验单">
          <span>{{ currentRecord?.inspectionNo }}</span>
        </el-form-item>
        <el-form-item label="缺陷代码" required>
          <el-input v-model="defectForm.defectCode" placeholder="如 DIM-001" />
        </el-form-item>
        <el-form-item label="缺陷描述" required>
          <el-input v-model="defectForm.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="缺陷数量" required>
          <el-input-number v-model="defectForm.quantity" :min="1" :precision="0" />
        </el-form-item>
        <el-form-item label="严重程度">
          <el-select v-model="defectForm.severity" style="width: 160px">
            <el-option label="轻微" value="MINOR" />
            <el-option label="严重" value="MAJOR" />
            <el-option label="致命" value="CRITICAL" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="defectVisible = false">取消</el-button>
        <el-button type="danger" :loading="submitting" @click="submitDefect">提交并挂起工单</el-button>
      </template>
    </el-dialog>

    <!-- MRB 处置 -->
    <el-dialog v-model="ncrVisible" title="MRB 不合格品处置" width="560px">
      <el-form label-width="100px">
        <el-form-item label="NCR">
          <span>{{ currentNcr?.ncrNo }}</span>
        </el-form-item>
        <el-form-item label="来源工单">
          <span>{{ currentNcr?.sourceWorkOrder?.workOrderNo || '-' }}</span>
        </el-form-item>
        <el-form-item label="问题描述">
          <span>{{ currentNcr?.description }}</span>
        </el-form-item>
        <el-form-item label="不合格数量">
          <span>{{ currentNcr?.quantity }}</span>
        </el-form-item>
        <el-form-item label="处置方式" required>
          <el-select v-model="ncrForm.disposition" style="width: 100%">
            <el-option label="返工 REWORK" value="REWORK" />
            <el-option label="返修 REPAIR" value="REPAIR" />
            <el-option label="让步接收 USE_AS_IS" value="USE_AS_IS" />
            <el-option label="报废 SCRAP" value="SCRAP" />
            <el-option label="退供应商 RETURN_TO_SUPPLIER" value="RETURN_TO_SUPPLIER" />
            <el-option label="降级使用 REGRADE" value="REGRADE" />
          </el-select>
        </el-form-item>
        <el-form-item
          label="评审理由"
          :required="['USE_AS_IS', 'REPAIR', 'REGRADE'].includes(ncrForm.disposition)"
        >
          <el-input
            v-model="ncrForm.reason"
            type="textarea"
            :rows="2"
            placeholder="让步/返修/降级必须填写 MRB 评审理由，其他处置建议说明"
          />
        </el-form-item>
        <el-form-item label="处置数量" required>
          <el-input-number v-model="ncrForm.quantity" :min="0.01" :precision="2" />
        </el-form-item>
        <el-form-item
          v-if="['REWORK', 'REPAIR'].includes(ncrForm.disposition) && !currentNcr?.reworkOrderId"
          label="返工工单"
        >
          <el-checkbox v-model="ncrForm.createReworkOrder">自动创建返工工单并继承源工单路线</el-checkbox>
        </el-form-item>
        <el-form-item v-if="currentNcr?.reworkWorkOrder" label="已建返工单">
          <span>
            {{ currentNcr.reworkWorkOrder.workOrderNo }}（{{ currentNcr.reworkWorkOrder.status }}）
          </span>
        </el-form-item>
        <el-form-item v-if="currentNcr?.reinspection" label="复检结果">
          <el-tag size="small" :type="resultType(currentNcr.reinspection.result)">
            {{ resultLabel(currentNcr.reinspection.result) }}
          </el-tag>
          <span class="muted" style="margin-left: 8px">
            {{ currentNcr.reinspection.inspectionNo }}
          </span>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="['REWORK', 'REPAIR'].includes(ncrForm.disposition)"
        type="info"
        :closable="false"
        show-icon
        title="返工/返修需对返工工单执行复检，复检合格或让步放行后 NCR 自动关闭"
        class="mrb-tip"
      />
      <template #footer>
        <el-button @click="ncrVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitNcr">保存处置</el-button>
      </template>
    </el-dialog>

    <!-- 新建 FAI -->
    <el-dialog v-model="faiVisible" title="新建 FAI 报告" width="560px" destroy-on-close>
      <el-form label-width="100px">
        <el-form-item label="工单" required>
          <el-select
            v-model="faiForm.workOrderId"
            filterable
            placeholder="选择工单，自动带出产品版本与特性"
            style="width: 100%"
          >
            <el-option
              v-for="wo in faiWorkOrders"
              :key="wo.id"
              :label="`${wo.workOrderNo} · ${wo.operationName}`"
              :value="wo.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="FAI 类型">
          <el-select v-model="faiForm.faiType" style="width: 100%">
            <el-option label="全尺寸 FULL" value="FULL" />
            <el-option label="部分 PARTIAL" value="PARTIAL" />
            <el-option label="差异 DELTA" value="DELTA" />
          </el-select>
        </el-form-item>
        <el-form-item label="批次号">
          <el-input v-model="faiForm.lotNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="序列号">
          <el-input v-model="faiForm.serialNo" placeholder="选填" />
        </el-form-item>
        <el-form-item label="首件原因">
          <el-input v-model="faiForm.reason" placeholder="如新零件 / 设计变更 / 工艺变更" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="faiForm.remarks" type="textarea" :rows="2" placeholder="选填" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="faiVisible = false">取消</el-button>
        <el-button type="primary" :loading="faiSubmitting" @click="submitCreateFai">创建</el-button>
      </template>
    </el-dialog>

    <!-- FAI 详情 -->
    <el-drawer v-model="faiDetailVisible" :title="`FAI ${faiDetail?.faiNo || ''}`" size="960px">
      <div v-loading="faiDetailLoading">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="产品">
            {{ faiDetail?.product?.code }} {{ faiDetail?.product?.name }}
          </el-descriptions-item>
          <el-descriptions-item label="版本">
            {{ faiDetail?.productRevision?.revisionNo || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="工单">
            {{ faiDetail?.workOrder?.workOrderNo || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="类型">{{ faiTypeLabel(faiDetail?.faiType) }}</el-descriptions-item>
          <el-descriptions-item label="批次号">{{ faiDetail?.lotNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="序列号">{{ faiDetail?.serialNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="faiStatusType(faiDetail?.status)">
              {{ faiStatusLabel(faiDetail?.status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="首件原因" :span="2">
            {{ faiDetail?.reason || '-' }}
          </el-descriptions-item>
        </el-descriptions>

        <el-alert
          v-if="faiDetail?.rejectReason"
          type="error"
          :closable="false"
          :title="`驳回原因：${faiDetail.rejectReason}`"
          class="mrb-tip"
        />

        <el-divider content-position="left">Form 3 · 特性逐项实测</el-divider>
        <el-table :data="faiDetail?.characteristics || []" border size="small" max-height="320">
          <el-table-column prop="characteristicNo" label="编号" width="90" />
          <el-table-column prop="name" label="特性" min-width="130" />
          <el-table-column prop="requirement" label="要求/公差" min-width="130" />
          <el-table-column label="类别" width="80">
            <template #default="{ row }">{{ characteristicCategoryLabel(row.category) }}</template>
          </el-table-column>
          <el-table-column label="实测值" width="170">
            <template #default="{ row }">
              <el-input
                v-if="faiEditable"
                v-model="row.measuredValues"
                size="small"
                placeholder="实测值"
              />
              <span v-else>{{ row.measuredValues || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="判定" width="120">
            <template #default="{ row }">
              <el-select v-if="faiEditable" v-model="row.result" size="small">
                <el-option label="待判定" value="PENDING" />
                <el-option label="合格" value="PASSED" />
                <el-option label="不合格" value="FAILED" />
              </el-select>
              <el-tag v-else size="small" :type="resultType(row.result)">
                {{ resultLabel(row.result) }}
              </el-tag>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="该版本未配置工程特性，请先在工程页维护特性清单" :image-size="50" />
          </template>
        </el-table>

        <el-divider content-position="left">Form 2 · 材料 / 特殊过程</el-divider>
        <el-table :data="faiDetail?.processes || []" border size="small">
          <el-table-column prop="name" label="过程" min-width="150" />
          <el-table-column prop="specification" label="规范" min-width="140" />
          <el-table-column label="合格证号" width="150">
            <template #default="{ row }">
              <el-input v-if="faiEditable" v-model="row.certificateNo" size="small" />
              <span v-else>{{ row.certificateNo || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="符合性" width="120">
            <template #default="{ row }">
              <el-select v-if="faiEditable" v-model="row.result" size="small">
                <el-option label="待判定" value="PENDING" />
                <el-option label="合格" value="PASSED" />
                <el-option label="不合格" value="FAILED" />
              </el-select>
              <el-tag v-else size="small" :type="resultType(row.result)">
                {{ resultLabel(row.result) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="备注" min-width="130">
            <template #default="{ row }">
              <el-input v-if="faiEditable" v-model="row.remarks" size="small" />
              <span v-else>{{ row.remarks || '-' }}</span>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无过程记录" :image-size="50" />
          </template>
        </el-table>

        <div class="fai-actions">
          <el-button v-if="faiEditable" type="primary" :loading="faiSaving" @click="saveFaiRows">
            保存填写
          </el-button>
          <el-button v-if="faiEditable" type="success" :loading="faiActing" @click="submitFai">
            提交审批
          </el-button>
          <template v-if="faiDetail?.status === 'SUBMITTED'">
            <el-button type="success" :loading="faiActing" @click="approveFai">批准 FAI</el-button>
            <el-button type="danger" :loading="faiActing" @click="rejectFai">驳回</el-button>
          </template>
        </div>
      </div>
    </el-drawer>

    <!-- 来料检验处理 -->
    <el-drawer
      v-model="iqcDetailVisible"
      :title="`来料检验 ${iqcDetail?.inspectionNo || ''}`"
      size="700px"
    >
      <div v-loading="iqcDetailLoading">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="检验单号">{{ iqcDetail?.inspectionNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="采购单">{{ iqcDetail?.purchaseOrder?.poNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="供应商">{{ iqcDetail?.supplier?.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="批次">{{ iqcDetail?.lot?.lotNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="物料">
            {{ iqcDetail?.lot?.material?.code }} {{ iqcDetail?.lot?.material?.name }}
          </el-descriptions-item>
          <el-descriptions-item label="炉批号">{{ iqcDetail?.lot?.heatNo || '-' }}</el-descriptions-item>
          <el-descriptions-item label="数量">
            {{ iqcDetail?.lot?.quantity }} {{ iqcDetail?.lot?.unit }}
          </el-descriptions-item>
          <el-descriptions-item label="抽样方案">{{ iqcDetail?.iqcSamplingPlan || '-' }}</el-descriptions-item>
          <el-descriptions-item label="检验人">{{ iqcDetail?.inspectorName || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态 / 结论">
            <el-tag :type="iqcResultType(iqcDetail?.result)" size="small">
              {{ iqcResultLabel(iqcDetail?.result) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ iqcDetail?.remarks || '-' }}</el-descriptions-item>
          <el-descriptions-item v-if="iqcDetail?.iqcWaiveReason" label="紧急放行理由" :span="2">
            {{ iqcDetail?.iqcWaiveReason }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="iqc-section-head">
          <span class="block-title">检查项</span>
          <div v-if="iqcEditable" class="header-actions">
            <el-button size="small" type="primary" @click="openIqcAddItem">新增检查项</el-button>
            <el-button size="small" @click="saveIqcItems">保存检查项</el-button>
          </div>
        </div>
        <el-table :data="iqcDetail?.iqcItems || []" border size="small">
          <el-table-column prop="itemName" label="检查项" min-width="130" />
          <el-table-column prop="specification" label="规范" min-width="120" />
          <el-table-column prop="sampleQty" label="样本数" width="80" />
          <el-table-column label="实测值" width="160">
            <template #default="{ row }">
              <el-input
                v-if="iqcEditable"
                v-model="row.measuredValues"
                size="small"
                placeholder="实测值"
                @change="row._dirty = true"
              />
              <span v-else>{{ row.measuredValues || '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="判定" width="120">
            <template #default="{ row }">
              <el-select v-if="iqcEditable" v-model="row.result" size="small" @change="row._dirty = true">
                <el-option label="待判定" value="PENDING" />
                <el-option label="合格" value="PASSED" />
                <el-option label="不合格" value="FAILED" />
              </el-select>
              <el-tag v-else size="small" :type="iqcResultType(row.result)">
                {{ iqcItemResultLabel(row.result) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="iqcEditable" label="操作" width="70">
            <template #default="{ row }">
              <el-button size="small" type="danger" link @click="removeIqcItem(row)">删除</el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无检查项，可手动新增" :image-size="50" />
          </template>
        </el-table>
      </div>
      <template #footer>
        <div class="iqc-footer">
          <el-input
            v-model="iqcRemarks"
            type="textarea"
            :rows="2"
            :disabled="!iqcEditable"
            placeholder="检验备注（选填）"
          />
          <div v-if="iqcEditable" class="iqc-footer-actions">
            <el-button type="success" :loading="iqcActing" @click="completeIqc('PASSED')">合格放行</el-button>
            <el-button type="danger" :loading="iqcActing" @click="completeIqc('FAILED')">不合格拒收</el-button>
            <el-button type="warning" :loading="iqcActing" @click="completeIqc('WAIVED')">紧急放行</el-button>
          </div>
        </div>
      </template>
    </el-drawer>

    <!-- 新增检查项 -->
    <el-dialog v-model="iqcAddItemVisible" title="新增检查项" width="520px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="检查项" required>
          <el-input v-model="iqcAddItemForm.itemName" placeholder="如 外观、尺寸、材质证明" />
        </el-form-item>
        <el-form-item label="规范">
          <el-input v-model="iqcAddItemForm.specification" placeholder="选填，如 公差 ±0.02 / ASTM B209" />
        </el-form-item>
        <el-form-item label="样本数">
          <el-input-number v-model="iqcAddItemForm.sampleQty" :min="1" :precision="0" />
        </el-form-item>
        <el-form-item label="实测值">
          <el-input v-model="iqcAddItemForm.measuredValues" placeholder="选填" />
        </el-form-item>
        <el-form-item label="判定">
          <el-select v-model="iqcAddItemForm.result" style="width: 160px">
            <el-option label="待判定" value="PENDING" />
            <el-option label="合格" value="PASSED" />
            <el-option label="不合格" value="FAILED" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="iqcAddItemVisible = false">取消</el-button>
        <el-button type="primary" :loading="iqcAddItemSaving" @click="submitIqcItem">确定</el-button>
      </template>
    </el-dialog>

    <!-- 检验方案 -->
    <el-dialog v-model="planVisible" title="来料检验方案" width="900px">
      <div class="plan-toolbar">
        <span class="muted">按物料维护方案，优先匹配供应商专属方案，其次物料通用方案</span>
        <div class="header-actions">
          <el-button size="small" type="primary" @click="openPlanForm">新增方案</el-button>
          <el-button size="small" :icon="Refresh" @click="fetchPlans">刷新</el-button>
        </div>
      </div>
      <el-table :data="plans" v-loading="planLoading" border size="small">
        <el-table-column label="物料" min-width="170">
          <template #default="{ row }">{{ materialLabel(row.materialId) }}</template>
        </el-table-column>
        <el-table-column label="供应商" width="150">
          <template #default="{ row }">{{ supplierLabel(row.supplierId) }}</template>
        </el-table-column>
        <el-table-column label="是否需检" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="row.iqcRequired ? 'warning' : 'info'">
              {{ row.iqcRequired ? '需检' : '免检' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="samplingPlan" label="抽样方案" min-width="140" />
        <el-table-column label="检查项" min-width="200">
          <template #default="{ row }">{{ checklistPreview(row.checklist) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80">
          <template #default="{ row }">
            <el-button
              size="small"
              link
              type="danger"
              :disabled="row.status !== 'ACTIVE'"
              @click="deactivatePlan(row)"
            >
              停用
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无检验方案" />
        </template>
      </el-table>
    </el-dialog>

    <!-- 新增检验方案 -->
    <el-dialog v-model="planFormVisible" title="新增检验方案" width="520px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="物料" required>
          <el-select v-model="planForm.materialId" filterable placeholder="请选择物料" style="width: 100%">
            <el-option
              v-for="material in materials"
              :key="material.id"
              :label="`${material.code} ${material.name}`"
              :value="material.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="供应商">
          <el-select v-model="planForm.supplierId" filterable clearable placeholder="不选则适用所有供应商" style="width: 100%">
            <el-option
              v-for="supplier in suppliers"
              :key="supplier.id"
              :label="`${supplier.name}（${supplier.code}）`"
              :value="supplier.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="是否需检">
          <el-switch v-model="planForm.iqcRequired" />
        </el-form-item>
        <el-form-item label="抽样方案">
          <el-input v-model="planForm.samplingPlan" placeholder="如 GB/T 2828.1 一般检验水平 II" />
        </el-form-item>
        <el-form-item label="检查项">
          <el-input
            v-model="planForm.checklist"
            type="textarea"
            :rows="4"
            placeholder="每行一项，如：外观&#10;尺寸&#10;材质证明"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="planFormVisible = false">取消</el-button>
        <el-button type="primary" :loading="planSaving" @click="submitPlan">保存</el-button>
      </template>
    </el-dialog>
    <!-- 登记合格证明 -->
    <el-dialog v-model="certDialogVisible" title="登记合格证明" width="520px" append-to-body destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="批次" required>
          <el-select v-model="certForm.lotId" filterable placeholder="请选择材料批次" style="width: 100%">
            <el-option
              v-for="lot in cocLots"
              :key="lot.id"
              :label="`${lot.lotNo} · ${lot.material?.code || ''} ${lot.material?.name || ''}`"
              :value="lot.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="证书类型">
          <el-select v-model="certForm.certType" style="width: 100%">
            <el-option label="CoC 合格证明" value="COC" />
            <el-option label="CoA 分析证书" value="COA" />
            <el-option label="检测报告" value="TEST_REPORT" />
          </el-select>
        </el-form-item>
        <el-form-item label="证书编号" required>
          <el-input v-model="certForm.certNo" placeholder="如 COC-2026-001" />
        </el-form-item>
        <el-form-item label="签发方">
          <el-input v-model="certForm.issuer" placeholder="选填，如 原厂/检测机构" />
        </el-form-item>
        <el-form-item label="签发日期">
          <el-date-picker v-model="certForm.issuedAt" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="certForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="certDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="certSaving" @click="submitCert">保存</el-button>
      </template>
    </el-dialog>

    <!-- 报告可疑件 -->
    <el-dialog v-model="reportDialogVisible" title="报告假冒件嫌疑" width="520px" append-to-body destroy-on-close>
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        title="提交后该批次立即置为「隔离 QUARANTINE」并打上假冒件嫌疑标记，需完成调查处置后才能关闭。"
        style="margin-bottom: 12px"
      />
      <el-form label-width="90px">
        <el-form-item label="批次" required>
          <el-select v-model="reportForm.lotId" filterable placeholder="请选择材料批次" style="width: 100%">
            <el-option
              v-for="lot in cocLots"
              :key="lot.id"
              :label="`${lot.lotNo} · ${lot.material?.code || ''} ${lot.material?.name || ''}`"
              :value="lot.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="可疑描述" required>
          <el-input
            v-model="reportForm.description"
            type="textarea"
            :rows="3"
            placeholder="如：包装标识与批次不符 / 证书编号无法在 OEM 官网核验 / 来源为经纪商"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reportDialogVisible = false">取消</el-button>
        <el-button type="danger" :loading="reportSaving" @click="submitReport">提交并隔离</el-button>
      </template>
    </el-dialog>

    <!-- 可疑件处置 -->
    <el-dialog v-model="closeDialogVisible" title="可疑件调查处置" width="540px" append-to-body destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="报告单号">{{ currentReport?.reportNo }}</el-form-item>
        <el-form-item label="批次">{{ currentReport?.lot?.lotNo }}</el-form-item>
        <el-form-item label="处理结果">
          <el-radio-group v-model="closeForm.status">
            <el-radio value="CONFIRMED">确认假冒（继续调查）</el-radio>
            <el-radio value="CLOSED">关闭并处置</el-radio>
          </el-radio-group>
        </el-form-item>
        <template v-if="closeForm.status === 'CLOSED'">
          <el-form-item label="处置方式" required>
            <el-select v-model="closeForm.disposition" style="width: 100%">
              <el-option label="继续隔离 QUARANTINE" value="QUARANTINE" />
              <el-option label="退货 RETURN" value="RETURN" />
              <el-option label="报废 SCRAP" value="SCRAP" />
              <el-option label="调查放行 RELEASE" value="RELEASE" />
            </el-select>
          </el-form-item>
          <el-form-item label="处置说明">
            <el-input v-model="closeForm.remarks" type="textarea" :rows="3" placeholder="选填，如调查结论、批准依据" />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="closeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="closeSaving" @click="submitCloseReport">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import {
  qualityApi,
  faiApi,
  traceabilityApi,
  productionOrderApi,
  engineeringApi,
  iqcApi,
  materialApi,
  supplierApi,
  cocApi,
  inventoryApi,
} from '../../api'

const route = useRoute()
const validTabs = ['inspections','spc','ncr','fai','iqc','trace','coc']
const tabFromQuery = route.query.tab as string
const activeTab = ref(validTabs.includes(tabFromQuery) ? tabFromQuery : 'inspections')
const loading = ref(false)
const ncrLoading = ref(false)
const submitting = ref(false)
const inspections = ref<any[]>([])
const ncrs = ref<any[]>([])
const ncrStatusFilter = ref('')

// SPC 过程能力与趋势监控
const spcLoading = ref(false)
const spcItems = ref<any[]>([])
const spcSummary = ref<any>(null)
const spcKeyword = ref('')
const spcOperationNo = ref('')
const spcDateRange = ref<[string, string] | null>(null)
const selectedSpc = ref<any>(null)

const SPC_CHART = { width: 900, height: 320, left: 74, right: 24, top: 24, bottom: 34 }
const SPC_RANGE_CHART = { width: 900, height: 200, left: 74, right: 24, top: 20, bottom: 30 }

const filteredSpcItems = computed(() => {
  const keyword = spcKeyword.value.trim().toLowerCase()
  return spcItems.value.filter((item) => {
    if (keyword && !`${item.characteristicNo} ${item.name}`.toLowerCase().includes(keyword)) {
      return false
    }
    return true
  })
})

function fmtNum(value: any, digits = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '-'
  return Number(value).toFixed(digits)
}

function spcJudgementLabel(judgement: string) {
  return (
    {
      EXCELLENT: '优秀',
      CAPABLE: '能力充足',
      MARGINAL: '能力临界',
      INCAPABLE: '能力不足',
      NO_LIMIT: '无公差',
      INSUFFICIENT: '样本不足',
      NO_VARIATION: '无变差',
    } as Record<string, string>
  )[judgement] || judgement || '-'
}

function spcJudgementType(judgement: string) {
  return (
    {
      EXCELLENT: 'success',
      CAPABLE: 'success',
      MARGINAL: 'warning',
      INCAPABLE: 'danger',
      NO_LIMIT: 'info',
      INSUFFICIENT: 'info',
      NO_VARIATION: 'warning',
    } as Record<string, string>
  )[judgement] || 'info'
}

function spcAlertType(level: string) {
  return ({ INFO: 'info', WARN: 'warning', ERROR: 'danger' } as Record<string, string>)[level] || 'info'
}

function spcAlertLabel(code: string) {
  return (
    {
      OUT_OF_SPEC: '超差',
      OUT_OF_CONTROL: '失控',
      SHIFT_7: '连续偏移',
      TREND_6: '单调趋势',
      CAPABILITY_LOW: '能力不足',
      SAMPLE_SMALL: '样本偏少',
    } as Record<string, string>
  )[code] || code
}

function spcToleranceText(item: any) {
  if (item.lowerLimit !== null && item.lowerLimit !== undefined && item.upperLimit !== null && item.upperLimit !== undefined) {
    return `${fmtNum(item.lowerLimit, 3)} ~ ${fmtNum(item.upperLimit, 3)}`
  }
  if (item.upperLimit !== null && item.upperLimit !== undefined) return `≤ ${fmtNum(item.upperLimit, 3)}`
  if (item.lowerLimit !== null && item.lowerLimit !== undefined) return `≥ ${fmtNum(item.lowerLimit, 3)}`
  if (item.nominalValue !== null && item.nominalValue !== undefined) return `名义 ${fmtNum(item.nominalValue, 3)}`
  return '未定义'
}

function selectSpcItem(row: any) {
  if (row) selectedSpc.value = row
}

async function fetchSpc() {
  spcLoading.value = true
  try {
    const params: any = {}
    if (spcOperationNo.value.trim()) params.operationNo = spcOperationNo.value.trim()
    if (spcDateRange.value?.length === 2) {
      params.from = spcDateRange.value[0]
      params.to = spcDateRange.value[1]
    }
    const res = await qualityApi.spcCapability(params)
    spcItems.value = res.data?.items || []
    spcSummary.value = res.data?.summary || null
    const kept = spcItems.value.find(
      (item: any) => item.characteristicId === selectedSpc.value?.characteristicId,
    )
    selectedSpc.value = kept || spcItems.value[0] || null
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    spcLoading.value = false
  }
}

function buildChartGeometry(
  values: number[],
  guides: { value: number | null | undefined; color: string; dash: string; label: string }[],
  config: { width: number; height: number; left: number; right: number; top: number; bottom: number },
) {
  const clean = values.filter((value) => Number.isFinite(value))
  if (!clean.length) return null
  const guideValues = guides
    .map((guide) => guide.value)
    .filter((value): value is number => value !== null && value !== undefined && Number.isFinite(value))
  let min = Math.min(...clean, ...guideValues)
  let max = Math.max(...clean, ...guideValues)
  if (max - min < 1e-9) {
    min -= 1
    max += 1
  }
  const padding = (max - min) * 0.08
  min -= padding
  max += padding
  const plot = {
    left: config.left,
    top: config.top,
    width: config.width - config.left - config.right,
    height: config.height - config.top - config.bottom,
  }
  const xAt = (index: number) =>
    plot.left + (values.length === 1 ? plot.width / 2 : (index / (values.length - 1)) * plot.width)
  const yAt = (value: number) => plot.top + ((max - value) / (max - min)) * plot.height
  const step = Math.max(1, Math.ceil(values.length / 10))
  return {
    plot,
    points: values.map((value, index) => ({ index, value, x: xAt(index), y: yAt(value) })),
    line: values.map((value, index) => `${xAt(index)},${yAt(value)}`).join(' '),
    hLines: guides
      .filter((guide) => guide.value !== null && guide.value !== undefined && Number.isFinite(guide.value))
      .map((guide, index) => ({
        key: `${guide.label}-${index}`,
        y: yAt(guide.value as number),
        color: guide.color,
        dash: guide.dash,
        label: guide.label,
      })),
    xLabels: values
      .map((_, index) => ({ index, x: xAt(index), label: `#${index + 1}` }))
      .filter((label) => label.index % step === 0 || label.index === values.length - 1),
  }
}

const spcChart = computed(() => {
  const item = selectedSpc.value
  if (!item?.series?.length) return null
  const limits = item.controlLimits || {}
  const geometry = buildChartGeometry(
    item.series.map((point: any) => Number(point.mean)),
    [
      { value: item.upperLimit, color: '#f56c6c', dash: '6 4', label: 'USL' },
      { value: limits.ucl, color: '#e6a23c', dash: '4 4', label: 'UCL' },
      { value: limits.cl, color: '#67c23a', dash: '2 4', label: 'CL' },
      { value: limits.lcl, color: '#e6a23c', dash: '4 4', label: 'LCL' },
      { value: item.lowerLimit, color: '#f56c6c', dash: '6 4', label: 'LSL' },
    ],
    SPC_CHART,
  )
  if (!geometry) return null
  const points = geometry.points.map((point, index) => {
    const subgroup = item.series[index]
    const outOfControl =
      (limits.ucl !== null && limits.ucl !== undefined && point.value > limits.ucl) ||
      (limits.lcl !== null && limits.lcl !== undefined && point.value < limits.lcl)
    return { ...point, out: Boolean(subgroup?.outOfSpec) || outOfControl }
  })
  return { ...geometry, points, line: points.map((point) => `${point.x},${point.y}`).join(' ') }
})

const spcRangeChart = computed(() => {
  const item = selectedSpc.value
  if (!item?.series?.length) return null
  if (!item.series.some((point: any) => Number(point.range) > 0)) return null
  const limits = item.controlLimits || {}
  return buildChartGeometry(
    item.series.map((point: any) => Number(point.range)),
    [
      { value: limits.rUcl, color: '#e6a23c', dash: '4 4', label: 'UCL' },
      { value: limits.rCl, color: '#67c23a', dash: '2 4', label: 'CL' },
      { value: limits.rLcl, color: '#e6a23c', dash: '4 4', label: 'LCL' },
    ],
    SPC_RANGE_CHART,
  )
})

// 新建检验
const inspectionVisible = ref(false)
const activeWorkOrders = ref<any[]>([])
const inspectionForm = reactive({
  workOrderId: '',
  inspectionType: 'IN_PROCESS',
  remarks: '',
})
const inspectionCharacteristics = ref<any[]>([])

async function loadInspectionCharacteristics(workOrderId: string) {
  inspectionCharacteristics.value = []
  if (!workOrderId) return
  try {
    const res = await engineeringApi.getCharacteristicsByWorkOrder(workOrderId)
    inspectionCharacteristics.value = (res.data || []).map((item: any) => ({
      ...item,
      measuredValue: '',
      result: '',
    }))
  } catch (error) {
    console.error(error)
  }
}

function woOptionLabel(wo: any) {
  const base = `${wo.workOrderNo} · ${wo.operationNo} ${wo.operationName}`
  return wo.inspectionRequired ? `${base} [需检验]` : base
}

async function openCreateInspection() {
  inspectionForm.workOrderId = ''
  inspectionForm.inspectionType = 'IN_PROCESS'
  inspectionForm.remarks = ''
  inspectionCharacteristics.value = []
  inspectionVisible.value = true
  try {
    const res = await productionOrderApi.findWorkOrders()
    activeWorkOrders.value = (res.data || []).filter(
      (w: any) => !['COMPLETED', 'CANCELLED', 'SCRAPPED'].includes(w.status),
    )
  } catch (error) {
    console.error(error)
  }
}

async function submitInspection() {
  if (!inspectionForm.workOrderId) {
    ElMessage.warning('请选择工单')
    return
  }
  const rows = inspectionCharacteristics.value
  const unjudged = rows.filter((item: any) => !item.result)
  if (unjudged.length > 0) {
    ElMessage.warning(`特性 ${unjudged.map((item: any) => item.characteristicNo).join('、')} 尚未判定`)
    return
  }
  const missingMeasured = rows.filter(
    (item: any) => item.category !== 'GENERAL' && !String(item.measuredValue || '').trim(),
  )
  if (missingMeasured.length > 0) {
    ElMessage.warning(
      `关键/重要特性 ${missingMeasured.map((item: any) => item.characteristicNo).join('、')} 必须录入实测值`,
    )
    return
  }
  submitting.value = true
  try {
    await qualityApi.create({
      sourceType: 'WORK_ORDER',
      sourceId: inspectionForm.workOrderId,
      workOrderId: inspectionForm.workOrderId,
      inspectionType: inspectionForm.inspectionType,
      remarks: inspectionForm.remarks,
      characteristicResults: inspectionCharacteristics.value.length
        ? inspectionCharacteristics.value.map((item: any) => ({
            characteristicId: item.id,
            characteristicNo: item.characteristicNo,
            name: item.name,
            requirement: item.requirement,
            measuredValue: item.measuredValue,
            result: item.result,
          }))
        : undefined,
    })
    ElMessage.success('检验单已创建')
    inspectionVisible.value = false
    fetchInspections()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

function errorMessage(error: any) {
  const msg = error?.response?.data?.message
  if (Array.isArray(msg)) return msg.join('; ')
  return msg || error?.message || '操作失败'
}

function characteristicCategoryLabel(category: string) {
  return ({ CRITICAL: '关键', KEY: '重要', GENERAL: '一般' } as Record<string, string>)[category] || category || '-'
}

function characteristicCategoryType(category: string) {
  return ({ CRITICAL: 'danger', KEY: 'warning', GENERAL: 'info' } as Record<string, string>)[category] || 'info'
}

function formatTime(t: string) {
  return t ? new Date(t).toLocaleString() : '-'
}

function resultLabel(result: string) {
  return (
    { PENDING: '待检验', PASSED: '合格', FAILED: '不合格', WAIVED: '让步放行', REWORK: '返工' } as any
  )[result] || result
}

function resultType(result: string) {
  return (
    { PENDING: 'info', PASSED: 'success', FAILED: 'danger', WAIVED: 'warning', REWORK: 'warning' } as any
  )[result] || 'info'
}

function formatOperation(row: any) {
  const operationNo = row.operationNo || row.workOrder?.operationNo
  const operationName = row.workOrder?.operationName || ''
  if (!operationNo) return '-'
  return operationName ? `${operationNo} ${operationName}` : operationNo
}

function dispositionLabel(d: string) {
  return (
    {
      REWORK: '返工',
      REPAIR: '返修',
      SCRAP: '报废',
      USE_AS_IS: '让步接收',
      RETURN_TO_SUPPLIER: '退供应商',
      REGRADE: '降级使用',
    } as any
  )[d] || d || '-'
}

function ncrStatusType(status: string) {
  return (
    { OPEN: 'danger', IN_REVIEW: 'warning', DISPOSITIONED: 'warning', CLOSED: 'success' } as any
  )[status] || 'info'
}

function ncrStatusLabel(status: string) {
  return (
    { OPEN: '待处理', IN_REVIEW: '评审中', DISPOSITIONED: '已处置', CLOSED: '已关闭' } as any
  )[status] || status
}

async function fetchInspections() {
  loading.value = true
  try {
    const res = await qualityApi.findRecords()
    inspections.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    loading.value = false
  }
}

async function fetchNcrs() {
  ncrLoading.value = true
  try {
    const params = ncrStatusFilter.value ? { status: ncrStatusFilter.value } : undefined
    const res = await qualityApi.findNonconformances(params)
    ncrs.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    ncrLoading.value = false
  }
}

function onTabChange(name: string | number) {
  if (name === 'spc' && spcItems.value.length === 0) {
    fetchSpc()
  }
  if (name === 'ncr' && ncrs.value.length === 0) {
    fetchNcrs()
  }
  if (name === 'fai' && faiList.value.length === 0) {
    fetchFai()
  }
  if (name === 'iqc' && iqcList.value.length === 0) {
    fetchIqc()
  }
  if (name === 'coc') {
    fetchCocAll()
  }
}

async function requireSignature(): Promise<string | null> {
  try {
    const { value } = await ElMessageBox.prompt(
      '该操作为关键审批，请输入登录密码进行电子签名确认',
      '电子签名',
      {
        inputType: 'password',
        inputPlaceholder: '请输入登录密码',
        inputValidator: (input: string) => (!!input && input.trim().length > 0) || '必须输入密码',
        confirmButtonText: '确认签名',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
    return String(value || '').trim()
  } catch {
    return null
  }
}

async function handleApprove(row: any) {
  submitting.value = true
  try {
    const password = await requireSignature()
    if (!password) return
    const res = await qualityApi.approve(row.id, [], password)
    const completion = res.data?.completion
    if (completion?.autoCompleted) {
      ElMessage.success(completion.message || '检验合格，工单已完工')
    } else {
      ElMessage.warning(completion?.message || '检验已通过')
    }
    await fetchInspections()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function handleSimpleAction(row: any, action: 'waive' | 'reject') {
  try {
    if (action === 'waive') {
      const { value } = await ElMessageBox.prompt('请填写让步放行理由（写入检验记录与审计）', '让步放行', {
        inputPlaceholder: '让步接收理由 / 批准依据',
        inputValidator: (input: string) => (!!input && input.trim().length > 0) || '必须填写理由',
        confirmButtonText: '确认放行',
        cancelButtonText: '取消',
        type: 'warning',
      })
      const password = await requireSignature()
      if (!password) return
      submitting.value = true
      await qualityApi.waive(row.id, String(value || '').trim(), password)
      ElMessage.success('已让步放行')
    } else {
      submitting.value = true
      await qualityApi.reject(row.id, '返工处理')
      ElMessage.success('已转入返工')
    }
    await fetchInspections()
  } catch (error: any) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── 判定不合格 ──
const defectVisible = ref(false)
const currentRecord = ref<any>(null)
const defectForm = ref({ defectCode: '', description: '', quantity: 1, severity: 'MAJOR' })

function openDefectDialog(row: any) {
  currentRecord.value = row
  defectForm.value = { defectCode: '', description: '', quantity: 1, severity: 'MAJOR' }
  defectVisible.value = true
}

async function submitDefect() {
  if (!defectForm.value.defectCode || !defectForm.value.description) {
    ElMessage.warning('请填写缺陷代码与描述')
    return
  }
  submitting.value = true
  try {
    const password = await requireSignature()
    if (!password) return
    await qualityApi.approve(currentRecord.value.id, [
      {
        defectCode: defectForm.value.defectCode,
        description: defectForm.value.description,
        quantity: defectForm.value.quantity,
        severity: defectForm.value.severity,
      },
    ], password)
    ElMessage.success('已判定不合格，工单已挂起并生成 NCR')
    defectVisible.value = false
    await fetchInspections()
    ncrs.value = []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ── MRB 处置 ──
const ncrVisible = ref(false)
const currentNcr = ref<any>(null)
const ncrForm = ref({
  disposition: 'REWORK',
  reason: '',
  quantity: 1,
  createReworkOrder: true,
})

function openNcrDialog(row: any) {
  currentNcr.value = row
  ncrForm.value = {
    disposition: row.disposition || 'REWORK',
    reason: row.dispositionReason || '',
    quantity: Number(row.quantity) || 1,
    createReworkOrder: true,
  }
  ncrVisible.value = true
}

async function submitNcr() {
  if (!currentNcr.value) return
  const reasonRequired = ['USE_AS_IS', 'REPAIR', 'REGRADE'].includes(ncrForm.value.disposition)
  if (reasonRequired && !ncrForm.value.reason.trim()) {
    ElMessage.warning('让步接收、返修或降级使用必须填写 MRB 评审理由')
    return
  }
  if (!ncrForm.value.quantity || ncrForm.value.quantity <= 0) {
    ElMessage.warning('处置数量必须大于 0')
    return
  }

  submitting.value = true
  try {
    const password = await requireSignature()
    if (!password) return
    await qualityApi.mrbDisposition(currentNcr.value.id, {
      disposition: ncrForm.value.disposition,
      reason: ncrForm.value.reason.trim() || undefined,
      quantity: ncrForm.value.quantity,
      createReworkOrder: ncrForm.value.createReworkOrder,
      password,
    })
    ElMessage.success('MRB 处置已保存')
    ncrVisible.value = false
    await fetchNcrs()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

async function closeNcr(row: any) {
  let remarks = ''
  try {
    const result = await ElMessageBox.prompt('请输入关闭说明（选填）', `关闭 ${row.ncrNo}`, {
      inputType: 'textarea',
      confirmButtonText: '确认关闭',
      cancelButtonText: '取消',
    })
    remarks = result.value || ''
  } catch {
    return
  }

  const password = await requireSignature()
  if (!password) return

  try {
    await qualityApi.closeNonconformance(row.id, remarks || undefined, password)
    ElMessage.success('NCR 已关闭')
    await fetchNcrs()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ── 首件检验 FAI ──
const faiLoading = ref(false)
const faiList = ref<any[]>([])
const faiStatusFilter = ref('')
const faiVisible = ref(false)
const faiSubmitting = ref(false)
const faiWorkOrders = ref<any[]>([])
const faiForm = reactive({
  workOrderId: '',
  faiType: 'FULL',
  lotNo: '',
  serialNo: '',
  reason: '',
  remarks: '',
})

const faiDetailVisible = ref(false)
const faiDetailLoading = ref(false)
const faiDetail = ref<any>(null)
const faiSaving = ref(false)
const faiActing = ref(false)
const faiEditable = computed(() => ['DRAFT', 'REJECTED'].includes(faiDetail.value?.status))

function faiTypeLabel(type: string) {
  return ({ FULL: '全尺寸', PARTIAL: '部分', DELTA: '差异' } as Record<string, string>)[type] || type || '-'
}

function faiStatusLabel(status: string) {
  return (
    { DRAFT: '草稿', SUBMITTED: '已提交', APPROVED: '已批准', REJECTED: '已驳回' } as Record<string, string>
  )[status] || status || '-'
}

function faiStatusType(status: string) {
  return (
    { DRAFT: 'info', SUBMITTED: 'warning', APPROVED: 'success', REJECTED: 'danger' } as Record<string, string>
  )[status] || 'info'
}

async function fetchFai() {
  faiLoading.value = true
  try {
    const params = faiStatusFilter.value ? { status: faiStatusFilter.value } : undefined
    const res = await faiApi.findAll(params)
    faiList.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiLoading.value = false
  }
}

async function openCreateFai() {
  Object.assign(faiForm, {
    workOrderId: '',
    faiType: 'FULL',
    lotNo: '',
    serialNo: '',
    reason: '',
    remarks: '',
  })
  faiVisible.value = true
  try {
    const res = await productionOrderApi.findWorkOrders()
    faiWorkOrders.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function submitCreateFai() {
  if (!faiForm.workOrderId) {
    ElMessage.warning('请选择工单')
    return
  }
  faiSubmitting.value = true
  try {
    const res = await faiApi.create({
      workOrderId: faiForm.workOrderId,
      faiType: faiForm.faiType,
      lotNo: faiForm.lotNo || undefined,
      serialNo: faiForm.serialNo || undefined,
      reason: faiForm.reason || undefined,
      remarks: faiForm.remarks || undefined,
    })
    ElMessage.success(`FAI 报告 ${res.data?.faiNo} 已创建`)
    faiVisible.value = false
    await fetchFai()
    await openFaiDetail(res.data.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiSubmitting.value = false
  }
}

async function openFaiDetail(id: string) {
  faiDetailVisible.value = true
  faiDetailLoading.value = true
  try {
    const res = await faiApi.findOne(id)
    faiDetail.value = res.data
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiDetailLoading.value = false
  }
}

async function saveFaiRows() {
  if (!faiDetail.value) return false
  faiSaving.value = true
  try {
    for (const item of faiDetail.value.characteristics || []) {
      await faiApi.updateCharacteristic(faiDetail.value.id, item.id, {
        measuredValues: item.measuredValues || undefined,
        result: item.result,
        remarks: item.remarks || undefined,
      })
    }
    for (const item of faiDetail.value.processes || []) {
      await faiApi.updateProcess(faiDetail.value.id, item.id, {
        certificateNo: item.certificateNo || undefined,
        result: item.result,
        remarks: item.remarks || undefined,
      })
    }
    ElMessage.success('FAI 填写已保存')
    await openFaiDetail(faiDetail.value.id)
    await fetchFai()
    return true
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return false
  } finally {
    faiSaving.value = false
  }
}

async function submitFai() {
  if (!faiDetail.value) return
  faiActing.value = true
  try {
    const saved = await saveFaiRows()
    if (!saved) return
    await faiApi.submit(faiDetail.value.id)
    ElMessage.success('FAI 已提交审批')
    await openFaiDetail(faiDetail.value.id)
    await fetchFai()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiActing.value = false
  }
}

async function approveFai() {
  if (!faiDetail.value) return
  try {
    await ElMessageBox.confirm('确认批准该 FAI 报告？批准后发货门禁将以该报告为准。', '批准 FAI', {
      type: 'warning',
    })
  } catch {
    return
  }
  faiActing.value = true
  try {
    const password = await requireSignature()
    if (!password) return
    await faiApi.approve(faiDetail.value.id, password)
    ElMessage.success('FAI 已批准')
    await openFaiDetail(faiDetail.value.id)
    await fetchFai()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiActing.value = false
  }
}

async function rejectFai() {
  if (!faiDetail.value) return
  let reason = ''
  try {
    const result = await ElMessageBox.prompt('请输入驳回原因', '驳回 FAI', {
      inputType: 'textarea',
      confirmButtonText: '确认驳回',
      cancelButtonText: '取消',
    })
    reason = result.value || ''
  } catch {
    return
  }
  if (!reason.trim()) {
    ElMessage.warning('驳回必须填写原因')
    return
  }
  faiActing.value = true
  try {
    await faiApi.reject(faiDetail.value.id, reason.trim())
    ElMessage.success('FAI 已驳回')
    await openFaiDetail(faiDetail.value.id)
    await fetchFai()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    faiActing.value = false
  }
}

// ── 来料检验 IQC ──
const iqcLoading = ref(false)
const iqcList = ref<any[]>([])
const iqcStatusFilter = ref('')

const iqcDetailVisible = ref(false)
const iqcDetailLoading = ref(false)
const iqcDetail = ref<any>(null)
const iqcRemarks = ref('')
const iqcActing = ref(false)

const iqcAddItemVisible = ref(false)
const iqcAddItemSaving = ref(false)
const iqcAddItemForm = reactive({
  itemName: '',
  specification: '',
  sampleQty: undefined as number | undefined,
  measuredValues: '',
  result: 'PENDING',
})

const iqcEditable = computed(() => iqcDetail.value?.result === 'PENDING')

function iqcResultLabel(result?: string) {
  return (
    { PENDING: '待检', PASSED: '合格', FAILED: '不合格', WAIVED: '紧急放行' } as Record<string, string>
  )[result || ''] || result || '-'
}

function iqcItemResultLabel(result?: string) {
  return (
    { PENDING: '待判定', PASSED: '合格', FAILED: '不合格', WAIVED: '紧急放行' } as Record<string, string>
  )[result || ''] || result || '-'
}

function iqcResultType(result?: string) {
  return (
    { PENDING: 'warning', PASSED: 'success', FAILED: 'danger', WAIVED: 'warning' } as Record<string, string>
  )[result || ''] || 'info'
}

async function fetchIqc() {
  iqcLoading.value = true
  try {
    const params = iqcStatusFilter.value ? { status: iqcStatusFilter.value } : undefined
    const res = await iqcApi.findAll(params)
    iqcList.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    iqcLoading.value = false
  }
}

async function openIqcDetail(row: any) {
  iqcDetailVisible.value = true
  iqcDetail.value = null
  iqcRemarks.value = ''
  await loadIqcDetail(row.id)
}

async function loadIqcDetail(id: string) {
  iqcDetailLoading.value = true
  try {
    const res = await iqcApi.findOne(id)
    iqcDetail.value = {
      ...res.data,
      iqcItems: (res.data?.iqcItems || []).map((item: any) => ({ ...item, _dirty: false })),
    }
    iqcRemarks.value = res.data?.remarks || ''
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    iqcDetailLoading.value = false
  }
}

async function saveIqcItems() {
  if (!iqcDetail.value) return false
  const dirty = (iqcDetail.value.iqcItems || []).filter((item: any) => item._dirty)
  if (!dirty.length) return true
  try {
    for (const item of dirty) {
      await iqcApi.updateItem(iqcDetail.value.id, item.id, {
        measuredValues: item.measuredValues || undefined,
        result: item.result,
      })
      item._dirty = false
    }
    return true
  } catch (error) {
    ElMessage.error(errorMessage(error))
    return false
  }
}

function openIqcAddItem() {
  iqcAddItemForm.itemName = ''
  iqcAddItemForm.specification = ''
  iqcAddItemForm.sampleQty = undefined
  iqcAddItemForm.measuredValues = ''
  iqcAddItemForm.result = 'PENDING'
  iqcAddItemVisible.value = true
}

async function submitIqcItem() {
  if (!iqcDetail.value) return
  if (!iqcAddItemForm.itemName.trim()) {
    ElMessage.warning('请填写检查项名称')
    return
  }
  iqcAddItemSaving.value = true
  try {
    await iqcApi.addItem(iqcDetail.value.id, {
      itemName: iqcAddItemForm.itemName.trim(),
      specification: iqcAddItemForm.specification || undefined,
      sampleQty: iqcAddItemForm.sampleQty ?? undefined,
      measuredValues: iqcAddItemForm.measuredValues || undefined,
      result: iqcAddItemForm.result,
    })
    ElMessage.success('检查项已新增')
    iqcAddItemVisible.value = false
    await loadIqcDetail(iqcDetail.value.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    iqcAddItemSaving.value = false
  }
}

async function removeIqcItem(item: any) {
  if (!iqcDetail.value) return
  try {
    await ElMessageBox.confirm(`确认删除检查项「${item.itemName}」？`, '删除检查项', {
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await iqcApi.deleteItem(iqcDetail.value.id, item.id)
    ElMessage.success('检查项已删除')
    await loadIqcDetail(iqcDetail.value.id)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function completeIqc(result: 'PASSED' | 'FAILED' | 'WAIVED') {
  if (!iqcDetail.value) return
  const recordId = iqcDetail.value.id
  let waiveReason = ''

  if (result === 'WAIVED') {
    try {
      const { value } = await ElMessageBox.prompt(
        '紧急放行将跳过检验直接放行入库，请填写放行理由（必填）',
        '紧急放行',
        {
          inputPlaceholder: '放行理由 / 批准依据',
          inputValidator: (input: string) => (!!input && input.trim().length > 0) || '必须填写理由',
          confirmButtonText: '确认放行',
          cancelButtonText: '取消',
          type: 'warning',
        },
      )
      waiveReason = String(value || '').trim()
    } catch {
      return
    }
  }

  const saved = await saveIqcItems()
  if (!saved) return

  const items = iqcDetail.value.iqcItems || []
  if (result === 'PASSED' && items.some((item: any) => item.result !== 'PASSED')) {
    ElMessage.warning('所有检查项均判定合格后才能合格放行')
    return
  }
  if (result === 'FAILED' && items.length > 0 && !items.some((item: any) => item.result === 'FAILED')) {
    ElMessage.warning('判定拒收前至少需有一个检查项判定为不合格')
    return
  }

  iqcActing.value = true
  try {
    await iqcApi.complete(recordId, {
      result,
      remarks: iqcRemarks.value || undefined,
      waiveReason: waiveReason || undefined,
    })
    ElMessage.success(
      result === 'PASSED'
        ? '来料检验合格，批次已放行入库'
        : result === 'FAILED'
          ? '已判定拒收，批次已拒收并生成 NCR'
          : '已紧急放行',
    )
    await fetchIqc()
    await loadIqcDetail(recordId)
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    iqcActing.value = false
  }
}

// ── 检验方案 ──
const planVisible = ref(false)
const planLoading = ref(false)
const plans = ref<any[]>([])
const planFormVisible = ref(false)
const planSaving = ref(false)
const materials = ref<any[]>([])
const suppliers = ref<any[]>([])
const planForm = reactive({
  materialId: '',
  supplierId: '',
  iqcRequired: true,
  samplingPlan: '',
  checklist: '',
})

function materialLabel(materialId?: string) {
  const material = materials.value.find((item: any) => item.id === materialId)
  return material ? `${material.code} ${material.name}` : materialId || '-'
}

function supplierLabel(supplierId?: string) {
  if (!supplierId) return '通用'
  const supplier = suppliers.value.find((item: any) => item.id === supplierId)
  return supplier ? supplier.name : supplierId
}

function checklistPreview(checklist?: string) {
  if (!checklist) return '-'
  const lines = String(checklist)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) return '-'
  return lines.slice(0, 3).join('、') + (lines.length > 3 ? ' 等' : '')
}

async function openPlans() {
  planVisible.value = true
  await loadPlanOptions()
  await fetchPlans()
}

async function loadPlanOptions() {
  if (materials.value.length && suppliers.value.length) return
  try {
    const [materialRes, supplierRes] = await Promise.all([
      materialApi.findAll(),
      supplierApi.findAll(),
    ])
    materials.value = materialRes.data || []
    suppliers.value = supplierRes.data || []
  } catch (error) {
    console.error(error)
  }
}

async function fetchPlans() {
  planLoading.value = true
  try {
    const res = await iqcApi.getPlans()
    plans.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    planLoading.value = false
  }
}

function openPlanForm() {
  planForm.materialId = ''
  planForm.supplierId = ''
  planForm.iqcRequired = true
  planForm.samplingPlan = ''
  planForm.checklist = ''
  planFormVisible.value = true
}

async function submitPlan() {
  if (!planForm.materialId) {
    ElMessage.warning('请选择物料')
    return
  }
  planSaving.value = true
  try {
    await iqcApi.createPlan({
      materialId: planForm.materialId,
      supplierId: planForm.supplierId || undefined,
      iqcRequired: planForm.iqcRequired,
      samplingPlan: planForm.samplingPlan || undefined,
      checklist: planForm.checklist || undefined,
    })
    ElMessage.success('检验方案已创建')
    planFormVisible.value = false
    await fetchPlans()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    planSaving.value = false
  }
}

async function deactivatePlan(row: any) {
  try {
    await ElMessageBox.confirm(`确认停用该检验方案（${materialLabel(row.materialId)}）？`, '停用方案', {
      type: 'warning',
    })
  } catch {
    return
  }
  try {
    await iqcApi.deletePlan(row.id)
    ElMessage.success('方案已停用')
    await fetchPlans()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

// ── 合格证明 / 假冒件防控 ──
const cocLoading = ref(false)
const cocList = ref<any[]>([])
const reportsLoading = ref(false)
const reports = ref<any[]>([])
const reportStatusFilter = ref('')
const cocLots = ref<any[]>([])

const certDialogVisible = ref(false)
const certSaving = ref(false)
const certForm = reactive({
  lotId: '',
  certType: 'COC',
  certNo: '',
  issuer: '',
  issuedAt: '',
  remarks: '',
})

const reportDialogVisible = ref(false)
const reportSaving = ref(false)
const reportForm = reactive({ lotId: '', description: '' })

const closeDialogVisible = ref(false)
const closeSaving = ref(false)
const currentReport = ref<any>(null)
const closeForm = reactive({ status: 'CLOSED', disposition: 'QUARANTINE', remarks: '' })

function certTypeLabel(value?: string) {
  return (
    { COC: 'CoC 合格证明', COA: 'CoA 分析证书', TEST_REPORT: '检测报告' } as Record<string, string>
  )[value || ''] || value || '-'
}

function reportStatusLabel(value?: string) {
  return (
    { OPEN: '待处理', CONFIRMED: '已确认', CLOSED: '已关闭' } as Record<string, string>
  )[value || ''] || value || '-'
}

function reportStatusType(value?: string) {
  return (
    { OPEN: 'warning', CONFIRMED: 'danger', CLOSED: 'success' } as Record<string, string>
  )[value || ''] || 'info'
}

function sprDispositionLabel(value?: string) {
  return (
    { QUARANTINE: '继续隔离', RETURN: '退货', SCRAP: '报废', RELEASE: '调查放行' } as Record<string, string>
  )[value || ''] || '-'
}

async function fetchCoc() {
  cocLoading.value = true
  try {
    const res = await cocApi.findCertificates()
    cocList.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    cocLoading.value = false
  }
}

async function fetchReports() {
  reportsLoading.value = true
  try {
    const params = reportStatusFilter.value ? { status: reportStatusFilter.value } : undefined
    const res = await cocApi.findReports(params)
    reports.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reportsLoading.value = false
  }
}

async function loadCocLots() {
  try {
    const res = await inventoryApi.findLots()
    cocLots.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

async function fetchCocAll() {
  await Promise.all([fetchCoc(), fetchReports(), loadCocLots()])
}

function openCertDialog() {
  certForm.lotId = ''
  certForm.certType = 'COC'
  certForm.certNo = ''
  certForm.issuer = ''
  certForm.issuedAt = ''
  certForm.remarks = ''
  certDialogVisible.value = true
  if (!cocLots.value.length) loadCocLots()
}

async function submitCert() {
  if (!certForm.lotId) {
    ElMessage.warning('请选择材料批次')
    return
  }
  if (!certForm.certNo.trim()) {
    ElMessage.warning('请填写证书编号')
    return
  }
  certSaving.value = true
  try {
    await cocApi.createCertificate({
      lotId: certForm.lotId,
      certType: certForm.certType,
      certNo: certForm.certNo.trim(),
      issuer: certForm.issuer || undefined,
      issuedAt: certForm.issuedAt || undefined,
      remarks: certForm.remarks || undefined,
    })
    ElMessage.success('证书已登记，请校验通过后 IQC 才能合格放行')
    certDialogVisible.value = false
    await Promise.all([fetchCoc(), fetchReports()])
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    certSaving.value = false
  }
}

async function toggleCocVerify(row: any) {
  try {
    await cocApi.verifyCertificate(row.id, { verified: !row.verified })
    ElMessage.success(row.verified ? '已取消校验' : '证书校验通过')
    await fetchCoc()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function openReportDialog() {
  reportForm.lotId = ''
  reportForm.description = ''
  reportDialogVisible.value = true
  if (!cocLots.value.length) loadCocLots()
}

async function submitReport() {
  if (!reportForm.lotId) {
    ElMessage.warning('请选择材料批次')
    return
  }
  if (!reportForm.description.trim()) {
    ElMessage.warning('请填写可疑件描述')
    return
  }
  reportSaving.value = true
  try {
    await cocApi.createReport({
      lotId: reportForm.lotId,
      description: reportForm.description.trim(),
    })
    ElMessage.success('可疑件报告已提交，批次已隔离')
    reportDialogVisible.value = false
    await Promise.all([fetchReports(), loadCocLots()])
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    reportSaving.value = false
  }
}

function openCloseReport(row: any) {
  currentReport.value = row
  closeForm.status = 'CLOSED'
  closeForm.disposition = 'QUARANTINE'
  closeForm.remarks = ''
  closeDialogVisible.value = true
}

async function submitCloseReport() {
  if (!currentReport.value) return
  closeSaving.value = true
  try {
    await cocApi.closeReport(currentReport.value.id, {
      status: closeForm.status,
      disposition: closeForm.status === 'CLOSED' ? closeForm.disposition : undefined,
      remarks: closeForm.remarks || undefined,
    })
    ElMessage.success(closeForm.status === 'CONFIRMED' ? '已确认假冒，继续保持隔离' : '可疑件报告已关闭')
    closeDialogVisible.value = false
    await Promise.all([fetchReports(), fetchCoc(), loadCocLots()])
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    closeSaving.value = false
  }
}

// ── 批次追溯 ──
const traceKeyword = ref('')
const traceLoading = ref(false)
const traceResult = ref<any>(null)
const serialKeyword = ref('')
const serialLoading = ref(false)

const MATCHED_BY_LABEL: Record<string, string> = {
  LOT_NO: '批次号',
  HEAT_NO: '炉批号',
  WORK_ORDER: '工单号',
  SALES_ORDER: '销售订单号',
  SERIAL_NO: '单件序列号',
}

const traceTitle = computed(() => {
  if (!traceResult.value) return ''
  const label = MATCHED_BY_LABEL[traceResult.value.query.matchedBy] || '关键字'
  return `${label}「${traceResult.value.query.keyword}」追溯结果`
})

async function runTrace() {
  const kw = traceKeyword.value.trim()
  if (!kw) {
    ElMessage.warning('请输入追溯关键字')
    return
  }
  traceLoading.value = true
  try {
    const res = await traceabilityApi.search(kw)
    traceResult.value = res.data
  } catch (error) {
    traceResult.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    traceLoading.value = false
  }
}

function unitStatusLabel(status: string) {
  return (
    { IN_PROCESS: '在制', COMPLETED: '已完工', SHIPPED: '已发货', SCRAPPED: '已报废' } as Record<string, string>
  )[status] || status || '-'
}

function unitStatusType(status: string) {
  return (
    { IN_PROCESS: 'warning', COMPLETED: 'success', SHIPPED: 'primary', SCRAPPED: 'danger' } as Record<string, string>
  )[status] || 'info'
}

async function runSerialTrace() {
  const sn = serialKeyword.value.trim()
  if (!sn) {
    ElMessage.warning('请输入产品序列号')
    return
  }
  serialLoading.value = true
  try {
    const res = await traceabilityApi.bySerial(sn)
    traceResult.value = res.data
  } catch (error) {
    traceResult.value = null
    ElMessage.error(errorMessage(error))
  } finally {
    serialLoading.value = false
  }
}

onMounted(() => {
  fetchInspections()
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.header-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.muted {
  color: #909399;
  font-size: 12px;
}
.section-title {
  font-weight: 600;
  margin-bottom: 10px;
  display: flex;
  align-items: center;
}
.mrb-tip {
  margin-top: 8px;
}
.fai-actions {
  margin-top: 16px;
  display: flex;
  gap: 8px;
}
.characteristic-block {
  margin-top: 8px;
  border-top: 1px solid #ebeef5;
  padding-top: 10px;
}
.block-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  margin-bottom: 8px;
}
.iqc-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 16px 0 8px;
}
.iqc-footer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.iqc-footer-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
.plan-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.trace-search {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}
.trace-alert {
  margin-bottom: 12px;
}
.trace-stats {
  margin-bottom: 8px;
}
.stat {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 10px;
  text-align: center;
}
.stat-value {
  font-size: 20px;
  font-weight: 600;
  color: #303133;
}
.stat-label {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
.trace-section {
  margin-top: 16px;
}
.trace-section h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #303133;
}
.spc-alert-tag {
  margin-right: 4px;
}
.text-danger {
  color: #f56c6c;
  font-weight: 600;
}
.spc-chart-panel {
  margin-top: 18px;
  border-top: 1px solid #ebeef5;
  padding-top: 12px;
}
.spc-chart-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}
.spc-chart-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  margin: 10px 0 4px;
}
.spc-chart {
  width: 100%;
  height: auto;
  display: block;
}
.spc-range-chart {
  max-height: 200px;
}
.spc-axis-label {
  font-size: 11px;
  fill: #909399;
}
.spc-subgroup-table {
  margin-top: 12px;
}
</style>
