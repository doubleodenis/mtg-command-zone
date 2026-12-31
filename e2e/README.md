# End-to-end tests

Playwright tests for the main flows (and every main page, empty and filled): logging a match in a pod (members, a
guest with a commander, a winner) where every seat counts at once and the pod
leaderboard ranks everyone, confirming a match from the notification bell in a
pod that asks for confirmation, signing up from a pod invite and setting up a
profile, sending and accepting a friend request, and logging in a
pod: a guest typed once is offered again next time with their commander, and
the guest's invite link from the members page moves every match they played
onto the account that opens it.

They run against a **local** Supabase stack only. The helpers in
`support/supabase-admin.ts` refuse any URL that isn't `127.0.0.1`/`localhost`.
Each test creates its own users (`e2e_*@example.test`), so the suite can run
again and again on the same local database.

## Run locally

```bash
# 1. Local Supabase (Docker). Realtime isn't needed.
SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start \
  -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor

# 2. Point the app and the tests at it
eval "$(npx supabase status -o env)"
export NEXT_PUBLIC_SUPABASE_URL=$API_URL NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON_KEY
export E2E_SUPABASE_ANON_KEY=$ANON_KEY E2E_SUPABASE_SERVICE_KEY=$SERVICE_ROLE_KEY
export NEXT_PUBLIC_SENTRY_DISABLED=true   # keep test traffic out of Sentry

# 3. Build, install the browser once, run
npm run build
npx playwright install chromium
npm run test:e2e
```

### If something won't start

- **Realtime fails with `eafnosupport`** (a machine without IPv6): add
  `[realtime]` / `enabled = false` to `supabase/config.toml` for your local
  run. Don't commit it.
- **Playwright can't download its browser**: use an installed Chrome with
  `E2E_BROWSER_CHANNEL=chrome npm run test:e2e`.

## Page states

`page-states.spec.ts` opens every main page empty (a new account) and filled
(a pod with decks and games), checks what each state must show, fails on the
error page or sideways scrolling, and attaches desktop and phone screenshots.
Find them under `test-results/` after a run, or open the HTML report with
`npx playwright show-report`. Commander art loads from Scryfall, so screenshots show real cards; set
`E2E_FAKE_ART=1` to use colored gradients on a machine that can't reach it.

To test a dev server you already started, set `E2E_BASE_URL=http://127.0.0.1:3001`
and Playwright won't start one itself.

Commander search runs on the app's own list (`src/lib/scryfall/commanders.json`),
so the tests don't call Scryfall's API.
