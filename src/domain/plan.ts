import type { Finding, Floor, Item, Metric, Plot, PlotBlock, PlotPath, Result } from '../core/types'

export const DEFAULT_SHIFT_MIN = 9 * 60

export function parseClock(value: string): number | undefined {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim())
  return match ? Number(match[1]) * 60 + Number(match[2]) : undefined
}

export function clockLabel(min: number) {
  return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0')
}

export type SlotStatus = 'done' | 'running' | 'waiting'
export type Slot = {
  id: string; name: string; pieces: number; minutes: number
  readyMin: number; dueMin: number; startMin: number; finishMin: number
  lateMin: number; status: SlotStatus
}
export type Schedule = { slots: Slot[]; invalid: Item[]; deferred: Item[]; fromMin: number }

type TraySpec = { id: string; name: string; pieces: number; minutes: number; readyMin: number; dueMin: number }
type Score = [number, number, number]

function specOf(item: Item): TraySpec | undefined {
  const pieces = Number(item.values.pieces)
  const minutes = Number(item.values.minutes)
  const readyMin = parseClock(String(item.values.ready ?? ''))
  const dueMin = parseClock(String(item.values.due ?? ''))
  if (!Number.isInteger(pieces) || pieces <= 0) return
  if (!Number.isFinite(minutes) || minutes <= 0) return
  if (readyMin === undefined || dueMin === undefined) return
  return { id: item.id, name: item.name, pieces, minutes, readyMin, dueMin }
}

function sequence(order: TraySpec[], fromMin: number) {
  let table = fromMin
  const slots = order.map(tray => {
    const startMin = Math.max(table, tray.readyMin)
    const finishMin = startMin + tray.minutes
    table = finishMin
    return { ...tray, startMin, finishMin, lateMin: finishMin - tray.dueMin }
  })
  const rework = slots.reduce((sum, slot) => sum + (slot.lateMin > 0 ? slot.pieces : 0), 0)
  const maxLate = slots.reduce((late, slot) => Math.max(late, slot.lateMin), 0)
  const finishSum = slots.reduce((sum, slot) => sum + slot.finishMin, 0)
  return { slots, score: [rework, maxLate, finishSum] as Score }
}

function better(a: Score, b: Score) {
  return a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])))
}

function permutations(list: TraySpec[]): TraySpec[][] {
  if (list.length <= 1) return [list]
  return list.flatMap((tray, index) =>
    permutations([...list.slice(0, index), ...list.slice(index + 1)]).map(rest => [tray, ...rest]))
}

// 一张台一次做一盘：先让整盘修边的总件数最少，再让最迟那盘少晚几分钟。
export function orderTrays(trays: TraySpec[], fromMin: number): TraySpec[] {
  if (trays.length <= 1) return [...trays]
  if (trays.length <= 8) {
    let best: TraySpec[] = []
    let bestScore: Score | undefined
    for (const order of permutations(trays)) {
      const { score } = sequence(order, fromMin)
      if (!bestScore || better(score, bestScore)) {
        best = order
        bestScore = score
      }
    }
    return best
  }
  let current = [...trays].sort((a, b) => a.dueMin - b.dueMin || a.readyMin - b.readyMin)
  let currentScore = sequence(current, fromMin).score
  for (let pass = 0; pass < 60; pass++) {
    let improved = false
    for (let i = 0; i < current.length - 1; i++) {
      for (let j = i + 1; j < current.length; j++) {
        const trial = [...current]
        const [moved] = trial.splice(j, 1)
        trial.splice(i, 0, moved)
        const score = sequence(trial, fromMin).score
        if (better(score, currentScore)) {
          current = trial
          currentScore = score
          improved = true
        }
      }
    }
    if (!improved) break
  }
  return current
}

