<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { clockLabel, handoffSummary } from '../domain/plan'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
const summary = computed(() => handoffSummary(app.state.items, app.state.floor))
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="预计要修和已做完要修分开列，接班师傅一眼分清。" />
    <div class="handoff-grid">
      <section class="panel">
        <div class="actions"><h2>预计要修</h2><StatusPill :tone="summary.predicted.length ? 'warn' : 'good'">{{ summary.predicted.length }} 盘</StatusPill></div>
        <ul v-if="summary.predicted.length" class="findings">
          <li v-for="slot in summary.predicted" :key="slot.id">
            <div><h3>{{ slot.name }}</h3><p>{{ slot.pieces }} 件 · 预计 {{ clockLabel(slot.finishMin) }} 收工（最晚 {{ clockLabel(slot.dueMin) }}）</p></div>
            <StatusPill tone="warn">预计晚 {{ slot.lateMin }} 分钟</StatusPill>
          </li>
        </ul>
        <p v-else>没有预计晚收工的盘。</p>
      </section>
      <section class="panel">
        <div class="actions"><h2>已做完要修</h2><StatusPill :tone="summary.doneLate.length ? 'warn' : 'good'">{{ summary.doneLate.length }} 盘</StatusPill></div>
        <ul v-if="summary.doneLate.length" class="findings">
          <li v-for="slot in summary.doneLate" :key="slot.id">
            <div><h3>{{ slot.name }}</h3><p>{{ slot.pieces }} 件 · 实际 {{ clockLabel(slot.finishMin) }} 收工（最晚 {{ clockLabel(slot.dueMin) }}）· 已记件</p></div>
            <StatusPill tone="warn">已晚 {{ slot.lateMin }} 分钟</StatusPill>
          </li>
        </ul>
        <p v-else>已收工的盘都准点。</p>
        <p><small>本班已记件 {{ summary.loggedPieces }} 件 · 收工重试不重复记件。</small></p>
      </section>
    </div>
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>排程历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 盘在排</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed, summary)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无排程快照。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
