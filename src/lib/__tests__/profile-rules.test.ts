import { describe, expect, it } from 'vitest'
import {
  cleanDisplayName,
  displayNameProblem,
  formatUsernameInput,
  nextUsernameChange,
  profileErrorMessage,
  suggestUsername,
  usernameProblem,
} from '@/lib/profile-rules'

describe('display names', () => {
  it('tidies spaces and line breaks', () => {
    expect(cleanDisplayName('  Big \n  Mike ')).toBe('Big Mike')
  })
  it('needs something visible, up to 30 characters', () => {
    expect(displayNameProblem('   ')).not.toBeNull()
    expect(displayNameProblem('\u200b')).not.toBeNull()
    expect(displayNameProblem('a'.repeat(31))).not.toBeNull()
    expect(displayNameProblem('José 🔥')).toBeNull()
  })
})

describe('usernames', () => {
  it('formats what is typed', () => {
    expect(formatUsernameInput('Big Mike.99!')).toBe('big_mike_99')
  })
  it('checks length and characters', () => {
    expect(usernameProblem('ab')).not.toBeNull()
    expect(usernameProblem('Has Caps')).not.toBeNull()
    expect(usernameProblem('big_mike')).toBeNull()
  })
  it('suggests one from a display name', () => {
    expect(suggestUsername('José  Núñez!')).toBe('jose_nunez')
    expect(suggestUsername('🔥')).toBe('')
    expect(suggestUsername('李雷')).toBe('')
  })
  it('waits 30 days between changes', () => {
    const now = new Date('2026-12-27T00:00:00Z')
    expect(nextUsernameChange(null, now)).toBeNull()
    expect(nextUsernameChange('2026-11-20T00:00:00Z', now)).toBeNull()
    expect(nextUsernameChange('2026-12-20T00:00:00Z', now)?.toISOString()).toBe('2027-01-19T00:00:00.000Z')
  })
  it('explains refused saves', () => {
    expect(profileErrorMessage({ code: '23505', message: 'duplicate key' })).toMatch(/taken/)
    expect(profileErrorMessage({ code: '23514', message: 'username_cooldown' })).toMatch(/30 days/)
  })
})
