package com.jayboxengine.pluckreel

import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import androidx.core.content.FileProvider
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

/**
 * Runs yt-dlp (with ffmpeg and the QuickJS runtime bundled by youtubedl-android) on the phone.
 * It is the on-device stand-in for the FastAPI server: getInfo mirrors /api/info and returns the
 * same JSON shape, and download saves the file to Downloads/PluckReel instead of streaming it.
 */
@CapacitorPlugin(name = "PluckReel")
class PluckReelPlugin : Plugin() {

    private val pool = Executors.newCachedThreadPool()
    private val ready = CountDownLatch(1)
    @Volatile private var initError: String? = null
    // Updating replaces the yt-dlp file, so it must not happen while yt-dlp is running.
    private val ytdlpLock = ReentrantReadWriteLock()
    @Volatile private var pendingSharedUrl: String? = null
    private val activeDownloads = java.util.concurrent.atomic.AtomicInteger(0)

    override fun load() {
        pendingSharedUrl = extractUrl(activity?.intent)
        pool.execute {
            try {
                YoutubeDL.getInstance().init(context)
                FFmpeg.getInstance().init(context)
            } catch (e: Exception) {
                initError = e.message ?: e.toString()
                Log.e(TAG, "init failed", e)
            } finally {
                ready.countDown()
            }
            if (initError == null) updateYtDlpIfDue()
        }
    }

    // ---- yt-dlp updates: sites change often, so check once a day (the bundled copy is old).

    private fun updateYtDlpIfDue(force: Boolean = false): String {
        val prefs = context.getSharedPreferences("pluckreel", Context.MODE_PRIVATE)
        val last = prefs.getLong("lastUpdateCheck", 0)
        if (!force && System.currentTimeMillis() - last < TimeUnit.HOURS.toMillis(20)) return "skipped"
        return try {
            val status = updateYtDlp()
            prefs.edit().putLong("lastUpdateCheck", System.currentTimeMillis()).apply()
            Log.i(TAG, "yt-dlp update: $status, now ${YoutubeDL.getInstance().versionName(context)}")
            status
        } catch (e: Exception) {
            Log.w(TAG, "yt-dlp update failed", e)
            "failed: ${e.message}"
        }
    }

    /**
     * Our own version of the library's updater: same file location and version keys, but with
     * timeouts and retries suited to slow mobile connections (the library gives up after 5 s), and
     * the new yt-dlp is test-run before it replaces the old one.
     */
    private fun updateYtDlp(): String {
        val release = JSONObject(String(httpGet(RELEASE_API, 1_000_000), Charsets.UTF_8))
        val tag = release.getString("tag_name")
        val ydlPrefs = context.getSharedPreferences("youtubedl-android", Context.MODE_PRIVATE)
        if (ydlPrefs.getString("dlpVersion", null) == tag) return "ALREADY_UP_TO_DATE"
        val assets = release.getJSONArray("assets")
        val assetUrl = (0 until assets.length()).map { assets.getJSONObject(it) }
            .firstOrNull { it.optString("name") == "yt-dlp" }?.optString("browser_download_url")
            ?: throw IllegalStateException("No yt-dlp file in release $tag")
        val data = httpGet(assetUrl, 50_000_000)
        // The release file is a Python zip app starting with a "#!" line.
        if (data.size < 1_000_000 || data[0] != '#'.code.toByte() || data[1] != '!'.code.toByte()) {
            throw IllegalStateException("Downloaded yt-dlp looks wrong (${data.size} bytes)")
        }
        val dir = File(context.noBackupFilesDir, "youtubedl-android/yt-dlp")
        val bin = File(dir, "yt-dlp")
        val backup = File(dir, "yt-dlp.old")
        ytdlpLock.write {
            dir.mkdirs()
            val tmp = File(dir, "yt-dlp.new").apply { writeBytes(data) }
            bin.renameTo(backup.also { it.delete() })
            if (!tmp.renameTo(bin)) throw IllegalStateException("Couldn't install the new yt-dlp")
            val works = runCatching {
                YoutubeDL.getInstance().execute(YoutubeDLRequest(emptyList<String>()).apply { addOption("--version") })
                    .out.trim().isNotEmpty()
            }.getOrDefault(false)
            if (!works) {
                bin.delete()
                backup.renameTo(bin)
                throw IllegalStateException("The new yt-dlp ($tag) didn't run; kept the old one")
            }
            backup.delete()
        }
        ydlPrefs.edit().putString("dlpVersion", tag).putString("dlpVersionName", release.optString("name", tag)).apply()
        return "DONE"
    }

