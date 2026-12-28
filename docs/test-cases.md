# CommandZone — Operation Test Cases

Test cases grouped by **operation**, because most operations in this app span
several tables plus a trigger and an RPC. Logging a match, for example, writes
`matches` and `match_participants`, fires notification triggers, applies
ratings through a `SECURITY DEFINER` function, and stamps confirmation state —
a case that only asserts "the match row exists" proves almost nothing.

Each operation lists the surface it touches so a reviewer can see what a case
is meant to cover.

**Status legend**
- `[verified]` — executed against a production dump restored into a scratch
  Supabase during the 2026-09-23 hardening pass; result recorded below.
  **This is not the same as verified in production** — migrations 027 and 028
  have not been applied to the live database yet.
- `[ ]` — specified, not yet executed.
- `[deferred]` — consciously not being done; the reason is recorded inline.
- `[removed]` — the code under test was removed (migration 034 dropped the
  global `ratings`/`rating_history` tables, their RPCs, dirty flags and the
  friendship auto-confirm). Kept so the IDs stay stable.

**Migration 034 (pod ratings).** Ratings live in `pod_ratings` per pod player,
format and pod, and are rebuilt by triggers that replay the whole pod whenever
its matches, seats or approvals change. Each seat keeps the bracket it was logged with (039). Confirmation is a pod
setting (`collections.require_confirmation`), off by default. Database checks
for 033, 034 and 042 live in `supabase/tests/*.check.sql`.

**Actors** — `anon` (logged out), `owner` (match creator / resource owner),
`participant` (in the match, not the creator), `stranger` (signed in,
unrelated), `service_role` (maintenance scripts, the nightly replay GitHub Action).

Companion spec: `docs/superpowers/specs/2026-09-23-playtest-hardening-design.md`.

---

## 1. Auth & profile creation

**Touches:** `auth.users`, `profiles`, trigger `handle_new_user`

