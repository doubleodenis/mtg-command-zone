# MTG Commander Tracker — Project Roadmap

> **Source of truth:** the [CommandZone PRD](https://app.notion.com/p/438976710cd68143a5b1f80cfe874996) holds the current product decisions (December 2026). This file describes the app as built and may lag behind it; where they disagree, the PRD wins. Groups and sub-pods are not planned, and Two-Headed Giant is parked.

> Build order following a UI-first approach. Each phase builds on what's already stable before moving to the next layer. **Complete Phase 3 before touching Supabase** — the mock phase is where the schema gets battle-tested before it costs you a migration.

---

## Phase 1 — Foundation
> Complete!

- [x] TypeScript types for all data models (`/types`)
- [x] `RATING_CONFIG` constant and rating algorithm as pure functions (`/lib/rating`)
- [x] Mock data factories for every major type (`/lib/mock`)

---

## Phase 2 — UI Shell
> Complete!

- [x] Global layout (nav, sidebar, auth-aware shell)
- [x] Design tokens and Tailwind theme setup (colors, typography, spacing scale)
- [x] Primitive UI components
  - [x] `Button`, `Input`, `Card`, `Badge`, `Avatar`
  - [x] Format indicator (FFA, Pentagram, 1v1, etc.)
  - [x] Bracket indicator (1–4)
  - [x] Rating delta display (`+12`, `−8`)
  - [x] Confirmation status indicator
- [x] Empty states for every data-dependent view
- [x] Loading skeletons for every data-dependent view
- [x] Error boundaries for graceful error handling

---

## Phase 3 — Core Pages Against Mock Data
> Complete (except match detail)!

- [x] Dashboard (dual-purpose — public when logged out, personal when logged in)
  - [x] **Logged Out — Global Dashboard**
    - [x] Global leaderboards (top rated players per format)
    - [x] Recent matches across the platform
    - [x] Most played commanders/decks
    - [x] Platform stats (total matches, active players)
    - [x] Sign up call to action
  - [x] **Logged In — Personal Dashboard**
    - [x] Stats visualization (rating, win rate, matches, streak)
    - [x] Rating history chart
    - [x] Pending confirmation prompts
    - [x] Recent matches with rating deltas
    - [x] Pods/collections activity
  - [x] **Match Preview Card** (format-aware display)
    - [x] Team formats with VS divider (1v1, 2v2, 3v3)
    - [x] FFA format (all participants in row)
    - [x] Pentagram format with ally/enemy indicators
- [ ] Match Log
  - [x] Full history list with date grouping
  - [x] Filters (format, result)
  - [ ] Match detail view (participants, decks, rating deltas)
- [x] Profile Page
  - [x] Public stats (rating by format, win rates, deck breakdown)
  - [x] Match history with filters
  - [x] Head-to-head comparison (when viewing another player's profile)
    - [x] Win rate as enemies  
    - [x] Win rate as teammates
    - [x] Per-format record against them
    - [x] Best commander vs their decks
- [x] Deck Manager
  - [x] Deck list view (active/retired sections with card grid)
  - [x] Add / edit / retire deck form (commander picker, bracket selector, locked when used in matches)
  - [x] Per-deck stats (win rate, games played, W/L record)
- [x] Collection Dashboard
  - [x] Collection-scoped rating leaderboard
  - [x] Activity feed and match history
  - [x] Per-member win rates

---

## Phase 4 — Supabase Setup
> Complete!

- [x] Supabase project creation and Auth configuration
- [x] Write migrations from finalized TypeScript types
  - [x] `001_initial_schema.sql` — Core tables (profiles, friends, decks, formats, matches, match_participants, collections, collection_members, collection_matches, ratings, rating_history)
  - [x] `002_schema_additions.sql` — Notifications system with fan-out on write, TTL cleanup, Realtime subscription
- [x] Row Level Security policies for every table
- [x] Database functions (get_or_create_rating, get_user_stats, get_leaderboard, get_deck_stats)
- [x] Notification triggers (match confirmation, friend request, claim request, collection invite)
- [x] Run migrations against hosted Supabase (paste in SQL Editor or use CLI)
- [x] Generate types with Supabase CLI → `types/database.types.ts`
- [x] Wire generated types to application types
  - [x] `types/database-mappers.ts` — snake_case → camelCase conversion
  - [x] `types/notification.ts` — Notification type definitions
  - [x] Updated `types/index.ts` exports
- [x] Seed script using mock factories → `scripts/seed.ts`

---

## Phase 5 — Data Layer
> Complete!

- [x] Supabase query helpers in `/lib/supabase` for every domain
  - [x] Profiles / friends
  - [x] Decks
  - [x] Collections
  - [x] Matches
  - [x] Ratings
  - [x] Formats
  - [x] Dashboard (combined queries for platform stats, match cards, etc.)
- [x] Validate and cast `jsonb` fields (`match_data`, `participant_data`) at the data access boundary — components should never receive untyped json
- [x] Replace mock data in pages with real server-side queries, one page at a time
  - [x] Dashboard (global + personal)
  - [x] Decks page
  - [x] Collections page
  - [x] Player profile page
  - [x] Match detail page

---

## Phase 6 — Core Features
> Complete!

- [x] Auth flow (sign up, login, session handling, protected routes)
  - [x] OAuth login (Google, Discord)
  - [x] Auth callback with automatic profile creation
  - [x] Session handling via middleware
  - [x] Protected route redirects
  - [x] Sign out
  - [x] User settings pages (`/settings`, `/settings/profile`, `/settings/account`)
- [x] Match creation flow
  - [x] Format selection
  - [x] Participant selection (friends, placeholders)
  - [x] Deck assignment per participant (including placeholder deck fallback)
  - [x] Winner / winning team recording
- [x] Match confirmation (notification → confirm action → rating trigger)
- [x] Deck manager CRUD (create, edit, retire)

---

## Phase 7 — Social & Collections
> Complete!

- [x] Friend system (send request, accept, block, cancel, remove)
- [x] Quick-add friends when logging a match
- [x] Collection creation and settings
  - [x] Name, description, visibility toggle
  - [x] Match add permission (`owner_only`, `any_member`, `any_member_approval_required`)
- [x] Add match to collection flow
- [x] Collection match approval flow (for `any_member_approval_required`)
- [x] Collection member management (invite, remove)
- [x] Collection-scoped rating and leaderboard

---

## Phase 8 — Rating System
> Complete (except full admin recalculation)!

- [x] Wire rating calculation to match confirmation event
- [x] Global rating update on confirmation
- [x] Collection-scoped rating update on confirmation (all collections the match belongs to)
- [x] Rating history logging with all snapshot fields (`player_bracket`, `opponent_avg_rating`, `opponent_avg_bracket`, `k_factor`, `algorithm_version`)
- [x] Dirty match tracking (`is_dirty` flag set when deck updated post-confirmation)
- [x] Nightly rating recalculation job
  - [x] UI indicator on match detail when pending recalculation ("Pending Recalc" badge)
  - [x] Warning in update-deck modal for confirmed matches ("will trigger overnight recalculation")
  - [x] SQL helper functions (`get_rating_before_match`, `get_dirty_matches_batch`, etc.)
  - [x] Recalculation logging table for monitoring
  - [x] Nightly replay: **Nightly Rating Recalc** GitHub Action (04:00 UTC) runs `npm run ratings:recalculate-if-dirty`, which replays every confirmed match and swaps ratings in atomically (`apply_rating_replay`, migration 030). Replaced the earlier PL/pgSQL procedure + pg_cron job, which never succeeded in production (retired in 030). Runbook: `docs/runbooks/rating-recalc.md`
- [x] Rating recalculation debugging tools
  - [x] Enhanced logging in `updateMatchParticipantDeck()` with bracket change tracking
  - [x] Verbose logging in recalc script (bracket values, delta comparisons, upsert results)
  - [x] Debug API endpoint `/api/debug/recalculate` (dev-only)
  - [x] Match debug panel component showing `is_dirty`, bracket mismatches, manual recalc trigger
- [ ] Full rating recalculation (admin tool)
  - [x] Reset all ratings to default
  - [x] Replay confirmed matches in chronological order
  - [x] Stamp new `algorithm_version` on rewritten history rows (the replay stamps `ALGORITHM_VERSION`)

---

## Phase 9 — Placeholder & Claim Systems
> Complete!

- [x] Placeholder participant creation in match flow
- [x] Placeholder deck assignment and fallback (bracket defaults to 2)
- [x] Claim request submission (search for matches by placeholder name)
- [x] Owner notification and approve / reject flow
- [x] Rating trigger on claim approval + confirmation
- [x] Placeholder deck retroactive update flow (any linked participant can update their slot)

---

## Phase 10 — Polish & Edge Cases

- [x] Notifications UI
  - [x] Schema designed with fan-out on write, TTL cleanup, seen/read/dismissed states
  - [x] Notification types defined (match_pending_confirmation, match_confirmed, elo_milestone, friend_request, claim_available, collection_invite, etc.)
  - [x] Database triggers for auto-creating notifications
  - [x] Realtime subscription enabled
  - [x] Notification dropdown component
  - [x] Notification center page
  - [x] Toast notifications for real-time updates
- [ ] Supabase Realtime for notification count and match confirmation status
- [ ] Optimistic updates for key actions (match confirm, add to collection)
- [x] Error boundaries and user-friendly error messages throughout
- [x] Full empty state and loading state audit
- [x] Mobile layout pass — verify every view on small screens

---

## Phase 11 — Testing
> You are here.

- [x] Vitest setup and configuration
- [x] Rating system unit tests (50 tests)
  - [x] K factor calculation tests
  - [x] Expected score calculation tests
  - [x] Bracket modifier tests
  - [x] Opponent average calculations
  - [x] Full rating calculation tests
  - [x] Batch match rating tests
  - [x] Utility function tests
  - [x] Dirty match recalculation tests (bracket change scenarios, delta differences)
- [ ] Supabase query helpers tests
- [ ] Database mappers tests
- [ ] Integration tests for critical paths
  - [x] Match flow (create → confirm), covered end to end in `e2e/match-logging.spec.ts`
  - [x] Friend request flow, covered end to end in `e2e/friends.spec.ts`
  - [ ] Collection membership flow
- [x] E2E testing setup (Playwright): `e2e/`, runs in CI against a local Supabase with seeded users (see `e2e/README.md`)

---

## Phase 12 — Future Considerations

- [ ] **2-Headed Giant format** — 4 players, 2 teams of 2, parked (not planned for now, per the PRD). Currently active/supported formats are 1v1, FFA, and Pentagram; `2v2` and `3v3` are sidelined (`is_active = false` in the `formats` table, kept for a possible future return) rather than removed. 2-Headed Giant will be a new, distinct format row, not a rename of the sidelined `2v2`.
- [ ] Scryfall API integration for commander autocomplete and color identity
- [ ] Global leaderboards (per format, public and friends-only)
- [ ] Match disputes (flag incorrect results) -- `disputeMatchParticipation()` in
      `src/lib/supabase/matches.ts` is an existing unused stub (only clears
      `confirmed_at`, doesn't notify anyone or touch an already-applied rating).
      Needed as the safety net for friendship-gated auto-confirm now that most
      matches apply instantly with no confirmation window.
- [ ] Deck archetypes and power level tags (e.g. CEDH, Casual, 1–10 scale)
- [ ] Tournaments (bracket or round-robin events within a collection)
- [ ] Mobile app (React Native or PWA)

---

## Known Issues

- [x] Match confirmation model was reverted from friendship-gated per-participant
      confirmation back to auto-confirm-everyone-at-creation at some point without
      updating docs -- fixed 2026-09-15, see
      `docs/superpowers/specs/2026-09-15-match-confirmation-redesign-design.md`
- [ ] Match details page missing bracket level visual for individual participant decks
- [ ] Updating deck with different bracket isn't recalculating ratings correctly
      (re-verify against the `mark_match_dirty` guard fix from the same date)