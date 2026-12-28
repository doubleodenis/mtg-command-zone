import { describe, expect, it } from 'vitest'
import { getResultError, getSeatRelationship, getTeamId } from '@/types/format'

const seat = (seatPosition: number) => ({ team: null, seatPosition })
const onTeam = (team: string | null) => ({ team })

describe('getTeamId', () => {
  it('fills Two-Headed Dragon teams two seats at a time, up to four teams', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((i) => getTeamId('2hd', i))).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'])
  })

  it('gives no team in formats without teams', () => {
    expect(getTeamId('ffa', 0)).toBeNull()
    expect(getTeamId('pentagram', 0)).toBeNull()
  })
})

describe('getSeatRelationship', () => {
  it('counts Pentagram neighbours as teammates and the two seats across as enemies', () => {
    const relations = [1, 2, 3, 4].map((other) => getSeatRelationship('pentagram', seat(0), seat(other)))
    expect(relations).toEqual(['teammate', 'enemy', 'enemy', 'teammate'])
  })

  it('counts only your own team as teammates in Two-Headed Dragon', () => {
    expect(getSeatRelationship('2hd', onTeam('A'), onTeam('A'))).toBe('teammate')
    expect(getSeatRelationship('2hd', onTeam('A'), onTeam('C'))).toBe('enemy')
  })

  it('counts everyone as an enemy without teams', () => {
    expect(getSeatRelationship('ffa', onTeam(null), onTeam(null))).toBe('enemy')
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
