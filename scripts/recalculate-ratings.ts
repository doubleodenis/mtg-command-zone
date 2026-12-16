/**
 * Rating Recalculation — the nightly job
 *
 * Pod ratings are rebuilt by the database itself: every change to a pod's
 * matches replays that pod (migration 034). This job is the nightly safety
 * net. It calls replay_all_pod_ratings, which replays every pod in one
 * transaction and reports how many ratings it had to fix.
 *
 * Usage:
 *   npx tsx scripts/recalculate-ratings.ts              # replay every pod
 *   npx tsx scripts/recalculate-ratings.ts --dry-run    # report what would change, write nothing
 *   npx tsx scripts/recalculate-ratings.ts --if-dirty   # accepted for the workflow; same as a full replay
 *
 * Outside GitHub Actions, a non-dry run refuses any host other than
 * 127.0.0.1/localhost: production writes go through the workflow. Break-glass:
 * --confirm-host=<exact host of NEXT_PUBLIC_SUPABASE_URL>.
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (from the environment,
 * or .env.local when run locally). The secret key is required: the replay is
 * a service-role-only maintenance operation.
 *
 * Exit code: 0 on success, 1 on any failure (so the GitHub Action fails loudly).
 */

import { config } from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '../src/types/database.types'
import { checkWriteTarget, targetHost } from '../src/lib/rating-replay-load'

config({ path: '.env.local' })

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY
const DRY_RUN = process.argv.includes('--dry-run')
const CONFIRM_HOST =
  process.argv.find((a) => a.startsWith('--confirm-host='))?.slice('--confirm-host='.length) ?? null
const IN_CI = process.env.GITHUB_ACTIONS === 'true'
const TRIGGERED_BY = IN_CI ? 'github-action' : 'manual'

type ReplayChange = {
  pod_player_id: string
  format_id: string
  before: number | null
  after: number | null
}

type ReplaySummary = {
  dry_run: boolean
  pods: number
  games_rated: number
  changed: number
  changes: ReplayChange[]
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.')
  }

  // Say where we are pointed before touching anything (host only, never the key).
  console.log(`Target: ${targetHost(SUPABASE_URL) ?? '(unparsable URL)'}${DRY_RUN ? ' (dry run)' : ''}`)
  const targetProblem = checkWriteTarget(SUPABASE_URL, {
    dryRun: DRY_RUN,
    confirmHost: CONFIRM_HOST,
    inCI: IN_CI,
  })
  if (targetProblem) throw new Error(targetProblem)

  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data, error } = await supabase.rpc('replay_all_pod_ratings', {
    p_dry_run: DRY_RUN,
    p_triggered_by: TRIGGERED_BY,
  })
  if (error) throw new Error(`Replay failed: ${error.message}`)

  const summary = data as unknown as ReplaySummary
  console.log(
    `${DRY_RUN ? 'Would replay' : 'Replayed'} ${summary.pods} pods and ${summary.games_rated} games; ` +
      `${summary.changed} pod ratings ${DRY_RUN ? 'would change' : 'changed'}.`,
  )
  for (const c of summary.changes.slice(0, 50)) {
    console.log(`  ${c.pod_player_id} ${c.format_id}: ${c.before ?? '-'} -> ${c.after ?? '-'}`)
  }
  if (summary.changes.length > 50) {
    console.log(`  ...and ${summary.changes.length - 50} more`)
  }
}

main().catch((err: unknown) => {
  console.error(`\n✖ ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
