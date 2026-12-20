// In the Android app the page talks to the on-device downloader (android/.../PluckReelPlugin.kt)
// instead of the FastAPI server. In a browser, isNative is false and the server is used as before.
import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
export const PluckReel = registerPlugin('PluckReel')

// Native errors arrive as plain messages; strip yt-dlp's "[site] id:" prefix like the web version.
export function nativeError(err) {
  return (err?.message || String(err) || 'Something went wrong.').replace(/^\[[^\]]+\]\s*[^:\s]+:\s*/, '')
}
