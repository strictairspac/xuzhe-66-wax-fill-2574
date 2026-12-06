import type { Field, Item } from '../core/types'

export const CLOCK_PATTERN = '^([01]\\d|2[0-3]):[0-5]\\d$'
const CLOCK_HINT = '需按 HH:MM 填写，如 09:04。'

export const fields: Field[] = [
  { key: 'pieces', label: '本盘件数', type: 'number', unit: '件', min: 1, max: 100, step: 1 },
  { key: 'minutes', label: '单盘工时', type: 'number', unit: '分钟', min: 1, max: 60, step: 1 },
  { key: 'ready', label: '底蜡凝好', type: 'text', unit: 'HH:MM', pattern: CLOCK_PATTERN, patternHint: CLOCK_HINT },
  { key: 'due', label: '最晚收工', type: 'text', unit: 'HH:MM', pattern: CLOCK_PATTERN, patternHint: CLOCK_HINT },
  { key: 'scope', label: '排程范围', type: 'select', options: ['本班接浇', '暂缓'] },
]

export const seedRecords: Item[] = [
  { id: 'CP01', name: '云纹长牌', group: '长牌', values: { pieces: 6, minutes: 3, ready: '09:00', due: '09:04', scope: '本班接浇' }, note: '9 点底蜡凝好，接浇 3 分钟，晚于 09:04 收工整盘修边。' },
  { id: 'CP02', name: '冬青方牌', group: '方牌', values: { pieces: 1, minutes: 2, ready: '09:00', due: '09:02', scope: '本班接浇' }, note: '单件小盘，最晚 09:02 收工。' },
  { id: 'CP03', name: '桂花圆牌', group: '圆牌', values: { pieces: 4, minutes: 2, ready: '09:20', due: '09:30', scope: '暂缓' }, note: '底蜡未凝，本班暂不排。' },
]
