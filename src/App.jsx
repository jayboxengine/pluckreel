import AppLanding from './AppLanding'
import LegalPage from './LegalPage'
import VideoDownloader from './VideoDownloader'

// `npm run build:site` builds the public, server-less website: the home page offers the Android
// app instead of the paste-a-link downloader (which needs the FastAPI server).
const APP_SITE = import.meta.env.VITE_SITE_MODE === 'app'

// Tiny path router: the legal pages are plain links, so no router library is needed.
function App() {
  const path = window.location.pathname.replace(/\/+$/, '')
  if (path === '/terms') return <LegalPage doc="terms" />
  if (path === '/privacy') return <LegalPage doc="privacy" />
  return APP_SITE ? <AppLanding /> : <VideoDownloader />
}

export default App
