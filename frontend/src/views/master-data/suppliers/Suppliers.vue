<template>
  <div class="suppliers">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>供应商管理</span>
          <div>
            <el-button @click="openPerformanceBoard">绩效看板</el-button>
            <el-button @click="openExpiring">批准到期预警</el-button>
            <el-button type="primary" @click="handleCreate">新建供应商</el-button>
          </div>
        </div>
      </template>
      <el-table :data="tableData" v-loading="loading">
        <el-table-column prop="code" label="供应商编码" width="120" />
        <el-table-column prop="name" label="供应商名称" />
        <el-table-column prop="type" label="类型" width="120" />
        <el-table-column prop="contactName" label="联系人" width="120" />
        <el-table-column prop="phone" label="联系电话" width="150" />
        <el-table-column prop="status" label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="supplierStatusTag(row.status)">
              {{ supplierStatusLabel(row.status) }}
            </el-tag>
            <el-tag v-if="row.isTemporary" size="small" type="warning" style="margin-left: 4px">临时</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="handleEdit(row)">编辑</el-button>
            <el-button size="small" @click="openApprovals(row)">批准</el-button>
            <el-button size="small" @click="openPerformance(row)">绩效/SCAR</el-button>
            <el-button type="danger" size="small" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="500px">
      <el-form :model="form" label-width="100px">
        <el-form-item label="供应商编码">
          <el-input v-model="form.code" :disabled="isEdit" />
        </el-form-item>
        <el-form-item label="供应商名称">
          <el-input v-model="form.name" />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="form.type" placeholder="请选择">
            <el-option label="原材料供应商" value="原材料供应商" />
            <el-option label="设备供应商" value="设备供应商" />
            <el-option label="服务供应商" value="服务供应商" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="联系人">
          <el-input v-model="form.contactName" />
        </el-form-item>
        <el-form-item label="联系电话">
          <el-input v-model="form.phone" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="form.email" />
        </el-form-item>
        <el-form-item label="地址">
          <el-input v-model="form.address" type="textarea" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status">
            <el-option label="启用（已批准）" value="ACTIVE" />
            <el-option label="待批准" value="PENDING_APPROVAL" />
            <el-option label="禁用" value="INACTIVE" />
          </el-select>
        </el-form-item>
        <el-form-item label="临时供应商">
          <el-switch v-model="form.isTemporary" />
          <span class="muted" style="margin-left: 8px">研发/紧急采购可使用未批准供应商</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <!-- 供应商批准（ASL / 特殊过程） -->
    <el-drawer v-model="approvalDrawerVisible" :title="`供应商批准 - ${currentSupplier?.name || ''}`" size="1080px">
      <div class="approval-header">
        <span class="muted">
          ASL 用于物料类别采购；PROCESS 用于热处理/表面处理/无损检测等特殊过程外协。过期、暂停或撤销的批准不生效。
        </span>
        <el-button type="primary" size="small" @click="openApprovalCreate">新增批准</el-button>
      </div>
      <el-table :data="approvals" v-loading="approvalLoading" size="small">
        <el-table-column label="类型" width="90">
          <template #default="{ row }">
            <el-tag :type="row.approvalType === 'PROCESS' ? 'warning' : 'primary'" size="small">
              {{ row.approvalType === 'PROCESS' ? '过程' : 'ASL' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="scope" label="批准范围" width="110" />
        <el-table-column label="来源" width="120">
          <template #default="{ row }">
            <el-tag :type="sourceTagType(row.approvalSource)" size="small">
              {{ sourceLabel(row.approvalSource) }}
            </el-tag>
            <div v-if="row.customerName" class="muted">{{ row.customerName }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="specification" label="适用规范" min-width="110">
          <template #default="{ row }">{{ row.specification || '-' }}</template>
        </el-table-column>
        <el-table-column prop="certificateNo" label="证书号" min-width="110">
          <template #default="{ row }">{{ row.certificateNo || '-' }}</template>
        </el-table-column>
        <el-table-column prop="approvalBody" label="批准机构" width="100">
          <template #default="{ row }">{{ row.approvalBody || '-' }}</template>
        </el-table-column>
        <el-table-column label="有效期" width="180">
          <template #default="{ row }">
            <span>{{ formatDate(row.validFrom) }} ~ {{ formatDate(row.validUntil) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="再确认到期" width="120">
          <template #default="{ row }">
            <span :class="{ 'text-danger': isOverdue(row.nextRequalificationAt) }">
              {{ formatDate(row.nextRequalificationAt) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="approvalStateType(row)" size="small">{{ approvalStateLabel(row) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click="openApprovalEdit(row)">编辑</el-button>
            <el-button
              v-if="row.approvalType === 'PROCESS' && row.status !== 'REVOKED'"
              size="small"
              link
              type="success"
              @click="openRequalify(row)"
            >
              再确认
            </el-button>
            <el-button size="small" link @click="openRequalifications(row)">记录</el-button>
            <el-button
              v-if="row.status === 'ACTIVE'"
              size="small"
              link
              type="danger"
              @click="revokeApproval(row)"
            >
              撤销
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-drawer>

    <el-dialog
      v-model="approvalDialogVisible"
      :title="approvalEditId ? '编辑批准' : '新增批准'"
      width="520px"
    >
      <el-form :model="approvalForm" label-width="110px">
        <el-form-item label="批准类型">
          <el-select v-model="approvalForm.approvalType" :disabled="!!approvalEditId" style="width: 100%">
            <el-option label="ASL 供应商批准（物料类别）" value="ASL" />
            <el-option label="PROCESS 特殊过程批准" value="PROCESS" />
          </el-select>
        </el-form-item>
        <el-form-item label="批准范围" required>
          <el-select
            v-model="approvalForm.scope"
            filterable
            allow-create
            default-first-option
            placeholder="选择或输入，* 表示全部"
            style="width: 100%"
            :disabled="!!approvalEditId"
          >
            <el-option v-for="item in scopeOptions" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>
        <el-form-item label="适用规范">
          <el-input v-model="approvalForm.specification" placeholder="如 AMS2750 / ASTM E1444" />
        </el-form-item>
        <el-form-item label="批准机构">
          <el-input v-model="approvalForm.approvalBody" placeholder="如 NADCAP / 客户 / 内部" />
        </el-form-item>
        <el-form-item label="批准来源">
          <el-select v-model="approvalForm.approvalSource" style="width: 100%">
            <el-option label="NADCAP 认证" value="NADCAP" />
            <el-option label="客户批准" value="CUSTOMER" />
            <el-option label="内部批准" value="INTERNAL" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="approvalForm.approvalSource === 'CUSTOMER'" label="客户名称" required>
          <el-input v-model="approvalForm.customerName" placeholder="客户批准对应的客户" />
        </el-form-item>
        <el-form-item label="证书号">
          <el-input v-model="approvalForm.certificateNo" />
        </el-form-item>
        <el-form-item label="生效日期">
          <el-date-picker v-model="approvalForm.validFrom" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="到期日期">
          <el-date-picker v-model="approvalForm.validUntil" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="再确认周期">
          <el-input-number v-model="approvalForm.requalificationCycleDays" :min="0" :step="30" style="width: 180px" />
          <span class="muted" style="margin-left: 8px">天，0 表示无需定期再确认</span>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="approvalForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="approvalDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="approvalSaving" @click="saveApproval">确定</el-button>
      </template>
    </el-dialog>

    <!-- 特殊过程再确认 -->
    <el-dialog v-model="requalifyVisible" title="特殊过程再确认" width="560px">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        :title="`${requalifyTarget?.scope || ''} · ${requalifyTarget?.supplier?.name || ''}`"
        style="margin-bottom: 12px"
      />
      <el-form :model="requalifyForm" label-width="110px">
        <el-form-item label="再确认方式" required>
          <el-select v-model="requalifyForm.method" style="width: 100%">
            <el-option label="炉温均匀性测试 TUS" value="FURNACE_TUS" />
            <el-option label="槽液分析" value="SOLUTION_ANALYSIS" />
            <el-option label="NDT 人员资格" value="NDT_PERSONNEL" />
            <el-option label="设备校验" value="EQUIPMENT" />
            <el-option label="其他" value="OTHER" />
          </el-select>
        </el-form-item>
        <el-form-item label="再确认日期">
          <el-date-picker v-model="requalifyForm.performedAt" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
        </el-form-item>
        <el-form-item label="结果" required>
          <el-radio-group v-model="requalifyForm.result">
            <el-radio label="PASSED">合格</el-radio>
            <el-radio label="FAILED">不合格（暂停批准）</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="证书号">
          <el-input v-model="requalifyForm.certificateNo" />
        </el-form-item>
        <el-form-item label="执行人">
          <el-input v-model="requalifyForm.performedBy" />
        </el-form-item>
        <el-form-item label="下次到期">
          <el-date-picker v-model="requalifyForm.nextDueAt" type="date" value-format="YYYY-MM-DD" style="width: 100%" placeholder="留空按再确认周期自动计算" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="requalifyForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="requalifyVisible = false">取消</el-button>
        <el-button type="primary" :loading="requalifySaving" @click="saveRequalify">提交</el-button>
      </template>
    </el-dialog>

    <!-- 再确认记录 -->
    <el-dialog v-model="recordsVisible" title="特殊过程再确认记录" width="760px">
      <el-table :data="requalificationList" size="small" v-loading="recordsLoading">
        <el-table-column prop="recordNo" label="记录号" width="150" />
        <el-table-column label="方式" width="130">
          <template #default="{ row }">{{ methodLabel(row.method) }}</template>
        </el-table-column>
        <el-table-column label="日期" width="110">
          <template #default="{ row }">{{ formatDate(row.performedAt) }}</template>
        </el-table-column>
        <el-table-column label="结果" width="90">
          <template #default="{ row }">
            <el-tag :type="row.result === 'PASSED' ? 'success' : 'danger'" size="small">
              {{ row.result === 'PASSED' ? '合格' : '不合格' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="certificateNo" label="证书号" min-width="120" />
        <el-table-column prop="performedBy" label="执行人" width="100" />
        <el-table-column label="下次到期" width="110">
          <template #default="{ row }">{{ formatDate(row.nextDueAt) }}</template>
        </el-table-column>
        <el-table-column prop="remarks" label="备注" min-width="120" show-overflow-tooltip />
      </el-table>
      <el-empty v-if="!recordsLoading && requalificationList.length === 0" description="暂无再确认记录" />
    </el-dialog>

    <!-- 批准到期预警 -->
    <el-dialog v-model="expiringVisible" title="30 天内到期 / 再确认到期的供应商批准" width="820px">
      <el-table :data="expiringList" size="small" v-loading="expiringLoading">
        <el-table-column label="供应商" min-width="180">
          <template #default="{ row }">{{ row.supplier?.code }} {{ row.supplier?.name }}</template>
        </el-table-column>
        <el-table-column label="类型" width="90">
          <template #default="{ row }">{{ row.approvalType === 'PROCESS' ? '过程' : 'ASL' }}</template>
        </el-table-column>
        <el-table-column prop="scope" label="批准范围" width="120" />
        <el-table-column label="到期原因" width="120">
          <template #default="{ row }">
            <el-tag :type="row.dueReason === 'REQUAL_OVERDUE' ? 'danger' : 'warning'" size="small">
              {{ dueReasonLabel(row.dueReason) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="证书到期" width="120">
          <template #default="{ row }">{{ formatDate(row.validUntil) }}</template>
        </el-table-column>
        <el-table-column label="再确认到期" width="120">
          <template #default="{ row }">{{ formatDate(row.nextRequalificationAt) }}</template>
        </el-table-column>
      </el-table>
      <el-empty v-if="!expiringLoading && expiringList.length === 0" description="30 天内没有到期或需再确认的批准" />
    </el-dialog>

    <el-dialog v-model="performanceBoardVisible" title="供应商绩效看板" width="1000px">
      <div class="perf-toolbar">
        <span class="muted">评分 = 外协准时率 ×40 + IQC 合格率 ×40 + 问题扣分 20（NCR / 开放 SCAR）</span>
        <el-button size="small" :loading="performanceBoardLoading" @click="loadPerformanceBoard">刷新</el-button>
      </div>
      <el-table :data="performanceBoard" v-loading="performanceBoardLoading" size="small">
        <el-table-column label="供应商" min-width="200">
          <template #default="{ row }">{{ row.supplierCode }} {{ row.supplierName }}</template>
        </el-table-column>
        <el-table-column label="外协准时率" width="120">
          <template #default="{ row }">{{ rateText(row.outsourcing.onTimeRate) }}</template>
        </el-table-column>
        <el-table-column label="IQC 合格率" width="120">
          <template #default="{ row }">{{ rateText(row.iqc.passRate) }}</template>
        </el-table-column>
        <el-table-column prop="ncrCount" label="NCR" width="80" />
        <el-table-column label="开放 SCAR" width="130">
          <template #default="{ row }">
            {{ row.scar.open }}
            <span v-if="row.scar.overdue" class="overdue">（逾期 {{ row.scar.overdue }}）</span>
          </template>
        </el-table-column>
        <el-table-column label="评分" width="80">
          <template #default="{ row }"><strong>{{ row.score }}</strong></template>
        </el-table-column>
        <el-table-column label="评级" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="ratingType(row.rating)">{{ row.rating }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click="openPerformanceById(row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <el-drawer
      v-model="performanceVisible"
      :title="`绩效与 SCAR · ${currentSupplier?.name || ''}`"
      size="1000px"
    >
      <div v-loading="performanceLoading">
        <el-row v-if="performance" :gutter="12" class="perf-stats">
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">{{ performance.score }}</div>
              <div class="stat-label">综合评分</div>
            </div>
          </el-col>
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">
                <el-tag :type="ratingType(performance.rating)">{{ performance.rating }}</el-tag>
              </div>
              <div class="stat-label">绩效评级</div>
            </div>
          </el-col>
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">{{ rateText(performance.outsourcing.onTimeRate) }}</div>
              <div class="stat-label">外协准时率</div>
            </div>
          </el-col>
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">{{ rateText(performance.iqc.passRate) }}</div>
              <div class="stat-label">IQC 合格率</div>
            </div>
          </el-col>
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">{{ performance.ncrCount }}</div>
              <div class="stat-label">关联 NCR</div>
            </div>
          </el-col>
          <el-col :span="4">
            <div class="stat">
              <div class="stat-value">{{ performance.scar.open }}</div>
              <div class="stat-label">开放 SCAR</div>
            </div>
          </el-col>
        </el-row>

        <div class="perf-section-head">
          <span>SCAR 纠正措施（{{ scars.length }}）</span>
          <el-button type="primary" size="small" @click="openScarCreate">新建 SCAR</el-button>
        </div>
        <el-table :data="scars" size="small">
          <el-table-column prop="scarNo" label="SCAR 编号" width="170" />
          <el-table-column label="来源" width="150">
            <template #default="{ row }">
              {{ scarSourceLabel(row.sourceType) }}<span v-if="row.sourceRef"> · {{ row.sourceRef }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="title" label="问题标题" min-width="200" show-overflow-tooltip />
          <el-table-column label="严重度" width="90">
            <template #default="{ row }">
              <el-tag size="small" :type="severityType(row.severity)">{{ severityLabel(row.severity) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="要求完成" width="130">
            <template #default="{ row }">
              <span :class="{ overdue: isScarOverdue(row) }">{{ row.dueDate ? String(row.dueDate).slice(0, 10) : '-' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <el-tag size="small" :type="scarStatusType(row.status)">{{ scarStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="有效性" width="110">
            <template #default="{ row }">{{ effectivenessLabel(row.effectiveness) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="80" fixed="right">
            <template #default="{ row }">
              <el-button size="small" link type="primary" @click="openScarEdit(row)">处理</el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无 SCAR 记录" :image-size="60" />
          </template>
        </el-table>
      </div>
    </el-drawer>

    <el-dialog
      v-model="scarDialogVisible"
      :title="scarForm.id ? `处理 SCAR · ${scarForm.scarNo}` : '新建 SCAR'"
      width="760px"
    >
      <el-form :model="scarForm" label-width="110px">
        <el-form-item label="问题标题" required>
          <el-input v-model="scarForm.title" />
        </el-form-item>
        <el-form-item label="问题描述" required>
          <el-input v-model="scarForm.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="来源类型">
              <el-select v-model="scarForm.sourceType" style="width: 100%">
                <el-option label="来料检验 IQC" value="IQC" />
                <el-option label="外协 OUTSOURCING" value="OUTSOURCING" />
                <el-option label="不合格品 NCR" value="NCR" />
                <el-option label="审核 AUDIT" value="AUDIT" />
                <el-option label="其他 OTHER" value="OTHER" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源单号">
              <el-input v-model="scarForm.sourceRef" placeholder="检验单/外协单/NCR 编号" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="严重度">
              <el-select v-model="scarForm.severity" style="width: 100%">
                <el-option label="轻微 MINOR" value="MINOR" />
                <el-option label="主要 MAJOR" value="MAJOR" />
                <el-option label="严重 CRITICAL" value="CRITICAL" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="要求完成日期">
              <el-date-picker
                v-model="scarForm.dueDate"
                type="date"
                value-format="YYYY-MM-DD"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="遏制措施">
          <el-input v-model="scarForm.containment" type="textarea" :rows="2" placeholder="立即隔离/挑选/退货等" />
        </el-form-item>
        <template v-if="scarForm.id">
          <el-form-item label="处理状态">
            <el-select v-model="scarForm.status" style="width: 100%">
              <el-option label="待供应商响应 OPEN" value="OPEN" />
              <el-option label="已提交 SUBMITTED" value="SUBMITTED" />
              <el-option label="已验证 VERIFIED" value="VERIFIED" />
              <el-option label="已关闭 CLOSED" value="CLOSED" />
            </el-select>
          </el-form-item>
          <el-form-item label="根因分析">
            <el-input v-model="scarForm.rootCause" type="textarea" :rows="2" />
          </el-form-item>
          <el-form-item label="纠正措施">
            <el-input v-model="scarForm.correctiveAction" type="textarea" :rows="2" />
          </el-form-item>
          <el-form-item label="预防措施">
            <el-input v-model="scarForm.preventiveAction" type="textarea" :rows="2" />
          </el-form-item>
          <el-form-item label="有效性验证">
            <el-select v-model="scarForm.effectiveness" clearable style="width: 100%">
              <el-option label="有效 EFFECTIVE" value="EFFECTIVE" />
              <el-option label="无效 NOT_EFFECTIVE" value="NOT_EFFECTIVE" />
              <el-option label="待验证 PENDING" value="PENDING" />
            </el-select>
          </el-form-item>
        </template>
        <el-form-item label="备注">
          <el-input v-model="scarForm.remarks" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="scarDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="scarSaving" @click="saveScar">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { supplierApi } from '../../../api'
import type { Supplier } from '../../../types'
import { ElMessage, ElMessageBox } from 'element-plus'

const loading = ref(false)
const tableData = ref<Supplier[]>([])
const dialogVisible = ref(false)
const dialogTitle = ref('新建供应商')
const isEdit = ref(false)

const form = reactive({
  id: '',
  code: '',
  name: '',
  type: '',
  contactName: '',
  phone: '',
  email: '',
  address: '',
  status: 'ACTIVE',
  isTemporary: false,
})

function supplierStatusLabel(status: string) {
  if (status === 'ACTIVE') return '启用'
  if (status === 'PENDING_APPROVAL') return '待批准'
  if (status === 'INACTIVE') return '禁用'
  return status || '-'
}

function supplierStatusTag(status: string) {
  if (status === 'ACTIVE') return 'success'
  if (status === 'PENDING_APPROVAL') return 'warning'
  return 'info'
}

async function fetchData() {
  loading.value = true
  try {
    const res = await supplierApi.findAll()
    tableData.value = res.data
  } catch (error) {
    console.error(error)
  } finally {
    loading.value = false
  }
}

function handleCreate() {
  dialogTitle.value = '新建供应商'
  isEdit.value = false
  Object.assign(form, {
    id: '',
    code: '',
    name: '',
    type: '',
    contactName: '',
    phone: '',
    email: '',
    address: '',
    status: 'ACTIVE',
    isTemporary: false,
  })
  dialogVisible.value = true
}

function handleEdit(row: Supplier) {
  dialogTitle.value = '编辑供应商'
  isEdit.value = true
  Object.assign(form, {
    id: row.id,
    code: row.code,
    name: row.name,
    type: row.type || '',
    contactName: row.contactName || '',
    phone: row.phone || '',
    email: row.email || '',
    address: row.address || '',
    status: row.status,
    isTemporary: (row as any).isTemporary || false,
  })
  dialogVisible.value = true
}

async function handleSubmit() {
  try {
    if (isEdit.value) {
      await supplierApi.update(form.id, form)
      ElMessage.success('更新成功')
    } else {
      await supplierApi.create(form)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } catch (error) {
    console.error(error)
    ElMessage.error('操作失败')
  }
}

async function handleDelete(row: Supplier) {
  try {
    await ElMessageBox.confirm('确定要删除该供应商吗?', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await supplierApi.delete(row.id)
    ElMessage.success('删除成功')
    fetchData()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(error)
      ElMessage.error('删除失败')
    }
  }
}

onMounted(() => {
  fetchData()
})

// ── 供应商批准（ASL / 特殊过程） ──
const approvalDrawerVisible = ref(false)
const approvalLoading = ref(false)
const currentSupplier = ref<Supplier | null>(null)
const approvals = ref<any[]>([])
const approvalDialogVisible = ref(false)
const approvalEditId = ref('')
const approvalSaving = ref(false)
const approvalForm = reactive({
  approvalType: 'ASL',
  scope: '',
  specification: '',
  approvalBody: '',
  approvalSource: 'INTERNAL',
  customerName: '',
  certificateNo: '',
  validFrom: '',
  validUntil: '',
  requalificationCycleDays: 0,
  remarks: '',
})

const scopeOptions = computed(() => {
  const asl = ['*', '铝合金', '钢', '钛合金', '高温合金', '铜合金', '标准件', '其他']
  const process = ['*', '热处理', '表面处理', '阳极氧化', '喷涂', '无损检测', '特殊清洗']
  return approvalForm.approvalType === 'PROCESS' ? process : asl
})

const expiringVisible = ref(false)
const expiringLoading = ref(false)
const expiringList = ref<any[]>([])

function errorMessage(error: any) {
  const message = error?.response?.data?.message
  return Array.isArray(message) ? message.join('; ') : message || '操作失败'
}

async function openApprovals(row: Supplier) {
  currentSupplier.value = row
  approvalDrawerVisible.value = true
  await fetchApprovals()
}

async function fetchApprovals() {
  if (!currentSupplier.value) return
  approvalLoading.value = true
  try {
    const res = await supplierApi.findApprovals(currentSupplier.value.id)
    approvals.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    approvalLoading.value = false
  }
}

function openApprovalCreate() {
  approvalEditId.value = ''
  Object.assign(approvalForm, {
    approvalType: 'ASL',
    scope: '',
    specification: '',
    approvalBody: '',
    approvalSource: 'INTERNAL',
    customerName: '',
    certificateNo: '',
    validFrom: '',
    validUntil: '',
    requalificationCycleDays: 0,
    remarks: '',
  })
  approvalDialogVisible.value = true
}

function openApprovalEdit(row: any) {
  approvalEditId.value = row.id
  Object.assign(approvalForm, {
    approvalType: row.approvalType,
    scope: row.scope,
    specification: row.specification || '',
    approvalBody: row.approvalBody || '',
    approvalSource: row.approvalSource || 'INTERNAL',
    customerName: row.customerName || '',
    certificateNo: row.certificateNo || '',
    validFrom: row.validFrom ? String(row.validFrom).slice(0, 10) : '',
    validUntil: row.validUntil ? String(row.validUntil).slice(0, 10) : '',
    requalificationCycleDays: row.requalificationCycleDays || 0,
    remarks: row.remarks || '',
  })
  approvalDialogVisible.value = true
}

async function saveApproval() {
  if (!approvalForm.scope) {
    ElMessage.warning('请选择或输入批准范围')
    return
  }
  if (approvalForm.approvalSource === 'CUSTOMER' && !approvalForm.customerName.trim()) {
    ElMessage.warning('客户批准必须填写客户名称')
    return
  }
  const cycle = approvalForm.requalificationCycleDays || null
  approvalSaving.value = true
  try {
    if (approvalEditId.value) {
      await supplierApi.updateApproval(approvalEditId.value, {
        specification: approvalForm.specification,
        approvalBody: approvalForm.approvalBody,
        approvalSource: approvalForm.approvalSource,
        customerName: approvalForm.customerName || null,
        certificateNo: approvalForm.certificateNo,
        validFrom: approvalForm.validFrom || undefined,
        validUntil: approvalForm.validUntil || undefined,
        requalificationCycleDays: cycle,
        remarks: approvalForm.remarks,
      })
      ElMessage.success('批准已更新')
    } else {
      await supplierApi.createApproval(currentSupplier.value!.id, {
        approvalType: approvalForm.approvalType,
        scope: approvalForm.scope,
        specification: approvalForm.specification,
        approvalBody: approvalForm.approvalBody,
        approvalSource: approvalForm.approvalSource,
        customerName: approvalForm.customerName || undefined,
        certificateNo: approvalForm.certificateNo,
        validFrom: approvalForm.validFrom || undefined,
        validUntil: approvalForm.validUntil || undefined,
        requalificationCycleDays: cycle,
        remarks: approvalForm.remarks,
      })
      ElMessage.success('批准已新增')
    }
    approvalDialogVisible.value = false
    await fetchApprovals()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    approvalSaving.value = false
  }
}

async function revokeApproval(row: any) {
  try {
    await ElMessageBox.confirm(`确定撤销批准「${row.scope}」吗？撤销后将不能用于采购或外协。`, '提示', {
      confirmButtonText: '确定撤销',
      cancelButtonText: '取消',
      type: 'warning',
    })
    await supplierApi.revokeApproval(row.id)
    ElMessage.success('已撤销')
    await fetchApprovals()
  } catch (error) {
    if (error !== 'cancel' && error !== 'close') ElMessage.error(errorMessage(error))
  }
}

function formatDate(value?: string) {
  return value ? String(value).slice(0, 10) : '-'
}

function approvalStateLabel(row: any) {
  if (row.status === 'REVOKED') return '已撤销'
  if (row.status === 'SUSPENDED') return '已暂停'
  if (row.validUntil && new Date(row.validUntil).getTime() < Date.now()) return '已过期'
  if (row.nextRequalificationAt && new Date(row.nextRequalificationAt).getTime() < Date.now()) {
    return '再确认逾期'
  }
  if (row.validUntil && new Date(row.validUntil).getTime() - Date.now() <= 30 * 86400000) {
    return '即将到期'
  }
  if (
    row.nextRequalificationAt &&
    new Date(row.nextRequalificationAt).getTime() - Date.now() <= 30 * 86400000
  ) {
    return '再确认临近'
  }
  return '有效'
}

function approvalStateType(row: any) {
  const label = approvalStateLabel(row)
  if (label === '有效') return 'success'
  if (label === '即将到期' || label === '再确认临近') return 'warning'
  return 'danger'
}

function isOverdue(value?: string) {
  return !!value && new Date(value).getTime() < Date.now()
}

function sourceLabel(source?: string) {
  if (source === 'NADCAP') return 'NADCAP'
  if (source === 'CUSTOMER') return '客户批准'
  return '内部批准'
}

function sourceTagType(source?: string) {
  if (source === 'NADCAP') return 'success'
  if (source === 'CUSTOMER') return 'warning'
  return 'info'
}

function dueReasonLabel(reason?: string) {
  if (reason === 'REQUAL_OVERDUE') return '再确认逾期'
  if (reason === 'REQUAL_DUE') return '再确认临近'
  return '证书到期'
}

function methodLabel(method?: string) {
  const map: Record<string, string> = {
    FURNACE_TUS: '炉温均匀性 TUS',
    SOLUTION_ANALYSIS: '槽液分析',
    NDT_PERSONNEL: 'NDT 人员资格',
    EQUIPMENT: '设备校验',
    OTHER: '其他',
  }
  return map[method || ''] || method || '-'
}

// ── 特殊过程再确认 ──
const requalifyVisible = ref(false)
const requalifySaving = ref(false)
const requalifyTarget = ref<any>(null)
const requalifyForm = reactive({
  method: 'FURNACE_TUS',
  performedAt: '',
  result: 'PASSED',
  certificateNo: '',
  performedBy: '',
  nextDueAt: '',
  remarks: '',
})

function openRequalify(row: any) {
  requalifyTarget.value = row
  Object.assign(requalifyForm, {
    method: 'FURNACE_TUS',
    performedAt: new Date().toISOString().slice(0, 10),
    result: 'PASSED',
    certificateNo: '',
    performedBy: '',
    nextDueAt: '',
    remarks: '',
  })
  requalifyVisible.value = true
}

async function saveRequalify() {
  if (!requalifyTarget.value) return
  requalifySaving.value = true
  try {
    await supplierApi.requalifyApproval(requalifyTarget.value.id, {
      method: requalifyForm.method,
      performedAt: requalifyForm.performedAt || undefined,
      result: requalifyForm.result,
      certificateNo: requalifyForm.certificateNo || undefined,
      performedBy: requalifyForm.performedBy || undefined,
      nextDueAt: requalifyForm.nextDueAt || undefined,
      remarks: requalifyForm.remarks || undefined,
    })
    ElMessage.success(
      requalifyForm.result === 'PASSED' ? '再确认通过，批准已续期' : '再确认不合格，批准已暂停',
    )
    requalifyVisible.value = false
    await fetchApprovals()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    requalifySaving.value = false
  }
}

// ── 再确认记录 ──
const recordsVisible = ref(false)
const recordsLoading = ref(false)
const requalificationList = ref<any[]>([])

async function openRequalifications(row: any) {
  recordsVisible.value = true
  recordsLoading.value = true
  requalificationList.value = []
  try {
    const res = await supplierApi.findRequalifications(row.id)
    requalificationList.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    recordsLoading.value = false
  }
}

async function openExpiring() {
  expiringVisible.value = true
  expiringLoading.value = true
  try {
    const res = await supplierApi.findExpiringApprovals(30)
    expiringList.value = res.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    expiringLoading.value = false
  }
}

// ── 供应商绩效与 SCAR ──
const performanceBoardVisible = ref(false)
const performanceBoardLoading = ref(false)
const performanceBoard = ref<any[]>([])
const performanceVisible = ref(false)
const performanceLoading = ref(false)
const performance = ref<any>(null)
const scars = ref<any[]>([])
const scarDialogVisible = ref(false)
const scarSaving = ref(false)
const scarForm = reactive({
  id: '',
  scarNo: '',
  title: '',
  description: '',
  sourceType: 'IQC',
  sourceRef: '',
  severity: 'MAJOR',
  dueDate: '',
  containment: '',
  status: 'OPEN',
  rootCause: '',
  correctiveAction: '',
  preventiveAction: '',
  effectiveness: '',
  remarks: '',
})

function rateText(value: number | null | undefined) {
  return value === null || value === undefined ? '-' : `${value}%`
}

function ratingType(rating: string) {
  return (
    { A: 'success', B: 'primary', C: 'warning', D: 'danger' } as Record<string, string>
  )[rating] || 'info'
}

function scarSourceLabel(sourceType: string) {
  return (
    {
      IQC: '来料检验',
      OUTSOURCING: '外协',
      NCR: '不合格品',
      AUDIT: '审核',
      OTHER: '其他',
    } as Record<string, string>
  )[sourceType] || sourceType || '-'
}

function severityLabel(severity: string) {
  return (
    { MINOR: '轻微', MAJOR: '主要', CRITICAL: '严重' } as Record<string, string>
  )[severity] || severity || '-'
}

function severityType(severity: string) {
  return (
    { MINOR: 'info', MAJOR: 'warning', CRITICAL: 'danger' } as Record<string, string>
  )[severity] || 'info'
}

function scarStatusLabel(status: string) {
  return (
    { OPEN: '待响应', SUBMITTED: '已提交', VERIFIED: '已验证', CLOSED: '已关闭' } as Record<string, string>
  )[status] || status || '-'
}

function scarStatusType(status: string) {
  return (
    { OPEN: 'danger', SUBMITTED: 'warning', VERIFIED: 'success', CLOSED: 'info' } as Record<string, string>
  )[status] || 'info'
}

function effectivenessLabel(value?: string) {
  return (
    { EFFECTIVE: '有效', NOT_EFFECTIVE: '无效', PENDING: '待验证' } as Record<string, string>
  )[value || ''] || '-'
}

function isScarOverdue(row: any) {
  return Boolean(row.dueDate) && row.status !== 'CLOSED' && new Date(row.dueDate).getTime() < Date.now()
}

async function loadPerformanceBoard() {
  performanceBoardLoading.value = true
  try {
    const res = await supplierApi.performance()
    performanceBoard.value = res.data?.items || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    performanceBoardLoading.value = false
  }
}

async function openPerformanceBoard() {
  performanceBoardVisible.value = true
  await loadPerformanceBoard()
}

async function loadPerformance() {
  if (!currentSupplier.value) return
  performanceLoading.value = true
  try {
    const res = await supplierApi.supplierPerformance(currentSupplier.value.id)
    performance.value = res.data
    scars.value = res.data?.scars || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    performanceLoading.value = false
  }
}

async function openPerformance(row: Supplier) {
  currentSupplier.value = row
  performanceVisible.value = true
  performance.value = null
  scars.value = []
  await loadPerformance()
}

async function openPerformanceById(row: any) {
  const supplier = tableData.value.find((item) => item.id === row.supplierId)
  currentSupplier.value =
    supplier || ({ id: row.supplierId, name: row.supplierName } as Supplier)
  performanceVisible.value = true
  await loadPerformance()
}

function openScarCreate() {
  if (!currentSupplier.value) return
  Object.assign(scarForm, {
    id: '',
    scarNo: '',
    title: '',
    description: '',
    sourceType: 'IQC',
    sourceRef: '',
    severity: 'MAJOR',
    dueDate: '',
    containment: '',
    status: 'OPEN',
    rootCause: '',
    correctiveAction: '',
    preventiveAction: '',
    effectiveness: '',
    remarks: '',
  })
  scarDialogVisible.value = true
}

function openScarEdit(row: any) {
  Object.assign(scarForm, {
    id: row.id,
    scarNo: row.scarNo,
    title: row.title,
    description: row.description,
    sourceType: row.sourceType,
    sourceRef: row.sourceRef || '',
    severity: row.severity,
    dueDate: row.dueDate ? String(row.dueDate).slice(0, 10) : '',
    containment: row.containment || '',
    status: row.status,
    rootCause: row.rootCause || '',
    correctiveAction: row.correctiveAction || '',
    preventiveAction: row.preventiveAction || '',
    effectiveness: row.effectiveness || '',
    remarks: row.remarks || '',
  })
  scarDialogVisible.value = true
}

async function saveScar() {
  if (!scarForm.title.trim() || !scarForm.description.trim()) {
    ElMessage.warning('请填写问题标题与问题描述')
    return
  }
  scarSaving.value = true
  try {
    const payload = {
      title: scarForm.title.trim(),
      description: scarForm.description.trim(),
      sourceType: scarForm.sourceType,
      sourceRef: scarForm.sourceRef || undefined,
      severity: scarForm.severity,
      dueDate: scarForm.dueDate || null,
      containment: scarForm.containment || undefined,
      remarks: scarForm.remarks || undefined,
    }
    if (scarForm.id) {
      await supplierApi.updateScar(scarForm.id, {
        ...payload,
        status: scarForm.status,
        rootCause: scarForm.rootCause || undefined,
        correctiveAction: scarForm.correctiveAction || undefined,
        preventiveAction: scarForm.preventiveAction || undefined,
        effectiveness: scarForm.effectiveness || undefined,
      })
      ElMessage.success('SCAR 已更新')
    } else {
      await supplierApi.createScar({
        ...payload,
        supplierId: currentSupplier.value?.id,
      })
      ElMessage.success('SCAR 已创建')
    }
    scarDialogVisible.value = false
    await loadPerformance()
    if (performanceBoardVisible.value) {
      await loadPerformanceBoard()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    scarSaving.value = false
  }
}
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.approval-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.muted {
  color: #909399;
  font-size: 12px;
}

.text-danger {
  color: #f56c6c;
  font-weight: 600;
}

.perf-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.perf-stats {
  margin-bottom: 16px;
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

.overdue {
  color: #f56c6c;
  font-weight: 600;
}

.perf-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 16px 0 8px;
  font-weight: 600;
  color: #303133;
}
</style>