| ID | Case | Expected |
|---|---|---|
| TC-AUTH-01 | `[ ]` Sign up with email | `auth.users` row created; `handle_new_user` creates matching `profiles` row |
| TC-AUTH-02 | `[ ]` Display name entered at signup | Persisted to `profiles.display_name` (regression: was dropped, see acceptance-criteria §1) |
| TC-AUTH-03 | `[ ]` Email containing `+` | `profiles.username` sanitized; `/player/[username]` resolves (regression: 404'd) |
| TC-AUTH-04 | `[ ]` Password shorter than the configured minimum, or missing a required character class | Rejected (free-plan password strength settings, P0-3) |
| TC-AUTH-04b | `[deferred]` Password on the HaveIBeenPwned list | **Not testable — Pro-plan feature, deferred 2026-09-24.** Accepted risk: breached passwords are not rejected |
| TC-AUTH-04c | `[ ]` Existing user whose password predates tightened rules | Can still sign in; receives `WeakPasswordError` explaining why |
| TC-AUTH-05 | `[ ]` Auth-required route while logged out | Redirect to `/login` preserving `?redirectTo=` |

---

## 2. Deck management

**Touches:** `decks`, `match_participants.deck_id`, trigger `trg_replay_decks_update`

| ID | Case | Expected |
|---|---|---|
| TC-DECK-01 | `[ ]` Owner creates/edits/deletes own deck | Succeeds; RLS `auth.uid() = owner_id` |
| TC-DECK-02 | `[ ]` `stranger` edits someone else's deck | Blocked by RLS, 0 rows |
| TC-DECK-03 | `[ ]` Change bracket on a deck used in a **rated** match | No past rating changes: seats keep the bracket they were logged with (039); future games use the new bracket |
| TC-DECK-04 | `[removed]` Change bracket on a deck in an **unrated** match | Dirty flags removed in 034 |
| TC-DECK-05 | `[removed]` `stranger` calls `mark_match_dirty` | Function dropped in 034 |

---

## 3. Logging a match

The widest operation in the app.

**Touches:** `matches`, `match_participants`, `notifications` (via triggers
`notify_match_participants`, `check_user_not_already_participant`,
`check_played_at_limit`, `trg_auto_confirm_participant`, the pod replay
triggers), `pod_ratings`, `pod_rating_history`, `collection_matches`

| ID | Case | Expected |
|---|---|---|
| TC-LOG-01 | `[ ]` Log a match in each active format (FFA, 1v1, Two-Headed Dragon, Pentagram) | `matches` + one `match_participants` row per seat |
| TC-LOG-02 | `[ ]` Submit with no winner | Rejected before write |
| TC-LOG-03 | `[ ]` Reporter's own slot | Auto-confirmed: `participant_status='confirmed'`, `confirmed_at` set |
| TC-LOG-04 | `[verified]` Registered player in a pod that doesn't ask for confirmation | Confirmed at once, rated, no notification (e2e `match-logging.spec.ts`) |
| TC-LOG-05 | `[verified]` Registered player in a pod that asks for confirmation | Stays `pending`, not rated, receives `match_pending_confirmation` (e2e `match-logging.spec.ts`) |
| TC-LOG-06 | `[ ]` Guest seat | `user_id IS NULL`, linked to a guest pod player, no notification, **rated** in the pod |
| TC-LOG-07 | `[ ]` Seat confirmed any way (self, or the pod turning confirmation off) | Its `match_pending_confirmation` notification is deleted by `trg_clear_confirmation_request` |
| TC-LOG-08 | `[ ]` Same user seated twice | Blocked by `check_user_not_already_participant` |
| TC-LOG-09 | `[ ]` `played_at` outside the allowed window | Blocked by `check_played_at_limit` |
| TC-LOG-10 | `[verified]` Rating written for each rated seat | One `pod_rating_history` row per rated seat with before, after, delta and K (`034_pod_ratings.check.sql`) |
| TC-LOG-15 | `[verified]` Two-Headed Dragon and shared Pentagram wins | Teams rated as one side; two Pentagram winners share the win (`042_two_headed_dragon.check.sql`) |
| TC-LOG-11 | `[removed]` Match belonging to N collections | Each match now belongs to one pod and is rated only there |
| TC-LOG-12 | `[verified]` Replaying a pod twice | Same result; `replay_all_pod_ratings` reports 0 changes on a healthy database |
| TC-LOG-13 | `[removed]` Reporter rates another participant | Nothing writes ratings at confirm time since 034 |
| TC-LOG-14 | `[ ]` `matches.created_by` forged to another user | Blocked by RLS `WITH CHECK (auth.uid() = created_by)` |

---

## 4. Match confirmation

**Touches:** `match_participants`, `pod_ratings`, `pod_rating_history`, the
pod replay triggers

| ID | Case | Expected |
|---|---|---|
| TC-CONF-01 | `[verified]` Participant confirms own slot | `participant_status='confirmed'`, `confirmed_at` set |
| TC-CONF-02 | `[verified]` Confirming a seat in a pod that asks for confirmation | The pod is replayed and the seat is rated (e2e `match-logging.spec.ts`) |
| TC-CONF-03 | `[ ]` Out-of-order confirmation (older match confirmed after newer) | The pod replays in `played_at` order, so the result is the same as if confirmed in order |
| TC-CONF-04 | `[ ]` Confirm twice | No change; still one `pod_rating_history` row for the seat |
| TC-CONF-05 | `[ ]` Partially confirmed match | Unconfirmed participants still show pending; their ratings unmoved |
| TC-CONF-06 | `[verified]` Participant backfills own `deck_id` | Allowed |
| TC-CONF-07 | `[verified]` Participant flips own `is_winner` | Raises `only the match creator can change the match result` |
| TC-CONF-08 | `[verified]` Match creator sets `is_winner` | Allowed |
| TC-CONF-09 | `[ ]` Creator flips `is_winner` after the match is rated | The pod is replayed; ratings match the new result (P1-2 closed by 034) |

---

## 5. Guest pod players and invite links

**Touches:** `pod_players`, `pod_player_invites`, `matches.pod_id`,
`match_participants` (`pod_player_id`, `user_id`), `collection_members`,
`decks`. The old claim requests (`claimed_by`, `claim_status`) were removed in
migration `033`. Checked by `supabase/tests/033_pod_players.check.sql` and
`e2e/pod-invite.spec.ts`.

| ID | Case | Expected |
|---|---|---|
| TC-CLAIM-01 | `[verified]` Log two matches in a pod with the same guest typed as "Jake" and " jake " | One guest pod player with both matches and the first commander as their usual one |
| TC-CLAIM-02 | `[verified]` A non-member logs a match into a pod | Raises `not authorized: you can only log matches in a pod you belong to` |
| TC-CLAIM-03 | `[verified]` A non-participant sets `user_id` on a guest slot directly | No change (RLS hides the row) |
| TC-CLAIM-04 | `[verified]` A non-member asks for a guest's invite link | Raises `pod player not found` |
| TC-CLAIM-05 | `[verified]` A member asks for the same guest's link twice | Same token both times |
| TC-CLAIM-06 | `[verified]` A new user opens the link and claims | Every slot moves to them and is confirmed, decks made from the guest's commanders, they join the pod, the guest and its link are gone |
| TC-CLAIM-07 | `[verified]` Open a used link | `This invite link is not valid any more.` |
| TC-CLAIM-08 | `[verified]` A pod member claims a guest they played alongside | Raises `You and <guest> both played in one of these matches, so they can't be merged.` |
| TC-CLAIM-09 | `[verified]` A pod member claims a guest they never played with | The guest is merged into their pod player |
| TC-CLAIM-10 | `[verified]` Logging opens on the pod of the user's last match and offers its guests with their commander | e2e `pod-invite.spec.ts` |

---

## 6. Friends

**Touches:** `friends`, `notifications` (`notify_friend_request`,
`notify_friend_accepted`)

| ID | Case | Expected |
|---|---|---|
| TC-FRIEND-01 | `[ ]` Send request | `friends` row, requester = `auth.uid()`; addressee notified |
| TC-FRIEND-02 | `[ ]` Forge `requester_id` | Blocked by RLS `WITH CHECK` |
| TC-FRIEND-03 | `[ ]` Addressee accepts | Status `accepted`; requester notified |
| TC-FRIEND-04 | `[ ]` Third party tries to accept | Blocked — only addressee may update |
| TC-FRIEND-05 | `[removed]` Accepting resolves the pending-match backlog | Friendship no longer affects confirmation (034) |
| TC-FRIEND-06 | `[ ]` Either party deletes the friendship | Allowed for requester or addressee only |

---

## 7. Collections

**Touches:** `collections`, `collection_members`, `collection_matches`,
`notifications` (`notify_collection_invite`, `notify_match_pending_approval`), `pod_ratings`;
RPCs `is_collection_member`, `is_collection_owner`, `is_collection_public`

| ID | Case | Expected |
|---|---|---|
| TC-COLL-01 | `[ ]` Create collection | `owner_id = auth.uid()` enforced |
| TC-COLL-02 | `[ ]` Owner invites / removes members | Allowed; non-owner blocked |
| TC-COLL-03 | `[ ]` Member leaves | Allowed for self; owner may remove others |
| TC-COLL-04 | `[ ]` Add match under `owner_only` | Only owner succeeds |
| TC-COLL-05 | `[ ]` Add match under `any_member` | Any member succeeds; non-member blocked |
| TC-COLL-06 | `[ ]` Add match under `any_member_approval_required` | Enters pending; owner approves |
| TC-COLL-07 | `[ ]` Add a match you did not participate in | Blocked — INSERT policy requires an owning `match_participants` row |
| TC-COLL-08 | `[verified]` `anon` reads a **private** collection | 0 rows; `is_collection_public` returns false |
| TC-COLL-09 | `[ ]` `anon` reads a **public** collection | Visible via `is_collection_public` in the RLS policy |
| TC-COLL-10 | `[verified]` Pod leaderboard | Combined rating first, a tab per format, guests ranked (e2e `match-logging.spec.ts`) |
| TC-COLL-11 | `[ ]` Turn confirmation off in a pod with waiting seats | Waiting seats are confirmed, their requests deleted, the pod replayed |
| TC-COLL-12 | `[ ]` Match added under `any_member_approval_required` | Owner gets `match_pending_approval`; it is removed once approved or rejected; only approved matches are rated |

---

## 8. Notifications

**Touches:** `notifications`; RPCs `mark_notifications_read`,
`mark_notifications_seen`, `dismiss_notifications`,
`get_unread_notification_count`, `get_unseen_notification_count`,
`create_notification`, `cleanup_expired_notifications`

| ID | Case | Expected |
|---|---|---|
| TC-NOTIF-01 | `[verified]` Own unread/unseen counts | Returns own counts |
| TC-NOTIF-02 | `[verified]` Own mark-read / mark-seen / dismiss | Succeeds |
| TC-NOTIF-03 | `[ ]` Mark-read with explicit id list vs omitted arg | Omitted means "all" — the `DEFAULT NULL` parameter must survive any function rewrite |
| TC-NOTIF-04 | `[ ]` Realtime subscription delivers new notification | Appears without refresh |
| TC-NOTIF-05 | `[ ]` `cleanup_expired_notifications` past TTL | Expired rows removed; service_role only |

---

## 9. Rating replay

**Touches:** `pod_ratings`, `pod_rating_history`, `recalculation_log`;
`_replay_pod_ratings`, `replay_all_pod_ratings` (migration 034, called by
`scripts/recalculate-ratings.ts`).

| ID | Case | Expected |
|---|---|---|
| TC-RECALC-01 | `[verified]` `replay_all_pod_ratings` dry run | Reports what would change and writes nothing (`034_pod_ratings.check.sql`) |
| TC-RECALC-02 | `[verified]` Hand-edited rating, then a real replay | The edit is fixed, a second replay reports 0 changes |
| TC-RECALC-03 | `[removed]` Every written row stamped `algorithm_version` | Global tables dropped in 034 |
| TC-RECALC-04 | `[ ]` Nightly Rating Recalc GitHub Action at 04:00 UTC | Full replay with `SUPABASE_SECRET_KEY`; writes only when `RATING_REPLAY_WRITE_ENABLED` is `true`, otherwise dry run |
| TC-RECALC-05 | `[verified]` Only service_role can run the full replay | `authenticated` and `anon` have no execute right |
| TC-RECALC-06 | `[ ]` Scripts refuse to run without `SUPABASE_SECRET_KEY` | Hard failure, no partial writes |
| TC-RECALC-07 | `[verified]` Local non-dry run against a non-local host | Prints the target host, then refuses (exit 1) unless `--confirm-host=<exact host>` matches; dry runs, `127.0.0.1`/`localhost` and GitHub Actions are allowed (`checkWriteTarget` unit tests) |

---

## 10. Public (logged-out) surface

**Touches:** `profiles`, `matches`, `match_participants`, `pod_ratings`,
`formats`; RPCs `get_user_stats`, `get_deck_stats`

| ID | Case | Expected |
|---|---|---|
| TC-PUB-01 | `[verified]` `anon` reads `formats`, `profiles`, `matches` | Readable |
| TC-PUB-02 | `[removed]` `anon` calls `get_leaderboard` | Function dropped in 034 |
| TC-PUB-03 | `[verified]` `anon` calls `get_user_stats` | Executes and returns a row |
| TC-PUB-04 | `[ ]` `/player/[username]` logged out | Renders raw stats; shows pod ratings only for public pods |
| TC-PUB-05 | `[ ]` `/match/[id]`, `/collections/[id]` logged out | Render without error (`/leaderboards` was removed in 034) |

---

## 11. Permissions & security

Cases that guard P0-1 and P0-2. All `[verified]` results below were produced
against a restored production dump with a simulated JWT
(`set role authenticated; set_config('request.jwt.claims', ...)`).

### Grant surface

| ID | Case | Expected |
|---|---|---|
| TC-SEC-01 | `[verified]` Count routines executable by each role | `anon=6`, `authenticated=16`, `PUBLIC=0`, total 48 |
| TC-SEC-02 | `[verified]` `anon`-executable allowlist (before 034, which dropped `get_leaderboard`) | Exactly `get_leaderboard`, `get_user_stats`, `get_deck_stats`, `is_collection_member`, `is_collection_owner`, `is_collection_public` |
| TC-SEC-03 | `[verified]` Migration 027's own verification block | Raises if anything outside the allowlist is `anon`-executable (this caught `recalculate_dirty_matches`, a PROCEDURE) |
| TC-SEC-04 | `[verified]` 027 and 028 re-applied twice | Idempotent |
| TC-SEC-05 | `[ ]` Newly added function gets no grant by default | Locked until explicitly allowlisted |

### Attack cases — all must raise or affect 0 rows

| ID | Actor | Case | Expected | Result |
|---|---|---|---|---|
| TC-SEC-10 | stranger | `apply_rating_change` to rewrite a victim's rating | raise | `[removed]` function dropped in 034 |
| TC-SEC-11 | stranger | `get_unread_notification_count(victim)` | raise | `[verified]` `not authorized to read another user's notifications` |
| TC-SEC-12 | stranger | `mark_notifications_read(victim)` | raise | `[verified]` blocked |
| TC-SEC-13 | stranger | `dismiss_notifications(victim)` | raise | `[verified]` blocked |
| TC-SEC-14 | stranger | `mark_ratings_applied` on an unrelated match | raise | `[removed]` function dropped in 034 |
| TC-SEC-15 | stranger | `mark_match_dirty` on an unrelated match | raise | `[removed]` function dropped in 034 |
| TC-SEC-16 | participant | flip own `is_winner` | raise | `[verified]` blocked |
| TC-SEC-17 | participant | reassign an occupied slot to a third party | raise | `[verified]` blocked |
| TC-SEC-18 | participant | steal an occupied slot | 0 rows | `[verified]` row unchanged |
| TC-SEC-19 | anon | any locked RPC over `/rest/v1/rpc/` | permission denied | `[verified]` on `mark_notifications_seen` |
| TC-SEC-20 | participant | write `pod_ratings` directly | permission denied | `[verified]` P1-1 closed: no client can write ratings (034) |

### Regression guards for legitimate flows

| ID | Case | Result |
|---|---|---|
| TC-SEC-30 | `[removed]` Friend auto-confirm | Removed in 034 |
| TC-SEC-31 | `[verified]` Self-confirm own slot | Allowed |
| TC-SEC-32 | `[verified]` Backfill own `deck_id` | Allowed |
| TC-SEC-33 | `[verified]` Creator sets the result | Allowed |
| TC-SEC-34 | `[verified]` Claimer takes an empty placeholder slot | Allowed |
| TC-SEC-35 | `[verified]` service_role full bypass | Allowed |
| TC-SEC-36 | `[ ]` `anon` reads a public collection through the RLS helper functions | Must still work — revoking `is_collection_*` from `anon` breaks public collection reads |

---

## 12. Backup & restore

**Touches:** whole database; `.github/workflows/backup.yml`, S3 bucket
`command-zone-db-dumps-usw2`

| ID | Case | Expected |
|---|---|---|
| TC-BAK-01 | `[verified]` Nightly workflow run | `.tar.gz` lands under `s3://command-zone-db-dumps-usw2/command-zone/` |
| TC-BAK-02 | `[verified]` Archive contents | `roles.sql`, `schema.sql`, `data.sql`; 15 tables, 46 functions, 48 `COPY` blocks |
| TC-BAK-03 | `[verified]` Restore into a scratch Supabase | `schema.sql` applies with zero errors |
| TC-BAK-04 | `[verified]` Row counts vs production | Identical across all 15 `public` tables plus `auth.users` |
| TC-BAK-05 | `[verified]` Schema objects vs production | 47 functions / 46 policies / 30 FKs / 9 triggers / 72 indexes / 15 RLS-enabled — identical |
| TC-BAK-06 | `[verified]` Grants after restore **without** re-applying 027/028 | **Re-opens `anon` access** — restore is not complete until both are re-applied (P0-4) |
| TC-BAK-07 | `[ ]` Restore into bare (non-Supabase) Postgres | Expected to fail — `data.sql` targets `auth.*`/`storage.*` schemas the dump excludes; document, do not "fix" |
| TC-BAK-08 | `[ ]` S3 lifecycle rule | Objects older than 14 days expire |
| TC-BAK-09 | `[verified]` Unattended nightly run | Fired on `schedule` 2026-09-24 and succeeded — but started 13:01 UTC against an 08:00 cron (~5h GitHub queue delay). Real RPO is >24h, and a run can be skipped entirely |
| TC-BAK-10 | `[ ]` Restore drill follows `docs/runbooks/database-restore.md` end to end | Steps 1–6 pass, including `public=0` grants after Step 5 |

---

## Coverage gaps worth naming

- **No E2E harness yet.** Sections 3–7 are written as integration cases; today
  they are manual. Playwright is on the roadmap and not started.
- **Section 11 has no automated runner.** The verified results came from ad-hoc
  SQL against a scratch stack. The highest-value next step is turning
  TC-SEC-10..20 into a checked-in SQL fixture so a restore or a new migration
  re-proves them, rather than relying on this document.
- **Vitest today covers pure logic only** (`rating`, `confirmation`,
  `match-participants`, `dirty-match-recalc`, `head-to-head-meetings`) — 81
  tests, no database.
