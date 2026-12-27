import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from '@/lib/safe-redirect'

describe('safeRedirectPath', () => {
  it.each(['/', '/invite/abc', '/matches/new?pod=1&x=2#top'])('keeps %s', (path) => {
    expect(safeRedirectPath(path)).toBe(path)
  })

  it.each([
    null,
    '',
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/\t/evil.test',
    '/.//evil.test',
    '@evil.test',
    '.evil.test',
    'javascript:alert(1)',
  ])('sends %j home', (path) => {
    expect(safeRedirectPath(path)).toBe('/')
  })
})
