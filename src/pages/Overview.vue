<script setup lang="ts">
import { computed } from 'vue'
import { meta } from '../core/workspace'
import { evaluate, handoffSummary } from '../domain/plan'
import { useWorkspace } from '../store'
import PlotPanel from '../components/PlotPanel.vue'

const app = useWorkspace()
const current = computed(() => evaluate(app.state.items, app.state.floor))
const logged = computed(() => handoffSummary(app.state.items, app.state.floor).loggedPieces)
</script>

<template>
  <main>
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-kicker">{{ meta.direction }}</span>
        <h1>{{ meta.title.split('·').at(-1) }}</h1><p>{{ meta.intro }}</p>
        <div class="actions"><RouterLink class="app-link" to="/workbench">{{ meta.modules[2] }} →</RouterLink><RouterLink to="/records">{{ meta.modules[1] }}</RouterLink></div>
      </div>
      <div class="hero-figure"><PlotPanel :plot="current.plot" /></div>
    </section>
    <div class="overview-grid">
      <section class="panel"><h2>今日工作</h2><p>{{ meta.scenario }}</p><ol class="inline-list"><li v-for="step in meta.playbook.slice(0, 3)" :key="step">{{ step }}</li></ol></section>
      <section class="panel"><h2>工作区进度</h2><p>{{ app.state.items.length }} {{ meta.unit }}在册 · {{ app.state.runs.length }} 份排程快照 · {{ app.state.handoffs.length }} 份已签发交接 · 已记件 {{ logged }} 件</p>
        <RouterLink class="app-link" to="/handoff">查看{{ meta.modules[3] }}</RouterLink>
      </section>
    </div>
  </main>
</template>
