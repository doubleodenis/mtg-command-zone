import { describe, expect, it } from 'vitest'
import { areTeammates, getResultError, getTeamId } from '@/types/format'

describe('getTeamId', () => {
  it('fills Two-Headed Dragon teams two seats at a time, up to four teams', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => getTeamId('2hd', i))).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'])
  })

  it('gives no team in formats without teams', () => {
    expect(getTeamId('ffa', 0)).toBeNull()
    expect(getTeamId('pentagram', 0)).toBeNull()
  })
})

describe('areTeammates', () => {
  it('needs both seats on the same team, so Pentagram and FFA have none', () => {
    expect(areTeammates('A', 'A')).toBe(true)
    expect(areTeammates('A', 'C')).toBe(false)
    expect(areTeammates(null, null)).toBe(false)
  })
})

describe('getResultError', () => {
  it('takes a whole Two-Headed Dragon team as the winner', () => {
    expect(getResultError('2hd', 8, [4, 5])).toBeNull()
    expect(getResultError('2hd', 8, [4])).not.toBeNull()
    expect(getResultError('2hd', 8, [3, 4])).not.toBeNull()
    expect(getResultError('2hd', 5, [0, 1])).not.toBeNull()
  })

  it('lets two Pentagram neighbours win, never two enemies', () => {
    expect(getResultError('pentagram', 5, [0])).toBeNull()
    expect(getResultError('pentagram', 5, [4, 0])).toBeNull()
    expect(getResultError('pentagram', 5, [0, 2])).not.toBeNull()
  })
})
