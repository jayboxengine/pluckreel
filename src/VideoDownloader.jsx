import { useEffect, useRef, useState } from 'react'
import { Page } from './Layout'
import { isNative, nativeError, PluckReel } from './native'
import './VideoDownloader.css'

// Mirrors ALLOWED_HOSTS in server/utils.py
const PLATFORMS = [
  { name: 'YouTube', hosts: ['youtube.com', 'youtu.be'], color: '#ff0033' },
  { name: 'TikTok', hosts: ['tiktok.com'], color: '#00c2c7' },
  { name: 'Instagram', hosts: ['instagram.com'], color: '#e1306c' },
  { name: 'Facebook', hosts: ['facebook.com', 'fb.watch'], color: '#1877f2' },
  { name: 'X', hosts: ['x.com', 'twitter.com'], color: '#7c7c8f' },
  { name: 'LinkedIn', hosts: ['linkedin.com'], color: '#0a66c2' },
  { name: 'Vimeo', hosts: ['vimeo.com'], color: '#17a9e0' },
]

const AUTO_FETCH_DELAY = 350

function parseUrl(text) {
  try {
    const u = new URL(text.trim())
    return /^https?:$/.test(u.protocol) ? u : null
  } catch {
    return null
  }
}

function detectPlatform(text) {
  const u = parseUrl(text)
  if (!u) return null
  const host = u.hostname.toLowerCase()
  return PLATFORMS.find((p) => p.hosts.some((h) => host === h || host.endsWith('.' + h))) || null
}

function formatSize(bytes) {
  if (!bytes) return null
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDuration(sec) {
  if (!sec) return ''
  const s = Math.round(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

function qualityTag(resolution) {
  const h = parseInt(resolution, 10) || 0
  if (h >= 2160) return '4K'
  if (h >= 1440) return '2K'
  if (h >= 1080) return 'Full HD'
  if (h >= 720) return 'HD'
  return null
}

// App: yt-dlp downloads video and audio separately (part 1, part 2) and then merges them.
function progressText(p) {
  if (p.merging) return 'Finishing up: combining video and audio…'
  const pct = `${Math.round(p.percent || 0)}%`
  const eta = p.eta > 0 ? ` · about ${formatDuration(p.eta)} left` : ''
  if (!p.part) return 'Starting download…'
  return `Downloading${p.part > 1 ? ` (part ${p.part})` : ''}: ${pct}${eta}`
}

async function errorMessage(res) {
  try {
    const body = await res.json()
    // yt-dlp errors look like "[youtube] abc123: This video is not available"
    if (typeof body.detail === 'string') return body.detail.replace(/^\[[^\]]+\]\s*[^:\s]+:\s*/, '')
    // Validation errors (422) come back as a list; show the first message.
    if (Array.isArray(body.detail) && body.detail[0]?.msg) return `Request rejected: ${body.detail[0].msg}`
  } catch {
    // not JSON
  }
  // A non-JSON 502/503/504 comes from the proxy, not FastAPI: the backend isn't reachable.
  if ([502, 503, 504].includes(res.status)) {
    return "Can't reach the download server. Make sure the backend is running."
  }
  return `Something went wrong (${res.status}).`
}

const Icon = {
  link: (
    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5" />
  ),
  paste: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
  download: <path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14" />,
  check: <path d="m5 12 5 5L20 7" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4m0 4h.01" />
    </>
  ),
  film: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4M3 12h18" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
}

function Svg({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Icon[name]}
    </svg>
  )
}

