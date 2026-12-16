/**
 * Write-target guard for scripts/recalculate-ratings.ts: a local run must not
 * write to production by accident.
 */

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost'])

/** Host part of the Supabase URL (never the key), or null if it can't be parsed. */
export function targetHost(url: string): string | null {
  try {
    return new URL(url).hostname || null
  } catch {
    return null
  }
}

/**
 * Guards against a local run writing to production by accident: production
 * writes go through the Nightly Rating Recalc workflow. A write to any
 * non-local host outside GitHub Actions needs `--confirm-host=<exact host>`
 * (break-glass). Dry runs and local databases are always allowed.
 */
export function checkWriteTarget(
  url: string,
  opts: { dryRun: boolean; confirmHost: string | null; inCI: boolean }
): string | null {
  const host = targetHost(url)
  if (host === null) return 'Refusing to run: cannot parse NEXT_PUBLIC_SUPABASE_URL'
  if (opts.dryRun || opts.inCI || LOCAL_HOSTS.has(host)) return null
  if (opts.confirmHost === null) {
    return (
      `Refusing to write to remote host ${host}: production writes go through the ` +
      `Nightly Rating Recalc workflow. Use --dry-run, or pass --confirm-host=${host} as an explicit break-glass.`
    )
  }
  if (opts.confirmHost !== host) {
    return `Refusing to write: --confirm-host=${opts.confirmHost} does not match the target host ${host}`
  }
  return null
}
