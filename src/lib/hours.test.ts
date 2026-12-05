import { describe, expect, it } from 'vitest'
import { closedAllDay, reopeningNote, type Hours } from './hours'

const row = (overrides: Partial<Hours>): Hours => ({ hall_id: 51, date: '2026-12-23', meal: 'Breakfast', label: '', status: 'closed', opens: null, closes: null, ...overrides })
const closedDay = (hallId: number, date: string) => (['Breakfast', 'Lunch', 'Dinner'] as const).map(meal => row({ hall_id: hallId, date, meal }))

describe('closedAllDay', () => {
  it('is true when every row for the hall and date is Closed', () => {
    expect(closedAllDay(closedDay(51, '2026-12-23'), 51, '2026-12-23')).toBe(true)
  })
  it('is false when any row is open', () => {
    const rows = closedDay(51, '2026-12-23')
    rows[1] = row({ meal: 'Lunch', status: 'open', opens: '11:00:00', closes: '14:00:00' })
    expect(closedAllDay(rows, 51, '2026-12-23')).toBe(false)
  })
  it('is false when the hall has no rows that date', () => {
    expect(closedAllDay(closedDay(51, '2026-12-22'), 51, '2026-12-23')).toBe(false)
    expect(closedAllDay([], 51, '2026-12-23')).toBe(false)
  })
  it('ignores other halls', () => {
    const rows = [...closedDay(51, '2026-12-23'), row({ hall_id: 16, status: 'open', opens: '07:00:00', closes: '10:00:00' })]
    expect(closedAllDay(rows, 51, '2026-12-23')).toBe(true)
    expect(closedAllDay(rows, 16, '2026-12-23')).toBe(false)
  })
})

describe('reopeningNote', () => {
  it('says so when no reopening row exists', () => {
    expect(reopeningNote(undefined)).toBe('No reopening date has been posted yet.')
  })
  it('reports the last closed day when hours are TBD', () => {
    expect(reopeningNote(row({ date: '2027-01-23', status: 'tbd' }))).toBe("Closed through Fri, Jan 22. Hours from Sat, Jan 23 onward haven't been posted yet.")
  })
  it('reports the reopening meal and time when hours are posted', () => {
    expect(reopeningNote(row({ date: '2027-01-24', status: 'open', opens: '08:00:00', closes: '10:30:00' }))).toBe('Reopens Sun, Jan 24 at 8am for breakfast.')
  })
})