    private fun httpGet(url: String, maxBytes: Int): ByteArray {
        var last: Exception? = null
        repeat(3) { attempt ->
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 30_000
                    readTimeout = 60_000
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", "PluckReel-Android")
                    setRequestProperty("Accept", "application/vnd.github+json, */*")
                }
                try {
                    if (conn.responseCode !in 200..299) throw java.io.IOException("HTTP ${conn.responseCode} for $url")
                    val bytes = conn.inputStream.use { it.readNBytesCompat(maxBytes + 1) }
                    if (bytes.size > maxBytes) throw java.io.IOException("Response too large: $url")
                    return bytes
                } finally {
                    conn.disconnect()
                }
            } catch (e: Exception) {
                last = e
                Log.w(TAG, "GET $url failed (attempt ${attempt + 1}): ${e.message}")
                Thread.sleep(2_000L * (attempt + 1))
            }
        }
        throw last ?: java.io.IOException("GET $url failed")
    }

    private fun awaitReady() {
        if (!ready.await(120, TimeUnit.SECONDS)) throw IllegalStateException("The downloader is still starting. Please try again.")
        initError?.let { throw IllegalStateException("The downloader failed to start: $it") }
    }

    private fun baseRequest(url: String) = YoutubeDLRequest(url).apply {
        addOption("--no-playlist")
        addOption("--socket-timeout", "20")
        // Keeps YouTube's player data between runs (faster lookups); the library disables caching otherwise.
        addOption("--cache-dir", File(context.filesDir, "yt-dlp-cache").absolutePath)
    }

    @PluginMethod
    fun status(call: PluginCall) {
        pool.execute {
            val ret = JSObject()
            ret.put("ready", ready.count == 0L && initError == null)
            ret.put("error", initError)
            ret.put("ytdlpVersion", runCatching { YoutubeDL.getInstance().versionName(context) }.getOrNull())
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun updateYtDlp(call: PluginCall) {
        pool.execute {
            try {
                awaitReady()
                val ret = JSObject()
                ret.put("result", updateYtDlpIfDue(force = true))
                ret.put("ytdlpVersion", YoutubeDL.getInstance().versionName(context))
                call.resolve(ret)
            } catch (e: Exception) {
                call.reject(e.message)
            }
        }
    }

    // ---- Video info (same shape as the server's /api/info)

    @PluginMethod
    fun getInfo(call: PluginCall) {
        val url = call.getString("url")?.trim()
        if (url.isNullOrEmpty()) return call.reject("Unsupported or missing URL")
        pool.execute {
            try {
                awaitReady()
                val out = ytdlpLock.read {
                    val req = baseRequest(url)
                    req.addOption("--dump-single-json")
                    req.addOption("--no-warnings")
                    YoutubeDL.getInstance().execute(req).out
                }
                call.resolve(buildInfo(JSONObject(out)))
            } catch (e: Exception) {
                Log.w(TAG, "getInfo failed for $url", e)
                call.reject(cleanError(e))
            }
        }
    }

    private fun buildInfo(root: JSONObject): JSObject {
        var info = root
        if (info.optString("_type") == "playlist") {
            val entries = info.optJSONArray("entries") ?: JSONArray()
            info = (0 until entries.length()).mapNotNull { entries.optJSONObject(it) }.firstOrNull()
                ?: throw IllegalStateException("No videos found at that URL")
        }
        val raw = info.optJSONArray("formats")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } }
            ?: listOf(info)

        val audio = raw.filter { has(it, "acodec") && !has(it, "vcodec") }
        val bestAudio = audio.maxWithOrNull(compareBy<JSONObject>({ it.optString("ext") == "m4a" }, { it.optDouble("abr", 0.0).orZero() }))
        val mergeAudio = audio.maxWithOrNull(compareBy<JSONObject>({ it.optString("acodec").startsWith("mp4a") }, { it.optDouble("abr", 0.0).orZero() }))

        // One option per resolution: progressive (video+audio) formats download as-is, otherwise the
        // best video-only stream at that height is merged with audio. Same ranking as the server.
        data class Pick(val rank: List<Comparable<*>>, val f: JSONObject, val progressive: Boolean)
        val byHeight = java.util.TreeMap<Int, Pick>(compareByDescending<Int> { it })
        for (f in raw) {
            val h = f.optInt("height", 0)
            if (!has(f, "vcodec") || h <= 0) continue
            val progressive = has(f, "acodec")
            if (!progressive && mergeAudio == null) continue
            val rank = listOf(progressive, f.optString("vcodec").startsWith("avc1"),
                f.optString("protocol") == "https", f.optDouble("tbr", 0.0).orZero())
            val cur = byHeight[h]
            if (cur == null || compareRank(rank, cur.rank) > 0) byHeight[h] = Pick(rank, f, progressive)
        }

        val formats = JSArray()
        for ((h, pick) in byHeight) {
            val f = pick.f
            val size = sizeOf(f) + if (pick.progressive) 0 else sizeOf(mergeAudio)
            formats.put(JSObject().apply {
                put("id", if (pick.progressive) "p-${f.optString("format_id")}" else "m-$h")
                put("kind", "video")
                put("resolution", "${h}p")
                if (!f.isNull("fps") && f.has("fps")) put("fps", f.optDouble("fps"))
                put("ext", if (pick.progressive) f.optString("ext", "mp4") else "mp4")
                if (size > 0) put("size", size)
            })
        }
        bestAudio?.let { a ->
            formats.put(JSObject().apply {
                put("id", "a-${a.optString("format_id")}")
                put("kind", "audio")
                if (a.has("abr") && !a.isNull("abr")) put("abr", a.optDouble("abr"))
                put("ext", a.optString("ext", "m4a"))
                if (sizeOf(a) > 0) put("size", sizeOf(a))
            })
        }
        if (formats.length() == 0) throw IllegalStateException("No downloadable formats found for this video")

        return JSObject().apply {
            put("title", cleanTitle(info.optString("title")))
            put("thumbnail", fetchThumbnail(pickThumbnail(info)))
            if (info.has("duration") && !info.isNull("duration")) put("duration", info.optDouble("duration"))
            if (info.has("uploader") && !info.isNull("uploader")) put("uploader", info.optString("uploader"))
            put("formats", formats)
        }
    }

    // ---- Downloads

    @PluginMethod
    fun download(call: PluginCall) {
        val url = call.getString("url")?.trim()
        val option = call.getString("option") ?: ""
        val id = call.getString("id") ?: option
        val title = call.getString("title") ?: "video"
        val m = OPTION_RE.matchEntire(option)
        if (url.isNullOrEmpty() || m == null) return call.reject("Invalid download request")
        call.setKeepAlive(true)
        requestNotificationPermission()
        if (activeDownloads.getAndIncrement() == 0) DownloadService.start(context, shortTitle(title))
        pool.execute {
            val workDir = File(context.cacheDir, "downloads/${System.nanoTime()}").apply { mkdirs() }
            var notifyText: Pair<String, String>? = null
            try {
                awaitReady()
                val req = baseRequest(url)
                req.addOption("--no-mtime")
                req.addOption("--newline")
                req.addOption("-o", File(workDir, "media.%(ext)s").absolutePath)
                val height = m.groupValues[3]
                if (height.isNotEmpty()) {
                    // Prefer H.264 + AAC (plays everywhere); otherwise whatever the site has
                    // (Instagram and YouTube's top resolutions are often VP9 or AV1 only).
                    val h = height
                    req.addOption("-f", "bv*[height=$h][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height=$h][vcodec^=avc1]+ba" +
                            "/bv*[height=$h]+ba[acodec^=mp4a]/bv*[height=$h]+ba/b[height=$h]")
                    req.addOption("--merge-output-format", "mp4")
                } else {
                    req.addOption("-f", m.groupValues[2])
                }
                var stage = 0
                var lastSent = 0L
                ytdlpLock.read {
                    YoutubeDL.getInstance().execute(req, id) { progress, eta, line ->
                        if (line.startsWith("[download] Destination:")) stage++
                        val merging = line.startsWith("[Merger]") || line.startsWith("[VideoConvertor]") ||
                                line.startsWith("[FixupM3u8]")
                        val now = System.currentTimeMillis()
                        if (merging || now - lastSent > 250) {
                            lastSent = now
                            DownloadService.update(context,
                                if (merging) "Combining video and audio…" else "${shortTitle(title)} · ${progress.toInt()}%",
                                if (merging) -1 else progress.toInt())
                            notifyListeners("progress", JSObject().apply {
                                put("id", id)
                                put("percent", progress.toDouble())
                                put("eta", eta)
                                put("part", stage)
                                put("merging", merging)
                            })
                        }
                    }
                }
                val file = workDir.listFiles()
                    ?.filter { it.isFile && !it.name.endsWith(".part") && !it.name.endsWith(".ytdl") }
                    ?.maxByOrNull { it.length() }
                    ?: throw IllegalStateException("The download finished but no file was produced")
                val name = safeFilename(title, file.extension)
                val uri = saveToDownloads(file, name, call.getString("kind") == "audio")
                call.resolve(JSObject().apply {
                    put("name", name)
                    put("uri", uri.toString())
                    put("folder", "Download/$FOLDER")
                })
                notifyText = "Download complete" to name
            } catch (e: YoutubeDL.CanceledException) {
                call.reject("Download cancelled", "CANCELLED")
            } catch (e: Exception) {
                Log.w(TAG, "download failed for $url ($option)", e)
                val msg = cleanError(e)
                call.reject(msg)
                notifyText = "Download failed" to msg
            } finally {
                workDir.deleteRecursively()
                call.setKeepAlive(false)
                if (activeDownloads.decrementAndGet() == 0) DownloadService.stop(context)
                // Only notify if the user has left the app; in the app the page shows the result.
                val inApp = runCatching { bridge.app.isActive }.getOrDefault(true)
                notifyText?.let { (t, text) -> if (!inApp) DownloadService.finished(context, t, text) }
            }
        }
    }

    private fun shortTitle(title: String) = if (title.length > 40) title.take(39).trimEnd() + "…" else title

    /** Android 13+: ask once so the download notification is visible (downloads work either way). */
    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return
        val perm = android.Manifest.permission.POST_NOTIFICATIONS
        if (androidx.core.content.ContextCompat.checkSelfPermission(context, perm) == android.content.pm.PackageManager.PERMISSION_GRANTED) return
        val prefs = context.getSharedPreferences("pluckreel", Context.MODE_PRIVATE)
        if (prefs.getBoolean("askedNotifications", false)) return
        prefs.edit().putBoolean("askedNotifications", true).apply()
        activity?.runOnUiThread { androidx.core.app.ActivityCompat.requestPermissions(activity, arrayOf(perm), 7001) }
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        val id = call.getString("id") ?: return call.reject("Missing id")
        val ret = JSObject()
        ret.put("cancelled", YoutubeDL.getInstance().destroyProcessById(id))
        call.resolve(ret)
    }

    private fun saveToDownloads(src: File, name: String, audio: Boolean): Uri {
        val mime = mimeFor(src.extension, audio)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val resolver = context.contentResolver
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, name)
                put(MediaStore.Downloads.MIME_TYPE, mime)
                put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/$FOLDER")
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: throw IllegalStateException("Couldn't create the file in Downloads")
            try {
                resolver.openOutputStream(uri)!!.use { out -> src.inputStream().use { it.copyTo(out) } }
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } catch (e: Exception) {
                resolver.delete(uri, null, null)
                throw e
            }
            return uri
        }
        // Android 8/9: app-specific storage (no permission needed), shared through the FileProvider.
        val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), FOLDER).apply { mkdirs() }
        var dest = File(dir, name)
        var n = 1
        while (dest.exists()) dest = File(dir, "${name.substringBeforeLast('.')} (${n++}).${src.extension}")
        src.copyTo(dest)
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", dest)
    }

    @PluginMethod
    fun openFile(call: PluginCall) {
        val uri = call.getString("uri")?.let { Uri.parse(it) } ?: return call.reject("Missing uri")
        val mime = context.contentResolver.getType(uri) ?: "video/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(Intent.createChooser(intent, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            call.resolve()
        } catch (e: Exception) {
            call.reject("No app found to open this file")
        }
    }

    // ---- Clipboard and "Share to PluckReel"

    @PluginMethod
    fun readClipboard(call: PluginCall) {
        activity.runOnUiThread {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val text = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString()
            call.resolve(JSObject().apply { put("text", text ?: "") })
        }
    }

    @PluginMethod
    fun getSharedUrl(call: PluginCall) {
        val url = pendingSharedUrl
        pendingSharedUrl = null
        call.resolve(JSObject().apply { put("url", url ?: "") })
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        val url = extractUrl(intent) ?: return
        if (hasListeners("sharedUrl")) notifyListeners("sharedUrl", JSObject().apply { put("url", url) })
        else pendingSharedUrl = url
    }

    private fun extractUrl(intent: Intent?): String? {
        if (intent?.action != Intent.ACTION_SEND) return null
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return null
        return URL_RE.find(text)?.value
    }

    // ---- Helpers (ports of the server's helpers)

    private fun has(f: JSONObject, key: String): Boolean {
        if (!f.has(key) || f.isNull(key)) return false
        val v = f.optString(key)
        return v.isNotEmpty() && v != "none"
    }

    private fun sizeOf(f: JSONObject?): Long {
        if (f == null) return 0
        for (k in listOf("filesize", "filesize_approx")) {
            if (f.has(k) && !f.isNull(k)) {
                val v = f.optDouble(k, 0.0)
                if (v > 0) return v.toLong()
            }
        }
        return 0
    }

    private fun Double.orZero() = if (isNaN()) 0.0 else this

    @Suppress("UNCHECKED_CAST")
    private fun compareRank(a: List<Comparable<*>>, b: List<Comparable<*>>): Int {
        for (i in a.indices) {
            val c = (a[i] as Comparable<Any>).compareTo(b[i] as Any)
            if (c != 0) return c
        }
        return 0
    }

    private fun pickThumbnail(info: JSONObject): String? {
        val arr = info.optJSONArray("thumbnails") ?: JSONArray()
        val thumbs = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
            .filter { it.optString("url").startsWith("https://") }
        val sized = thumbs.filter { it.optInt("width", 0) > 0 }
        if (sized.isNotEmpty()) return sized.minByOrNull { kotlin.math.abs(it.optInt("width") - 480) }!!.optString("url")
        val t = info.optString("thumbnail")
        return if (t.startsWith("https://")) t else thumbs.lastOrNull()?.optString("url")
    }

    /** Inline the thumbnail as a data URL (some sites refuse images requested from a WebView). */
    private fun fetchThumbnail(url: String?): String? {
        if (url == null) return null
        return try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 10_000
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")
            }
            conn.inputStream.use { input ->
                val type = (conn.contentType ?: "").substringBefore(';').trim()
                val data = input.readNBytesCompat(THUMB_MAX_BYTES + 1)
                if (!type.startsWith("image/") || data.size > THUMB_MAX_BYTES) null
                else "data:$type;base64," + Base64.encodeToString(data, Base64.NO_WRAP)
            }
        } catch (e: Exception) {
            null
        }
    }

    private fun java.io.InputStream.readNBytesCompat(limit: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(16 * 1024)
        while (out.size() < limit) {
            val n = read(buf, 0, minOf(buf.size, limit - out.size()))
            if (n < 0) break
            out.write(buf, 0, n)
        }
        return out.toByteArray()
    }

    private fun cleanTitle(title: String?): String =
        ENGAGEMENT_PREFIX.replace(title ?: "", "").trim().ifEmpty { "video" }

    private fun safeFilename(name: String, ext: String): String {
        val n = name.replace(Regex("[\\\\/:*?\"<>|\\r\\n\\t]+"), "").trim().ifEmpty { "video" }.take(120)
        val e = ext.replace(Regex("[^\\w]"), "").ifEmpty { "mp4" }
        return "$n.$e"
    }

    private fun mimeFor(ext: String, audio: Boolean): String = when (ext.lowercase()) {
        "mp4" -> if (audio) "audio/mp4" else "video/mp4"
        "m4a" -> "audio/mp4"
        "webm" -> if (audio) "audio/webm" else "video/webm"
        "mp3" -> "audio/mpeg"
        "opus", "ogg" -> "audio/ogg"
        "mkv" -> "video/x-matroska"
        "mov" -> "video/quicktime"
        else -> if (audio) "audio/*" else "video/*"
    }

    /** yt-dlp's stderr → the last "ERROR:" line, without the prefix (the page strips "[site] id:"). */
    private fun cleanError(e: Exception): String {
        val msg = e.message ?: return "Something went wrong."
        val err = msg.lines().lastOrNull { it.startsWith("ERROR:") }?.removePrefix("ERROR:")?.trim()
        return (err ?: msg.lines().lastOrNull { it.isNotBlank() } ?: msg).take(500)
    }

    companion object {
        private const val TAG = "PluckReel"
        private const val FOLDER = "PluckReel"
        private const val THUMB_MAX_BYTES = 1_500_000
        private const val RELEASE_API = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest"
        private val OPTION_RE = Regex("^(p|a)-([\\w-]+)$|^m-(\\d{2,4})$")
        private val URL_RE = Regex("https?://\\S+")
        // Facebook titles start with engagement counts: "43 reactions · 12 shares | Actual text".
        private val ENGAGEMENT_PREFIX = Regex(
            "^\\s*(?:[\\d.,]+\\s*[KkMm]?\\s+(?:reactions?|shares?|comments?|views?|likes?)\\s*[·•,]?\\s*)+\\|\\s*")
    }
}
