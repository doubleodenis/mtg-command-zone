import { afterEach, describe, expect, it, vi } from 'vitest'
import { accountProvider, avatarCommander, commanderAvatar, resolveAvatarSrc } from '@/lib/avatar'

describe('avatars', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('resolves each kind of stored avatar', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co')
    expect(resolveAvatarSrc(null)).toBeNull()
    expect(resolveAvatarSrc('avatars/u1/f.jpg')).toBe(
      'https://project.supabase.co/storage/v1/object/public/avatars/u1/f.jpg'
    )
    expect(resolveAvatarSrc(commanderAvatar('Krenko, Mob Boss'))).toContain('exact=Krenko%2C%20Mob%20Boss')
    expect(avatarCommander(commanderAvatar('Krenko, Mob Boss'))).toBe('Krenko, Mob Boss')
  })

  it('offers only real Discord and Google photos', () => {
    const photo = (avatar_url: string) => accountProvider({ user_metadata: { avatar_url } })
    expect(photo('https://lh3.googleusercontent.com/a/abc=s96-c')?.name).toBe('Google')
    expect(photo('https://cdn.discordapp.com/avatars/1/a.png')?.name).toBe('Discord')
    expect(photo('https://cdn.discordapp.com/attachments/1/a.png')).toBeNull()
    expect(photo('https://evil.test/a.png')).toBeNull()
  })
})