export function buildSchedule(items: Item[], floor: Floor): Schedule {
  const invalid: Item[] = []
  const deferred: Item[] = []
  const waiting: TraySpec[] = []
  const doneTrays: { spec: TraySpec; startedMin: number; doneMin: number }[] = []
  const runningTrays: { spec: TraySpec; startedMin: number }[] = []
  for (const item of items) {
    const activity: Floor['trays'][string] | undefined = floor.trays[item.id]
    const hasActivity = activity !== undefined && (activity.startedMin !== undefined || activity.doneMin !== undefined)
    if (!hasActivity && item.values.scope !== '本班接浇') {
      deferred.push(item)
      continue
    }
    const spec = specOf(item)
    if (!spec) {
      invalid.push(item)
      continue
    }
    if (activity?.doneMin !== undefined) {
      doneTrays.push({ spec, startedMin: activity.startedMin ?? activity.doneMin - spec.minutes, doneMin: activity.doneMin })
    } else if (activity?.startedMin !== undefined) {
      runningTrays.push({ spec, startedMin: activity.startedMin })
    } else {
      waiting.push(spec)
    }
  }
  const lastDoneMin = doneTrays.reduce((late, tray) => Math.max(late, tray.doneMin), -Infinity)
  const runningFinish = runningTrays.reduce((late, tray) => Math.max(late, tray.startedMin + tray.spec.minutes), -Infinity)
  // 开工的盘占住台位，后面的照实际收工时间重排。
  const fromMin = runningTrays.length ? runningFinish : Math.max(floor.shiftMin, floor.clockMin, lastDoneMin)
  const doneSlots: Slot[] = doneTrays
    .sort((a, b) => a.doneMin - b.doneMin)
    .map(tray => ({ ...tray.spec, startMin: tray.startedMin, finishMin: tray.doneMin, lateMin: tray.doneMin - tray.spec.dueMin, status: 'done' }))
  const runningSlots: Slot[] = runningTrays.map(tray => ({
    ...tray.spec, startMin: tray.startedMin, finishMin: tray.startedMin + tray.spec.minutes,
    lateMin: tray.startedMin + tray.spec.minutes - tray.spec.dueMin, status: 'running',
  }))
  const waitingSlots: Slot[] = sequence(orderTrays(waiting, fromMin), fromMin).slots
    .map(slot => ({ ...slot, status: 'waiting' as const }))
  return { slots: [...doneSlots, ...runningSlots, ...waitingSlots], invalid, deferred, fromMin }
}

const STATUS_LABEL: Record<SlotStatus, string> = { done: '已完工', running: '在台上', waiting: '待开工' }

function gantt(slots: Slot[], floor: Floor): Plot {
  const plot: Plot = { title: '接浇台时序（竖纹为最晚收工）', unit: '分钟晚', variant: 'range', marks: [] }
  if (!slots.length) return plot
  const times = slots.flatMap(slot => [slot.startMin, slot.finishMin, slot.dueMin, slot.readyMin])
  const lo = Math.min(floor.shiftMin, ...times)
  const hi = Math.max(floor.clockMin, ...times)
  const span = Math.max(hi - lo, 10)
  const pad = Math.max(2, span * 0.06)
  const width = 260
  const x = (min: number) => ((min - lo + pad) / (span + 2 * pad)) * width
  const blocks: PlotBlock[] = []
  for (const slot of slots) {
    blocks.push({
      x: x(slot.startMin), y: 14, width: Math.max(1.6, x(slot.finishMin) - x(slot.startMin)), height: 26,
      label: `${slot.name} ${clockLabel(slot.startMin)}–${clockLabel(slot.finishMin)}`,
      tone: slot.lateMin > 0 ? 'warn' : slot.status === 'waiting' ? 'neutral' : 'good',
    })
    blocks.push({
      x: x(slot.dueMin) - 0.8, y: 44, width: 1.6, height: 7,
      label: `${slot.name}最晚 ${clockLabel(slot.dueMin)} 收工`, tone: 'warn',
    })
  }
  const now = x(floor.clockMin)
  const paths: PlotPath[] = [{ points: [[now, 8], [now, 56]], tone: 'neutral' }]
  return {
    ...plot,
    marks: slots.map(slot => ({ label: slot.name, value: Math.max(0, slot.lateMin), group: STATUS_LABEL[slot.status] })),
    layout: { width, height: 62, blocks, paths },
  }
}

