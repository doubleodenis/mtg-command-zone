# Runbook — Pod Ratings and the Nightly Replay

Ratings live in pods only (migration 034). Each pod player, guests included,
has one rating per format in each pod (`pod_ratings`), plus a combined pod
rating: the games-weighted average of their format ratings
(`pod_player_ratings` view). There are no global ratings.

**The database keeps ratings current.** Any change to a pod's matches
(a match logged, edited or deleted, a seat confirmed, a match approved or
removed, a deck's bracket changed) replays that whole pod from its first game
inside the same transaction (`_replay_pod_ratings`). Nothing is written at
confirm time and there are no dirty flags.

**The nightly job is a safety net.** The **Nightly Rating Recalc** GitHub
Action runs `scripts/recalculate-ratings.ts` at 04:00 UTC. It calls
`replay_all_pod_ratings`, which replays every pod in one transaction and
reports what it fixed. On a healthy database it fixes nothing. A non-zero
"changed" count means a pod's ratings drifted (for example a hand edit), and
the run put them back.

**Write gate.** Scheduled runs only write when the repo variable
`RATING_REPLAY_WRITE_ENABLED` is `true`; otherwise they are dry runs that log
what would change. Manual runs follow their **dry_run** input. `--if-dirty`
and **force** are still accepted, but every run is a full replay.

## Rolling out migration 034
034 drops the old `ratings` and `rating_history` tables and rebuilds every
pod's ratings from its matches. Take a backup first.

1. GitHub → Actions → **Nightly Database Backup** (`backup.yml`) → Run
   workflow, and wait for it to go green. The old global ratings exist only
   in that dump afterwards.
2. Merge. Migrations reach production through the **Deploy Migrations to
   Production** job in `.github/workflows/ci.yml`. Check that job actually
   targets production before relying on it.
3. GitHub → Actions → Nightly Rating Recalc → Run workflow with **dry_run**
   ticked. Expect "changed: 0", because 034 already rebuilt everything.

## Run it now
GitHub → Actions → Nightly Rating Recalc → Run workflow. Production writes go
through this workflow.

Locally (`npx supabase start`): `npx tsx scripts/recalculate-ratings.ts
--dry-run`, then without it. Against any other host the script refuses to
write unless given `--confirm-host=<exact host>`; that flag is break-glass,
not a routine path.

## If it fails
The replay is one transaction, so a failed run changes nothing. The job log
names the step. Re-run; if it repeats, look at the pod named in the error.

Each real run adds a `recalculation_log` row:

    select started_at, completed_at, triggered_by, matches_processed, batch_size
    from recalculation_log order by started_at desc limit 1;

`matches_processed` is the number of rated games and `batch_size` the number
of ratings the run changed.

**Failure notifications.** GitHub emails a scheduled-workflow failure only to
the user who last edited the cron line. Check GitHub → Settings →
Notifications → Actions so failures reach whoever owns this job.
