'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { X, Search, Link2, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { inviteCollectionMember } from '@/app/actions/collection'
import { getPodInviteLink } from '@/app/actions/pod-player'
import { createClient } from '@/lib/supabase/client'

type FriendResult = {
  id: string
  username: string
  displayName: string | null
  avatarUrl: string | null
}

interface InviteMemberModalProps {
  collectionId: string
  currentMemberIds: string[]
  isOpen: boolean
  onClose: () => void
}

export function InviteMemberModal({
  collectionId,
  currentMemberIds,
  isOpen,
  onClose,
}: InviteMemberModalProps) {
  const [query, setQuery] = React.useState('')
  const [results, setResults] = React.useState<FriendResult[]>([])
  const [isSearching, setIsSearching] = React.useState(false)
  const [isInviting, setIsInviting] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const router = useRouter()

  // The pod's invite link, made the first time the modal opens
  const [inviteLink, setInviteLink] = React.useState<string | null>(null)
  const [linkError, setLinkError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!isOpen || inviteLink) return
    let cancelled = false
    getPodInviteLink(collectionId).then((result) => {
      if (cancelled) return
      if (result.success) setInviteLink(`${window.location.origin}${result.data}`)
      else setLinkError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [isOpen, inviteLink, collectionId])

  const copyLink = async () => {
    if (!inviteLink) return
    await navigator.clipboard.writeText(inviteLink)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  // Search for friends to invite
  React.useEffect(() => {
    if (query.length < 2) {
      setResults([])
      return
    }

    const searchFriends = async () => {
      setIsSearching(true)
      const supabase = createClient()
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setIsSearching(false)
        return
      }

      // Search profiles matching query
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .or(`display_name.ilike.%${query}%,username.ilike.%${query}%`)
        .not('id', 'in', `(${currentMemberIds.join(',')})`)
        .limit(10)

      setResults(
        (profiles ?? []).map(p => ({
          id: p.id,
          username: p.username,
          displayName: p.display_name,
          avatarUrl: p.avatar_url,
        }))
      )
      setIsSearching(false)
    }

    const timeoutId = setTimeout(searchFriends, 300)
    return () => clearTimeout(timeoutId)
  }, [query, currentMemberIds])

  const handleInvite = async (userId: string) => {
    setIsInviting(userId)
    setError(null)

    const result = await inviteCollectionMember(collectionId, userId)

    if (result.success) {
      // Remove from results
      setResults(prev => prev.filter(r => r.id !== userId))
      router.refresh()
    } else {
      setError(result.error)
    }

    setIsInviting(null)
  }

  // Don't render on server or when closed
  if (!isOpen || typeof document === 'undefined') return null

  // Use portal to render at document.body level for proper viewport centering
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/60 backdrop-blur-sm" 
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md mx-4 bg-card border border-card-border rounded-xl shadow-lg overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-card-border">
          <h2 className="text-lg font-semibold text-text-1">Invite member</h2>
          <button
            onClick={onClose}
            className="p-1.5 text-text-3 hover:text-text-1 hover:bg-surface rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-loss/10 border border-loss/30 text-loss text-sm">
              {error}
            </div>
          )}

          {/* The pod's invite link: anyone who opens it can join, or ask to be one of the pod's guests */}
          <div className="space-y-2">
            <p className="text-sm font-semibold text-text-1">Invite link</p>
            <div className="flex items-center gap-2">
              <div className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-card-border bg-surface px-3">
                <Link2 className="h-4 w-4 shrink-0 text-text-3" />
                <span className="truncate text-sm text-text-2" data-testid="pod-invite-link">
                  {inviteLink ?? linkError ?? 'Making the link...'}
                </span>
              </div>
              <Button
                onClick={copyLink}
                disabled={!inviteLink}
                aria-label={copied ? 'Invite link copied' : 'Copy invite link'}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied
                  </>
                ) : (
                  'Copy'
                )}
              </Button>
            </div>
            <p className="text-xs text-text-3">
              Anyone with the link can join. Guests can ask to claim their games; you approve each one.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs text-text-3">
            <span className="h-px flex-1 bg-card-border" />
            or invite a player
            <span className="h-px flex-1 bg-card-border" />
          </div>

          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-3" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search for players..."
              className="w-full h-10 pl-10 pr-4 rounded-lg bg-surface border border-card-border text-text-1 placeholder:text-text-3 focus:outline-none focus:ring-2 focus:ring-accent/50"
            />
          </div>

          {/* Results */}
          <div className="max-h-64 overflow-y-auto space-y-1">
            {isSearching ? (
              <div className="py-8 text-center text-text-3">
                Searching...
              </div>
            ) : results.length === 0 ? (
              <div className="py-8 text-center text-text-3">
                {query.length < 2
                  ? 'Type at least 2 characters to search'
                  : 'No players found'}
              </div>
            ) : (
              results.map((result) => (
                <div
                  key={result.id}
                  className="flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-surface transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={result.avatarUrl}
                      fallback={result.displayName || result.username}
                      size="sm"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm text-text-1 truncate">
                        {result.displayName || result.username}
                      </span>
                      <span className="text-xs text-text-3 truncate">
                        @{result.username}
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleInvite(result.id)}
                    disabled={isInviting !== null}
                  >
                    {isInviting === result.id ? '...' : 'Invite'}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 p-4 border-t border-card-border bg-surface/50">
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
