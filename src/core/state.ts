import { fields, seedRecords } from '../domain/records'
import { DEFAULT_SHIFT_MIN, clockLabel, evaluate, parseClock } from '../domain/plan'
import { readState, writeState } from './storage'
import { validateFields } from './validation'
import type { Floor, FloorTray, Item, Role, Snapshot, State } from './types'

export function initialFloor(): Floor {
  return { clockMin: DEFAULT_SHIFT_MIN, shiftMin: DEFAULT_SHIFT_MIN, trays: {} }
}

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', floor: initialFloor() }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  function snapshot(next: State, label: string) {
    const run: Snapshot = {
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      scenario: label,
      parameters: { 开班时刻: clockLabel(next.floor.shiftMin), 台位时钟: clockLabel(next.floor.clockMin) },
      inputs: next.items.filter(item => item.values.scope === '本班接浇').map(item => item.name + ' · ' + item.id),
      result: evaluate(next.items, next.floor),
    }
    return commit({ ...next, runs: [run, ...next.runs] })
  }

  function runningTray() {
    return current.items.find(item => {
      const tray: FloorTray | undefined = current.floor.trays[item.id]
      return tray && tray.startedMin !== undefined && tray.doneMin === undefined
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const trays = { ...current.floor.trays }
      delete trays[id]
      return commit({ ...current, items: current.items.filter(item => item.id !== id), floor: { ...current.floor, trays } })
    },
    clock(value: string) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const min = parseClock(value)
      if (min === undefined) return '台位时钟需按 HH:MM 填写，如 09:03。'
      return commit({ ...current, floor: { ...current.floor, clockMin: min } })
    },
    shift(value: string) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const min = parseClock(value)
      if (min === undefined) return '开班时刻需按 HH:MM 填写，如 09:00。'
      return commit({ ...current, floor: { ...current.floor, shiftMin: min } })
    },
    start(id: string) {
      if (current.role !== 'operator') return '请切换到录入员后开工。'
      const item = current.items.find(entry => entry.id === id)
      if (!item) return '这盘不在蜡盘清册里。'
      const tray: FloorTray | undefined = current.floor.trays[id]
      if (tray?.startedMin !== undefined) return '' // 断网恢复后沿用原开工时刻，不覆盖
      if (item.values.scope !== '本班接浇') return '这盘暂缓接浇，不能开工。'
      const busy = runningTray()
      if (busy) return `《${busy.name}》还在台上，一张台一次做一盘。`
      const readyMin = parseClock(String(item.values.ready ?? ''))
      if (readyMin !== undefined && current.floor.clockMin < readyMin) return `底蜡 ${clockLabel(readyMin)} 才凝好，还不能开工。`
      const floor: Floor = { ...current.floor, trays: { ...current.floor.trays, [id]: { startedMin: current.floor.clockMin } } }
      return snapshot({ ...current, floor }, '开工占台')
    },
    finish(id: string) {
      if (current.role !== 'operator') return '请切换到录入员后收工。'
      const tray: FloorTray | undefined = current.floor.trays[id]
      if (!tray || tray.startedMin === undefined) return '这盘还没开工。'
      if (tray.doneMin !== undefined) return '' // 收工重试不重复记件
      if (current.floor.clockMin < tray.startedMin) return '收工时刻不能早于开工时刻。'
      const floor: Floor = { ...current.floor, trays: { ...current.floor.trays, [id]: { ...tray, doneMin: current.floor.clockMin } } }
      return snapshot({ ...current, floor }, '收工重排')
    },
    replan() {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      return snapshot(current, '手动重排')
    },
    resetFloor() {
      if (current.role !== 'operator') return '请切换到录入员后重置。'
      return commit({ ...current, floor: initialFloor() })
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份排程快照已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份快照已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
  }
}

export const workspace = createWorkspace()
