import AppDownload from './AppDownload'
import { Page } from './Layout'
import { PLATFORMS } from './platforms'
import './VideoDownloader.css'
import './AppLanding.css'

// The public website (built with `npm run build:site`): a static page with no server, so instead of
// the paste-a-link downloader it offers the Android app, which downloads on the phone itself.

const FEATURES = [
  {
    title: 'Share straight to PluckReel',
    text: 'In Instagram, TikTok, YouTube, Facebook or X, tap Share and pick PluckReel. The video loads by itself.',
    icon: <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13" />,
  },
  {
    title: 'Every quality, or just the audio',
    text: 'Choose from 144p up to 4K where the video has it, or save the sound only.',
    icon: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 9l5 3-5 3z" /></>,
  },
  {
    title: 'Keeps going in the background',
    text: 'Lock your screen or switch apps. Progress shows in the notification bar.',
    icon: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  },
  {
    title: 'Saved to your phone',
    text: 'Files go to your Downloads folder, ready to watch, share or post.',
    icon: <path d="M12 3v12m0 0 5-5m-5 5-5-5M5 21h14" />,
  },
  {
    title: 'No ads, no sign-up',
    text: 'No accounts, no tracking, no pop-ups. The app talks to the video sites directly, not to us.',
    icon: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />,
  },
  {
    title: 'Updates its own engine',
    text: 'Sites change often. PluckReel updates its download engine by itself so it keeps working.',
    icon: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  },
]

const STEPS = [
  'Tap “Get the Android app” and choose your version (64-bit fits most phones).',
  'Open the downloaded file. Your phone will ask to allow installs from your browser; allow it.',
  'Tap Install, open PluckReel, and paste or share your first link.',
]

function Icon({ children }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
  )
}

export default function AppLanding() {
  return (
    <Page>
      <main className="vd-main al-main">
        <section className="vd-hero">
          <span className="vd-eyebrow">Free Android app · No ads · No sign-up</span>
          <h1>
            Download videos from <span className="vd-grad">anywhere</span>, right on your phone
          </h1>
          <p className="vd-lead">
            Paste a link or share it to PluckReel, pick a quality, and it&apos;s saved to your phone. No website in
            between.
          </p>

          <AppDownload />

          <p className="vd-hint">Works with</p>
          <ul className="vd-chips">
            {PLATFORMS.map((p) => (
              <li key={p.name}>
                <span className="vd-dot" style={{ background: p.color }} />
                {p.name}
              </li>
            ))}
          </ul>
        </section>

        <section className="al-section" aria-labelledby="al-features">
          <h2 id="al-features">What it does</h2>
          <ul className="al-features">
            {FEATURES.map((f) => (
              <li key={f.title} className="vd-card">
                <span className="al-icon"><Icon>{f.icon}</Icon></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="al-section" aria-labelledby="al-install">
          <h2 id="al-install">Install in a minute</h2>
          <ol className="al-steps vd-card">
            {STEPS.map((s, i) => (
              <li key={s}><span className="al-step-num">{i + 1}</span><span>{s}</span></li>
            ))}
          </ol>
          <p className="al-note">Needs Android 8 or newer. PluckReel isn&apos;t on the Play Store, which is why your
            phone asks before installing. The app is open source, so anyone can check what it does.</p>
        </section>
      </main>
    </Page>
  )
}