export function evaluate(items: Item[], floor: Floor): Result {
  const { slots, invalid, deferred } = buildSchedule(items, floor)
  const running = slots.find(slot => slot.status === 'running')
  const next = slots.find(slot => slot.status === 'waiting')
  const doneSlots = slots.filter(slot => slot.status === 'done')
  const predictedSlots = slots.filter(slot => slot.status !== 'done' && slot.lateMin > 0)
  const doneLateSlots = doneSlots.filter(slot => slot.lateMin > 0)
  const predicted = predictedSlots.reduce((sum, slot) => sum + slot.pieces, 0)
  const doneLate = doneLateSlots.reduce((sum, slot) => sum + slot.pieces, 0)
  const logged = doneSlots.reduce((sum, slot) => sum + slot.pieces, 0)
  const lastFinish = slots.reduce((late, slot) => Math.max(late, slot.finishMin), floor.shiftMin)
  const maxLate = slots.reduce((late, slot) => Math.max(late, slot.lateMin), 0)

  const headline = !slots.length ? '等待蜡盘登记'
    : running ? `《${running.name}》在台上，后续预计修边 ${predicted} 件`
    : next ? `先浇《${next.name}》，预计修边 ${predicted} 件`
    : `全部收工，修边 ${doneLate} 件`
  const summary = `台钟 ${clockLabel(floor.clockMin)} · 一张台一次做一盘、中途不停；晚于最晚收工的盘整盘修边，排程先保少修件数，再让最迟那盘少晚几分钟。`

  const metrics: Metric[] = [
    { label: '预计要修', value: `${predicted} 件`, detail: predictedSlots.length ? `${predictedSlots.length} 盘预计晚收工` : '暂无预计晚收工' },
    { label: '已做完要修', value: `${doneLate} 件`, detail: doneLateSlots.length ? `${doneLateSlots.length} 盘已晚收工` : '已收工的盘都准点' },
    { label: '已完工记件', value: `${logged} 件`, detail: `${doneSlots.length} 盘已收工 · 重试不重复` },
    { label: '最迟收工', value: clockLabel(lastFinish), detail: maxLate > 0 ? `最迟盘晚 ${maxLate} 分钟` : '全部准点' },
  ]

  const findings: Finding[] = slots.map(slot => {
    const span = `${clockLabel(slot.startMin)}–${clockLabel(slot.finishMin)}`
    const due = `最晚 ${clockLabel(slot.dueMin)}`
    if (slot.status === 'done') {
      return {
        id: slot.id + '-done', title: slot.name, tone: slot.lateMin > 0 ? 'warn' : 'good',
        value: slot.lateMin > 0 ? `晚 ${slot.lateMin} 分钟` : '准点',
        detail: `${slot.pieces} 件 · 实际 ${span} 收工（${due}）· 已记 ${slot.pieces} 件，收工重试不重复记件。`,
      }
    }
    if (slot.status === 'running') {
      return {
        id: slot.id + '-running', title: slot.name, tone: slot.lateMin > 0 ? 'warn' : 'neutral',
        value: '在台上',
        detail: `${slot.pieces} 件 · 开工 ${clockLabel(slot.startMin)} 已锁定，断网恢复后沿用；预计 ${clockLabel(slot.finishMin)} 收工（${due}）${slot.lateMin > 0 ? `，预计晚 ${slot.lateMin} 分钟，整盘修边` : '，预计准点'}。`,
      }
    }
    return {
      id: slot.id + '-waiting', title: slot.name, tone: slot.lateMin > 0 ? 'warn' : 'neutral',
      value: slot.lateMin > 0 ? `预计晚 ${slot.lateMin} 分钟` : '预计准点',
      detail: `${slot.pieces} 件 · 预计 ${span}（${due}）${slot.lateMin > 0 ? '，整盘要修边' : ''}。`,
    }
  })
  for (const item of invalid) {
    findings.push({ id: item.id + '-invalid', title: item.name, value: '参数待核对', detail: '件数、工时须为正，凝好与最晚收工须按 HH:MM 填写，核对前不参与排程。', tone: 'warn' })
  }
  for (const item of deferred) {
    findings.push({ id: item.id + '-deferred', title: item.name, value: '暂缓', detail: '本班暂不排，改为「本班接浇」后参与排程。', tone: 'neutral' })
  }

  return { headline, summary, metrics, findings, plot: gantt(slots, floor) }
}

export function handoffSummary(items: Item[], floor: Floor) {
  const { slots } = buildSchedule(items, floor)
  return {
    predicted: slots.filter(slot => slot.status !== 'done' && slot.lateMin > 0),
    doneLate: slots.filter(slot => slot.status === 'done' && slot.lateMin > 0),
    loggedPieces: slots.filter(slot => slot.status === 'done').reduce((sum, slot) => sum + slot.pieces, 0),
    onTimeCount: slots.filter(slot => slot.lateMin <= 0).length,
  }
}
