# MTG Commander Tracker — Project Requirements

> A competitive stat-tracking and Rating system for Magic: The Gathering's Commander format and its variants. Inspired by platforms like Leetify and Statlocker.

> **Source of truth:** the [CommandZone PRD](https://app.notion.com/p/438976710cd68143a5b1f80cfe874996) holds the current product decisions (December 2026). This file describes the app as built and may lag behind it; where they disagree, the PRD wins. Groups and sub-pods are not planned. Two-Headed Dragon was added in December 2026, after the PRD parked team formats.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js (React 19, TypeScript) |
| Styling | Tailwind CSS 4 |
| Backend / Database | Supabase |

---

## 1. Application Routes

### Route Structure

| Route | Auth | Description |
|---|---|---|
| **Public** | | |
| `/` | — | Dashboard (global view logged out, personal view logged in) |
| `/login` | — | Login / sign up |
| `/player/[username]` | — | Public player profile |
| `/player/[username]/matches` | — | Player's match history |
| `/player/[username]/decks` | — | Player's public decks |
| `/match/[id]` | — | Match detail view |
| `/collections/[id]` | — | Public collection view (if `is_public = true`) |
| `/collections/[id]/leaderboard` | — | Pod leaderboard: combined rating, a tab per format |
| **Auth Required** | | |
| `/matches` | ✓ | Personal match history |
| `/matches/new` | ✓ | Log a new match |
| `/decks` | ✓ | Deck manager (my decks) |
| `/decks/new` | ✓ | Add a new deck |
| `/decks/[id]` | ✓ | Deck detail view |
| `/decks/[id]/edit` | ✓ | Edit deck |
| `/collections` | ✓ | My collections list |
| `/collections/new` | ✓ | Create a new collection |
| `/collections/[id]/matches` | ✓ | Collection match history (members only if private) |
| `/collections/[id]/settings` | ✓ | Collection settings (owner only) |
| `/collections/[id]/members` | ✓ | Member management (owner only) |
| `/friends` | ✓ | Friends list and requests |
| `/notifications` | ✓ | Notification center |
| `/settings` | ✓ | User settings overview |
| `/settings/profile` | ✓ | Edit profile (username, avatar, bio) |
| `/settings/account` | ✓ | Account settings (email, password, delete) |

### Route Behaviors

**Home (`/`)** is the dashboard and adapts based on auth state:
- **Logged out**: Shows recent platform matches, top commanders, platform stats, sign-up CTA — gives visitors a reason to explore and social proof the platform is active
- **Logged in**: Shows raw stats across pods, pending confirmations, recent matches, collections activity, quick actions

**Player Profile (`/player/[username]`)** is always public — raw stats across pods (games, win rate, best commander) and match history are visible to all, plus the player's rating in each pod the viewer can see. The profile owner sees additional editing options.

**Collections (`/collections/[id]`)** respect the `is_public` flag:
- Public collections are viewable by anyone
- Private collections return 404 for non-members
- Settings and member management are owner-only

**Match Detail (`/match/[id]`)** is public — participants, decks, results, and rating deltas are visible. Participants see confirmation actions.

---

## 2. Formats

The system is designed to be **format-agnostic and extensible** — new formats can be added without restructuring the core data model.

### Supported Formats

Currently active (selectable in match creation):

| Format | Players | Teams | Win Condition |
|---|---|---|---|
| **1v1** | 2 | Yes (1v1) | Eliminate the opposing player |
| **FFA** (Free For All) | 3+ (typically 4) | No | Last player standing |
| **Two-Headed Dragon** | 4, 6 or 8 | Yes (teams of 2) | Last team standing |
| **Pentagram** | 5 | Special (see below) | Defeat your two non-adjacent opponents |

**Two-Headed Dragon** is usually one team of 2 against another, and can be a free-for-all between 3 or 4 teams. It is its own format, not the `2v2` row below.

Sidelined (rows exist in the `formats` table with `is_active = false`; hidden from match creation, may return as their own formats later):

| Format | Players | Teams | Win Condition |
|---|---|---|---|
| **2v2** | 4 | Yes (2v2) | Eliminate all players on the opposing team |
| **3v3** | 6 | Yes (3v3) | Eliminate all players on the opposing team |

### Pentagram Format — Special Rules

In Pentagram, players are seated in a 5-point star arrangement. Each player's two **adjacent** players are their **neighbours**: they do not need to be eliminated to win, but they are not teammates and can attack and knock each other out. A player wins by eliminating only their **two non-adjacent** opponents. Two neighbours can win at the same time, which is a tie: both are winners, they share the win in the ratings, and player comparisons count it as a tie.

```
          [Player 1]
         /           \
   [Player 5]     [Player 2]
        |               |
   [Player 4]     [Player 3]

Player 1's enemies: Player 3, Player 4
Player 1's neighbours: Player 2, Player 5
```

### Format Extensibility

When adding a new format, the following must be defined:

- `min_players` / `max_players`
- `has_teams` (boolean)
- `win_condition_type` (e.g., `last_standing`, `eliminate_team`, `eliminate_targets`)
- Any special positional/relationship rules (e.g., Pentagram adjacency), stored in `config` jsonb

---

## 3. Data Models (Conceptual)

### `users`
Standard authentication record (managed by Supabase Auth).

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `email` | string | Unique |
| `created_at` | timestamp | |

---

### `profiles`
Extended user information and public-facing identity.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | FK → users.id |
| `username` | string | Unique display name |
| `avatar_url` | string | Optional |
| `created_at` | timestamp | |

---

### `friends`
Bidirectional friendship system.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `requester_id` | uuid | FK → users.id |
| `addressee_id` | uuid | FK → users.id |
| `status` | enum | `pending`, `accepted`, `blocked` |
| `created_at` | timestamp | |

---

### `decks`
Each user maintains a list of their commanders/decks.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `owner_id` | uuid | FK → users.id |
| `commander_name` | string | Primary commander |
| `partner_name` | string | Optional (partner commanders) |
| `deck_name` | string | Optional friendly name |
| `color_identity` | string[] | e.g., `['W','U','B']` |
| `bracket` | int | Required. Commander bracket 1–5. Used in rating calculations. |
| `is_active` | boolean | Hide retired decks |
| `created_at` | timestamp | |

> **Placeholder Deck:** A sentinel record (e.g., `deck_name = "Unknown Deck"`) is used when the commander played is not known at match creation time. Any linked participant can retroactively update their slot to the correct deck once it's added to their list.

---

### `formats`
Lookup table for game formats — config-driven for extensibility.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `name` | string | e.g., `"FFA"`, `"Pentagram"` |
| `slug` | string | e.g., `"ffa"`, `"pentagram"` |
| `min_players` | int | |
| `max_players` | int | `null` = no upper limit |
| `has_teams` | boolean | |
| `win_condition_type` | enum | `last_standing`, `eliminate_team`, `eliminate_targets` |
| `config` | jsonb | Format-specific rules and the expected shape of `match_data` and `participant_data` for that format (e.g. Pentagram adjacency logic, Emperor role definitions) |
| `is_active` | boolean | Toggle formats on/off |

---

### `matches`
The core match record.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `created_by` | uuid | FK → users.id (match reporter) |
| `format_id` | uuid | FK → formats.id |
| `played_at` | timestamp | When the match was played |
| `notes` | string | Optional |
| `match_data` | jsonb | Format-specific match-level metadata (e.g. Emperor king assignments per team). Schema defined per format in `formats.config`. |
| `created_at` | timestamp | |

---

### `match_participants`
One row per player slot in a match. Handles registered users and placeholder guests.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `match_id` | uuid | FK → matches.id |
| `user_id` | uuid | FK → users.id — `null` if placeholder |
| `placeholder_name` | string | Used when `user_id` is null |
| `deck_id` | uuid | FK → decks.id — can reference placeholder deck |
| `team` | string | Team identifier — null for FFA/Pentagram |
| `is_winner` | boolean | Whether this participant won |
| `confirmed_at` | timestamp | When this participant confirmed — null = unconfirmed. Reporter auto-confirmed on creation. |
| `pod_player_id` | uuid | FK → pod_players.id — who sat in this seat, member or guest |
| `claimed_by`, `claim_status` | uuid, enum | Unused since migration `033` (always null / `none`); to be dropped |
| `participant_data` | jsonb | Format-specific participant-level metadata (e.g. Pentagram target IDs, Emperor role). Schema defined per format in `formats.config`. |
| `created_at` | timestamp | |

---

### `collections`
Named groups of matches. Can represent a pod, tournament, game night, season, or anything. A match can belong to any number of collections.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `owner_id` | uuid | FK → users.id |
| `name` | string | e.g., `"Friday Pod"`, `"Summer Tournament 2025"` |
| `description` | string | Optional |
| `is_public` | boolean | Whether non-members can view the collection |
| `match_add_permission` | enum | `owner_only`, `any_member`, `any_member_approval_required` |
| `created_at` | timestamp | |

---

### `collection_members`
Users who are members of a collection.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `collection_id` | uuid | FK → collections.id |
| `user_id` | uuid | FK → users.id |
| `role` | enum | `owner`, `member` |
| `joined_at` | timestamp | |

---

### `collection_matches`
Many-to-many join between collections and matches.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `collection_id` | uuid | FK → collections.id |
| `match_id` | uuid | FK → matches.id |
| `added_by` | uuid | FK → users.id |
| `approval_status` | enum | `approved`, `pending`, `rejected` — always `approved` unless permission is `any_member_approval_required` |
| `added_at` | timestamp | |

---

### `pod_ratings`
Current rating per pod player, per format, per pod (migration 034). Every pod player has rows, guests included. Rebuilt by replaying the pod whenever its matches change.

| Field | Type | Notes |
|---|---|---|
| `pod_player_id` | uuid | FK → pod_players.id |
| `collection_id` | uuid | FK → collections.id (the pod) |
| `format_id` | uuid | FK → formats.id |
| `rating` | int | Current rating (default: 1000) |
| `matches_played` | int | Rated games in this pod and format |
| `wins` | int | |

The `pod_player_ratings` view gives each pod player's **combined pod rating**: the games-weighted average of their format ratings, with total games and wins.

---

### `pod_rating_history`
One row per rated seat, rebuilt with each replay of the pod.

| Field | Type | Notes |
|---|---|---|
| `pod_player_id` | uuid | FK → pod_players.id |
| `collection_id` | uuid | FK → collections.id |
| `match_id` | uuid | FK → matches.id |
| `format_id` | uuid | FK → formats.id |
| `played_at` | timestamp | The match's date |
| `rating_before` | int | |
| `rating_after` | int | |
| `delta` | int | Change (positive or negative) |
| `k_factor` | int | K value used (32, 24, or 16) |
| `is_win` | boolean | |

---

## 4. Key System Behaviors

### 3.1 Match Creation Flow

1. The **match reporter** (a logged-in user) initiates match creation.
2. They select the **format**.
3. They add **participants** — each can be a linked friend (via `user_id`) or a guest/placeholder (name only, `user_id = null`).
4. For each participant, the reporter selects the **deck/commander** used, or assigns the "Unknown Deck" placeholder if unknown.
5. They record the **winner** (or winning team). Win/loss is the only required outcome — no placement tracking beyond that.
6. Match is saved in its pod. The reporter's slot always counts. If the pod asks for confirmation, other linked participants receive a notification to confirm; otherwise every seat counts at once.

---

### 3.2 Rating Confirmation Model

- **Confirmation is a pod setting** (`collections.require_confirmation`), off by default.
- When it is off, every registered seat counts as soon as the match is logged, and nobody is asked to confirm.
- When it is on, the logger's seat counts at once and each other registered player confirms their own seat from the bell. Choosing a deck while confirming is optional. A match can stay partially confirmed indefinitely.
- Guest seats always count.
- Turning confirmation off confirms the pod's waiting seats. Friendship no longer affects confirmation.
- Ratings are not written at confirm time. Any change replays the pod's games in order, so the order in which people confirm never changes the result.

---

### 3.3 Rating Algorithm

The system uses an **Expected Score Model** — a single consistent calculation that works across all formats and table sizes, including asymmetric formats like Pentagram. This is preferred over pairwise (Multiway ELO) because Pentagram's ally/enemy structure makes pairwise comparisons semantically misleading, and a single model is easier to maintain across 2-player through 6-player formats.

**Formula:**

```
Δ Rating = round(K × (Actual − Expected))
```

**Actual** — `1` if the player won, `0` if they lost.

**Expected Score** — the player's probability of winning given the table:

```
Expected = factor / sum(all factors)
where factor = 10 ^ (effective_rating / 400)
effective_rating = rating + 100 × (bracket − 2)
```

This is the standard logistic Elo curve extended to N players. Brackets are folded into the expected score: each bracket above 2 counts as 100 rating points, each below as −100. A bracket 1 deck that beats a bracket 4 table gains a lot; a bracket 4 deck that loses to a bracket 1 table loses a lot. If a deck has no bracket set, it counts as **bracket 2**.

**K Factor** — decreases as a player plays more rated games in that pod and format:

| Rated games | K Value |
|---|---|
| 0 – 20 | 32 (calibration phase — rating moves fast) |
| 21 – 50 | 24 |
| 51+ | 16 (veteran — rating is stable) |

The same math lives in `src/lib/rating.ts` and in the database replay (`_replay_pod_ratings`, migration 034).

**Pentagram:** all 5 players' effective ratings factor into the expected score. When two neighbours win together, Actual is ½ for each.

**Two-Headed Dragon:** each team is one side, playing at its players' average effective rating. Expected is the team's share against the other teams, and both players use it with their own K.

**Raw win rate is intentionally excluded** from the rating formula — it is already implicitly captured by a player's rating over time, and adding it directly would cause double-counting. Win rate is displayed prominently as a separate stat on the dashboard.

---

### 3.3 Rating Scope — Pods Only

- Ratings exist only inside pods. There are no global ratings or global leaderboards.
- Each pod player, guests included, has one rating per format in each pod.
- Each pod player also has a **combined pod rating**: the games-weighted average of their format ratings. The pod leaderboard leads with it and can switch to one format.
- A game counts in a pod when it belongs to that pod and its approval there is approved. A seat is rated when it is a guest or confirmed.
- The personal page shows raw stats across pods (games, win rate, best commander) rather than a rating.

---

### 3.7 Rating Replay

Ratings are always the result of replaying a pod's games in order (`played_at`, then id) from 1000. The database replays a pod in the same transaction as any change to its matches, seats, approvals or deck brackets, so a formula change only needs a new migration followed by a full replay (`replay_all_pod_ratings`). The Nightly Rating Recalc GitHub Action runs that full replay as a safety net; see `docs/runbooks/rating-recalc.md`.


---

Set by the collection owner on creation; can be updated at any time in collection settings:

| Permission | Behavior |
|---|---|
| `owner_only` | Only the collection owner can add matches |
| `any_member` | Any member can add matches freely |
| `any_member_approval_required` | Any member can submit a match; it enters `pending` until the owner approves or rejects |

In all cases, only a participant of a match can add it to a collection. Removing a match from a collection does not delete the match itself.

---

### 3.5 Guests as Pod Players — Claim by Invite Link

Every match belongs to one pod (`matches.pod_id`). A user with no pod logs into their own personal pod. Each pod keeps a list of its players (`pod_players`): members with an account, and guests with just a name and their usual commander.

1. Logging starts by picking the pod (it opens on the pod of the user's last match), then tapping its players. Typing a new name adds a guest to that pod; the next time, that guest is one tap away with their commander filled in.
2. Any member can copy a guest's **invite link** from the pod's members page. There is one link per guest.
3. Whoever opens the link signed in sees the guest's name, the pod, how many matches they played and with which commanders, and taps **This is me**.
4. That moves every match the guest played onto their account (`claim_pod_player()`), turns the guest's commanders into decks, and adds them to the pod. If they already play in the pod, the guest is merged into their pod player, unless both played in the same match. The link then stops working.

There are no claim requests or approvals any more: whoever has the link can claim the guest, so members share it only with that person (migration `033`, which replaced the searches and the Claim This Slot button from migration `032`).

---

### 3.6 Placeholder Deck — Retroactive Update

1. "Unknown Deck" is assigned when the commander is not known at logging time.
2. Any **linked participant** in that match can later update their own slot to point to the correct deck.
3. Deck-based stats recalculate automatically to reflect the update.

---

## 5. Tracked Metrics

Only **win/loss** is recorded per match — no manual stat entry required. All metrics are derived from results, deck associations, and participants.

### Player Metrics (Global & Per-Format)
- Rating (current value + history over time)
- Win rate overall, per format, per deck, per opponent
- Win rate by table size (e.g., 3-player vs. 4-player FFA)
- Games played (overall, per deck, per format)
- Current win/loss streak; longest win streak

### Head-to-Head
- Record vs. a specific player
- Record vs. a specific deck/commander
- Toughest opponents and most favourable matchups

### Deck Insights
- Win rate per deck
- Most-played deck
- Deck vs. deck matchup history

### Pod / Collection Insights
- Pod leaderboard: combined rating first, a tab per format, guests included
- Collection activity over time (games per month)
- Most-played format and most common decks within the collection

---

## 6. User-Facing Features (Planned)

### Dashboard

The dashboard is **publicly accessible** and displays different content based on authentication state.

**Logged Out — Global Dashboard**

Showcases platform activity and provides social proof to visitors:
- Recent matches across the platform
- Most played commanders/decks
- Platform stats (total matches played, active players, etc.)
- Clear call to action to sign up
- Call to action login to view your matches

**Logged In — Personal Dashboard**

- Pending match confirmations
- Recent matches with rating delta per match
- Win rate per format
- Best commander (highest win rate overall)
- Win/loss record vs. specific opponents
- Current and longest win streak
- Pods/collections activity feed

Both views show:
- Recent match activity and link to the full match log
- Quick action to log a new match

### Collection Dashboard
- Pod leaderboard: combined rating first, a tab per format, guests included
- Collection activity feed and full match history
- Per-member win rates within the collection

### Match Log
- Full match history with filters (format, date, deck, result)
- Match detail view: participants, decks, rating deltas per player

### Profile Page
- Public stats: Rating by format, win rates, deck breakdown
- Match history (paginated)
- Head-to-head record visible to both players

### Deck Manager
- Add, edit, and retire commanders/decks
- **Bracket (1–5) is required** when creating a deck — used in rating calculations
- Per-deck stats: win rate, games played, rating impact
- Scryfall API autocomplete (future)

### Collections
- Create and name collections freely
- Configure match add permissions and public/private visibility
- Invite and manage members
- Collection-scoped Rating and stats dashboard

### Friends
- Send/accept friend requests
- Quick-add from friends list when logging a match
- Friends' recent activity feed

### Notifications
- Match confirmation requests
- Participant claim requests
- Collection match approval requests
- Friend requests

---

## 7. Design Principles

- **Extensible formats** — new game modes are config-driven, not hardcoded.
- **Lightweight match logging** — only the winner is required; everything else is optional or retroactively correctable.
- **Graceful placeholders** — the system never blocks match creation due to missing accounts or decks.
- **Confirmation-gated ratings** — no player's rating moves without their own confirmation.
- **Immutable audit trail** — rating history is append-only; no silent retroactive mutations.
- **Dual rating scope** — global and collection-scoped ratings maintained in parallel, updated simultaneously on confirmation.
- **Ownership model** — match creators and collection owners have final authority within their domain.

---

## 8. Future Considerations

- **Scryfall API** for commander autocomplete and color identity lookup
- **Deck archetypes / power level tags** (e.g., CEDH, Casual, 1–10 scale)
- **Match disputes** — allow participants to flag incorrect results
- **Global leaderboards** — per format, public or friends-only
- **Tournaments** — structured bracket or round-robin events within a collection
- **Mobile app** (React Native or PWA)