export default function VideoDownloader() {
  // ?url=<link> pre-fills the box (handy for bookmarklets / share links); it then auto-loads.
  const [url, setUrl] = useState(() => new URLSearchParams(window.location.search).get('url') ?? '')
  const [status, setStatus] = useState('idle') // idle | loading | done | error
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [fetchedUrl, setFetchedUrl] = useState('')
  const [tab, setTab] = useState('video')
  const [preparing, setPreparing] = useState(null)
  const [dlError, setDlError] = useState('')
  // App only: { id, percent, part, merging } while downloading, { name, uri, folder } when saved.
  const [progress, setProgress] = useState(null)
  const [saved, setSaved] = useState(null)
  const lastRequested = useRef('')
  const downloadSeq = useRef(0)
  const abortRef = useRef(null)
  const inputRef = useRef(null)

  const platform = detectPlatform(url)
  const looksLikeUrl = !!parseUrl(url)
  const canPaste = isNative || (typeof navigator !== 'undefined' && !!navigator.clipboard?.readText)

  // App: progress events from the downloader, and links shared to PluckReel from other apps.
  useEffect(() => {
    if (!isNative) return
    const subs = [
      PluckReel.addListener('progress', (p) => setProgress((cur) => (cur && cur.id === p.id ? { ...cur, ...p } : cur))),
      PluckReel.addListener('sharedUrl', ({ url: shared }) => shared && setUrl(shared)),
    ]
    PluckReel.getSharedUrl().then(({ url: shared }) => shared && setUrl(shared)).catch(() => {})
    return () => subs.forEach((s) => s.then((h) => h.remove()))
  }, [])

  const load = async (target) => {
    lastRequested.current = target
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setStatus('loading')
    setError('')
    setDlError('')
    setSaved(null)
    setInfo(null)
    try {
      let data
      if (isNative) {
        try {
          data = await PluckReel.getInfo({ url: target })
        } catch (err) {
          throw new Error(nativeError(err))
        }
        if (ctrl.signal.aborted) return // a newer link was pasted meanwhile
      } else {
        const res = await fetch('/api/info', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target }),
          signal: ctrl.signal,
        })
        if (!res.ok) throw new Error(await errorMessage(res))
        data = await res.json()
      }
      setInfo(data)
      setFetchedUrl(target)
      setTab(data.formats.some((f) => f.kind === 'video') ? 'video' : 'audio')
      setStatus('done')
    } catch (err) {
      if (err.name === 'AbortError' || ctrl.signal.aborted) return
      setError(err.message)
      setStatus('error')
    }
  }

  // Auto-load as soon as a supported link is pasted or typed (debounced, never twice for the same URL).
  useEffect(() => {
    const target = url.trim()
    if (!detectPlatform(target) || target === lastRequested.current) return
    const t = setTimeout(() => load(target), AUTO_FETCH_DELAY)
    return () => clearTimeout(t)
  }, [url])

  useEffect(() => () => abortRef.current?.abort(), [])

  // On a phone the result card starts below the fold; bring it into view once it's ready.
  const resultRef = useRef(null)
  useEffect(() => {
    if ((status === 'done' || status === 'error') && window.innerWidth < 720) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [status])

  const reset = () => {
    abortRef.current?.abort()
    lastRequested.current = ''
    setUrl('')
    setInfo(null)
    setError('')
    setStatus('idle')
    inputRef.current?.focus()
  }

  const pasteFromClipboard = async () => {
    try {
      const text = isNative ? (await PluckReel.readClipboard()).text : await navigator.clipboard.readText()
      if (text) setUrl(text.trim())
    } catch {
      inputRef.current?.focus()
    }
  }

  // Reserve a download slot first, so "busy" / "rate limited" show here as messages instead of
  // as a failed file in the browser's download bar; then hand the one-time link to the browser.
  const startDownload = async (f) => {
    if (preparing) return
    setPreparing(f.id)
    setDlError('')
    setSaved(null)
    if (isNative) {
      // The phone downloads and saves the file itself (Downloads/PluckReel), reporting progress.
      const id = `${f.id}-${++downloadSeq.current}`
      setProgress({ id, formatId: f.id, percent: 0, part: 0, merging: false })
      try {
        const result = await PluckReel.download({
          id, url: fetchedUrl, option: f.id, title: info.title, ext: f.ext, kind: f.kind,
        })
        setSaved(result)
      } catch (err) {
        if (err?.code !== 'CANCELLED') setDlError(nativeError(err))
      } finally {
        setProgress(null)
        setPreparing(null)
      }
      return
    }
    try {
      const res = await fetch('/api/download-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: fetchedUrl, option: f.id, title: info.title, ext: f.ext }),
      })
      if (!res.ok) throw new Error(await errorMessage(res))
      const { token } = await res.json()
      const a = document.createElement('a')
      a.href = `/api/download/${encodeURIComponent(token)}`
      a.download = ''
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => setPreparing((cur) => (cur === f.id ? null : cur)), 8000)
    } catch (err) {
      setDlError(err.message)
      setPreparing(null)
    }
  }

  const unsupported = url.trim() && looksLikeUrl && !platform
  const videos = info?.formats.filter((f) => f.kind === 'video') ?? []
  const audios = info?.formats.filter((f) => f.kind === 'audio') ?? []
  const shown = tab === 'video' ? videos : audios

  return (
    <Page>
      <main className="vd-main">
        <section className="vd-hero">
          <span className="vd-eyebrow">Fast · Free · No sign-up</span>
          <h1>
            Download videos from <span className="vd-grad">anywhere</span>
          </h1>
          <p className="vd-lead">Paste a link and we&apos;ll fetch every available quality automatically.</p>

          <div className={`vd-search${status === 'loading' ? ' is-loading' : ''}`}>
            <span className="vd-search-icon" style={platform ? { color: platform.color } : undefined}>
              <Svg name="link" />
            </span>
            <input
              ref={inputRef}
              type="url"
              inputMode="url"
              placeholder="Paste a video link…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && platform && load(url.trim())}
              aria-label="Video URL"
              autoFocus
              spellCheck="false"
            />
            {platform && <span className="vd-platform-pill">{platform.name}</span>}
            {status === 'loading' ? (
              <span className="vd-spinner" role="status" aria-label="Loading" />
            ) : url ? (
              <button type="button" className="vd-icon-btn" onClick={reset} aria-label="Clear">
                <Svg name="x" size={18} />
              </button>
            ) : (
              canPaste && (
                <button type="button" className="vd-paste-btn" onClick={pasteFromClipboard}>
                  <Svg name="paste" size={16} /> Paste
                </button>
              )
            )}
          </div>

          <p className={`vd-hint${unsupported ? ' is-warn' : ''}`}>
            {unsupported
              ? 'That site isn’t supported yet. Try one of the platforms below.'
              : 'Works with'}
          </p>
          <ul className="vd-chips">
            {PLATFORMS.map((p) => (
              <li key={p.name} className={platform?.name === p.name ? 'is-active' : ''}>
                <span className="vd-dot" style={{ background: p.color }} />
                {p.name}
              </li>
            ))}
          </ul>
        </section>

        <section className="vd-output" aria-live="polite" ref={resultRef} style={{ scrollMarginTop: 16 }}>
          {status === 'loading' && (
            <div className="vd-card vd-skeleton">
              <div className="vd-sk-thumb" />
              <div className="vd-sk-body">
                <div className="vd-sk-line w80" />
                <div className="vd-sk-line w40" />
                <div className="vd-sk-row" />
                <div className="vd-sk-row" />
                <div className="vd-sk-row" />
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="vd-card vd-error">
              <span className="vd-error-icon"><Svg name="alert" /></span>
              <div>
                <h3>Couldn&apos;t load this video</h3>
                <p>{error}</p>
              </div>
              <button type="button" className="vd-btn-ghost" onClick={() => load(url.trim())}>
                Try again
              </button>
            </div>
          )}

          {status === 'done' && info && (
            <article className="vd-card vd-result">
              <div className="vd-thumb">
                {info.thumbnail ? (
                  <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <div className="vd-thumb-empty"><Svg name="film" size={32} /></div>
                )}
                {info.duration ? <span className="vd-duration">{formatDuration(info.duration)}</span> : null}
              </div>

              <div className="vd-result-body">
                <div className="vd-result-head">
                  <h2 title={info.title}>{info.title}</h2>
                  {info.uploader && <p>{info.uploader}</p>}
                </div>

                <div className="vd-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected={tab === 'video'}
                    disabled={!videos.length} onClick={() => setTab('video')}>
                    <Svg name="film" size={16} /> Video <span>{videos.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'audio'}
                    disabled={!audios.length} onClick={() => setTab('audio')}>
                    <Svg name="music" size={16} /> Audio <span>{audios.length}</span>
                  </button>
                </div>

                <ul className="vd-formats">
                  {shown.map((f) => {
                    const tag = f.kind === 'video' ? qualityTag(f.resolution) : null
                    const size = formatSize(f.size)
                    return (
                      <li key={f.id}>
                        <div className="vd-format-main">
                          <strong>{f.kind === 'video' ? f.resolution : `${f.abr ? Math.round(f.abr) + ' kbps' : 'Audio'}`}</strong>
                          {tag && <span className="vd-tag">{tag}</span>}
                        </div>
                        <span className="vd-format-meta">
                          {f.ext?.toUpperCase()}
                          {f.fps && f.fps > 30 ? ` · ${f.fps}fps` : ''}
                          {size ? ` · ${size}` : ''}
                        </span>
                        {isNative && progress?.formatId === f.id ? (
                          <button type="button" className="vd-dl is-preparing"
                            onClick={() => PluckReel.cancel({ id: progress.id })} aria-label="Cancel download">
                            <Svg name="x" size={16} /> Cancel
                          </button>
                        ) : (
                          <button type="button" className={`vd-dl${preparing === f.id ? ' is-preparing' : ''}`}
                            disabled={!!preparing && preparing !== f.id} onClick={() => startDownload(f)}>
                            {preparing === f.id ? <><Svg name="check" size={16} /> Starting…</> : <><Svg name="download" size={16} /> Download</>}
                          </button>
                        )}
                        {isNative && progress?.formatId === f.id && (
                          <div className="vd-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                            aria-valuenow={Math.round(progress.percent || 0)}>
                            <div className="vd-progress-bar" style={{ width: `${progress.merging ? 100 : progress.percent || 0}%` }} />
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {dlError ? (
                  <p className="vd-note is-error" role="alert">{dlError}</p>
                ) : isNative && progress ? (
                  <p className="vd-note">{progressText(progress)}</p>
                ) : isNative && saved ? (
                  <p className="vd-note is-success">
                    Saved to {saved.folder}.{' '}
                    <button type="button" className="vd-link-btn" onClick={() => PluckReel.openFile({ uri: saved.uri }).catch((e) => setDlError(nativeError(e)))}>
                      Open
                    </button>
                  </p>
                ) : preparing && (
                  <p className="vd-note">Preparing your file. The download will appear in your browser shortly.</p>
                )}
              </div>
            </article>
          )}
        </section>
      </main>

    </Page>
  )
}
