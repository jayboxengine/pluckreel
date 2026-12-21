// The Android app's APKs are published as GitHub Release assets. GitHub counts every download,
// so the counts shown on the site come straight from its public API (no server or database).
// Counts are summed across all releases, so they don't reset when a new version comes out.

export const REPO = 'jayboxengine/pluckreel'
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`
const API = `https://api.github.com/repos/${REPO}/releases?per_page=100`
const CACHE_KEY = 'pluckreel:app-release'
const CACHE_MS = 10 * 60 * 1000 // GitHub allows 60 unauthenticated API calls per hour per visitor

// Asset names: PluckReel-<version>-64bit.apk / PluckReel-<version>-32bit.apk
export function variantOf(name) {
  if (!/\.apk$/i.test(name)) return null
  if (/64bit|arm64/i.test(name)) return '64'
  if (/32bit|armeabi/i.test(name)) return '32'
  return null
}

export function summarize(releases) {
  const published = releases.filter((r) => !r.draft && !r.prerelease)
  const latest = published[0]
  if (!latest) return null
  const counts = { 64: 0, 32: 0 }
  for (const r of published) {
    for (const a of r.assets || []) {
      const v = variantOf(a.name)
      if (v) counts[v] += a.download_count || 0
    }
  }
  const variants = {}
  for (const a of latest.assets || []) {
    const v = variantOf(a.name)
    if (v) variants[v] = { url: a.browser_download_url, size: a.size, count: counts[v] }
  }
  return {
    version: (latest.tag_name || '').replace(/^v/, ''),
    publishedAt: latest.published_at,
    variants,
    total: counts[64] + counts[32],
  }
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    return c && Date.now() - c.at < CACHE_MS ? c.data : null
  } catch {
    return null
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // storage unavailable (private mode etc.): just refetch next time
  }
}

export async function fetchAppRelease({ fresh = false } = {}) {
  if (!fresh) {
    const cached = readCache()
    if (cached) return cached
  }
  const res = await fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  const data = summarize(await res.json())
  if (data) writeCache(data)
  return data
}
