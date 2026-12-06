<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { buildSchedule, clockLabel, evaluate } from '../domain/plan'
import type { Slot } from '../domain/plan'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const error = ref('')
const confirmReset = ref(false)
const live = computed(() => evaluate(app.state.items, app.state.floor))
const schedule = computed(() => buildSchedule(app.state.items, app.state.floor))
const running = computed(() => schedule.value.slots.find(slot => slot.status === 'running'))
const nextWaiting = computed(() => schedule.value.slots.find(slot => slot.status === 'waiting'))
const canOperate = computed(() => app.state.role === 'operator')

function setClock(event: Event) {
  error.value = workspace.clock((event.target as HTMLInputElement).value)
}
function setShift(event: Event) {
  error.value = workspace.shift((event.target as HTMLInputElement).value)
}
function jumpToFinish() {
  if (running.value) error.value = workspace.clock(clockLabel(running.value.finishMin))
}
function reset() {
  if (!confirmReset.value) {
    confirmReset.value = true
    return
  }
  confirmReset.value = false
  error.value = workspace.resetFloor()
}
function slotTone(slot: Slot) {
  return slot.lateMin > 0 ? 'warn' : slot.status === 'waiting' ? 'neutral' : 'good'
}
function slotStatus(slot: Slot) {
  return { done: '已完工', running: '在台上', waiting: '待开工' }[slot.status]
}
function slotTiming(slot: Slot) {
  const span = `${clockLabel(slot.startMin)}–${clockLabel(slot.finishMin)}`
  if (slot.status === 'done') return `实际 ${span}`
  if (slot.status === 'running') return `开工 ${clockLabel(slot.startMin)} · 预计 ${clockLabel(slot.finishMin)} 收工`
  return `预计 ${span}`
}
function lateText(slot: Slot) {
  return slot.lateMin > 0 ? `晚 ${slot.lateMin} 分钟 · 整盘 ${slot.pieces} 件修边` : '准点 · 不用修边'
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="一张台一次做一盘、中途不停；开工占台，收工后照实际时刻重排。" />
    <div class="work-grid">
      <div class="result-stack">
        <section class="panel">
          <h2>台位时钟</h2>
          <div class="form-grid compact">
            <label class="field"><span>开班时刻<small>HH:MM</small></span>
              <input type="time" :value="clockLabel(app.state.floor.shiftMin)" :disabled="!canOperate" @change="setShift" /></label>
            <label class="field"><span>台位时钟<small>HH:MM</small></span>
              <input type="time" :value="clockLabel(app.state.floor.clockMin)" :disabled="!canOperate" @change="setClock" /></label>
          </div>
          <div class="actions action-row">
            <AppButton v-if="running" @click="jumpToFinish">台钟跳到 {{ clockLabel(running.finishMin) }}（预计收工）</AppButton>
            <AppButton :disabled="!canOperate" @click="reset">{{ confirmReset ? '确认重置台位' : '重置台位' }}</AppButton>
          </div>
          <p><small>排程与记件保存在本机。开工时刻一经锁定，断网恢复后沿用；收工重试不重复记件。</small></p>
        </section>
        <section class="panel">
          <div class="actions"><h2>接浇顺序</h2><StatusPill :tone="running ? 'warn' : 'neutral'">{{ running ? '台位占用' : '台位空闲' }}</StatusPill></div>
          <ol v-if="schedule.slots.length" class="slots">
            <li v-for="slot in schedule.slots" :key="slot.id" class="slot-row" :data-status="slot.status">
              <div class="slot-main">
                <strong>{{ slot.name }}</strong>
                <small>{{ slot.pieces }} 件 · {{ slot.minutes }} 分钟 · 最晚 {{ clockLabel(slot.dueMin) }}</small>
                <small>{{ slotTiming(slot) }} · {{ lateText(slot) }}</small>
              </div>
              <StatusPill :tone="slotTone(slot)">{{ slotStatus(slot) }}</StatusPill>
              <AppButton v-if="slot.id === nextWaiting?.id && !running" class="small-button" primary :disabled="!canOperate" @click="error = workspace.start(slot.id)">开工</AppButton>
              <AppButton v-if="slot.status === 'running'" class="small-button" primary :disabled="!canOperate" @click="error = workspace.finish(slot.id)">收工</AppButton>
            </li>
          </ol>
          <p v-else class="empty">清册里没有本班接浇的盘。</p>
          <div class="actions action-row">
            <AppButton primary :disabled="app.state.role === 'reader'" @click="error = workspace.replan()">{{ meta.action }}</AppButton>
            <RouterLink class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        </section>
      </div>
      <ResultPanel :result="live" />
    </div>
  </main>
</template>
