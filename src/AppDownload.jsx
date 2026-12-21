import { useEffect, useRef, useState } from 'react'
import { fetchAppRelease, RELEASES_PAGE } from './appRelease'
import './AppDownload.css'

const VARIANTS = [
  {
    key: '64',
    title: '64-bit',
    badge: 'Recommended',
    notes: [
      'For most Android phones from the last several years.',
      'Not sure which one you need? Start with this one.',
    ],
  },
  {
    key: '32',
    title: '32-bit',
    notes: [
      'For older phones, and entry-level phones that run a 32-bit version of Android.',
      'Use this if the 64-bit version says “App not installed” or “not compatible”.',
    ],
  },
]

function formatCount(n) {
  if (n == null) return null
  return `${n.toLocaleString('en')} download${n === 1 ? '' : 's'}`
}

function formatSize(bytes) {
  return bytes ? `${Math.round(bytes / 1024 ** 2)} MB` : null
}

const PhoneIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <path d="M11 18h2" />
  </svg>
)

const DownloadIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14" />
  </svg>
)

export default function AppDownload() {
  const [release, setRelease] = useState(null)
  const [failed, setFailed] = useState(false)
  // Downloads started from this page since the counts were fetched (GitHub's counts lag a little).
  const [extra, setExtra] = useState({ 64: 0, 32: 0 })
  const dialogRef = useRef(null)

  useEffect(() => {
    let alive = true
    fetchAppRelease()
      .then((r) => alive && (r ? setRelease(r) : setFailed(true)))
      .catch(() => alive && setFailed(true))
    return () => { alive = false }
  }, [])

  const open = () => {
    dialogRef.current?.showModal()
    // Refresh the counts when someone is actually looking at them.
    fetchAppRelease({ fresh: true }).then((r) => r && (setRelease(r), setExtra({ 64: 0, 32: 0 }))).catch(() => {})
  }
  const close = () => dialogRef.current?.close()

  const total = release ? release.total + extra[64] + extra[32] : null

  return (
    <div className="ad-wrap">
      <button type="button" className="ad-cta" onClick={open}>
        <PhoneIcon /> Get the Android app
      </button>
      <p className="ad-total">
        {total != null ? <>Free · {formatCount(total)}</> : failed ? 'Free · Android 8 or newer' : '\u00a0'}
      </p>

      <dialog ref={dialogRef} className="ad-dialog" aria-labelledby="ad-title"
        onClick={(e) => e.target === dialogRef.current && close()}>
        <div className="ad-sheet">
          <div className="ad-head">
            <div>
              <h2 id="ad-title">Get PluckReel for Android</h2>
              <p>{release?.version ? `Version ${release.version} · ` : ''}Free, no ads, no sign-up</p>
            </div>
            <button type="button" className="ad-close" onClick={close} aria-label="Close">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>

          <ul className="ad-options">
            {VARIANTS.map((v) => {
              const asset = release?.variants?.[v.key]
              const count = asset ? asset.count + extra[v.key] : null
              return (
                <li key={v.key} className={v.badge ? 'is-recommended' : ''}>
                  <div className="ad-option-head">
                    <h3>{v.title}</h3>
                    {v.badge && <span className="ad-badge">{v.badge}</span>}
                  </div>
                  <ul className="ad-notes">
                    {v.notes.map((n) => <li key={n}>{n}</li>)}
                  </ul>
                  <div className="ad-action">
                    <a className={`ad-dl${v.badge ? ' is-primary' : ''}`}
                      href={asset?.url || RELEASES_PAGE}
                      {...(asset ? { download: '' } : { target: '_blank', rel: 'noopener noreferrer' })}
                      onClick={() => asset && setExtra((e) => ({ ...e, [v.key]: e[v.key] + 1 }))}>
                      <DownloadIcon /> Download {v.title}
                      {asset?.size ? <span className="ad-size">{formatSize(asset.size)}</span> : null}
                    </a>
                    <span className="ad-count">{count != null ? formatCount(count) : '\u00a0'}</span>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="ad-help">
            <p><strong>Installing:</strong> open the downloaded file. The app isn&apos;t on the Play Store, so your
              phone will ask you to allow installs from your browser or file manager. That&apos;s expected; allow it
              for that app, then tap Install.</p>
            <p>Both versions need Android 8 or newer.</p>
          </div>
        </div>
      </dialog>
    </div>
  )
}
