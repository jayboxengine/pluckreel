package com.jayboxengine.pluckreel

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps the app alive while downloads run, so switching apps or locking the screen doesn't stop
 * them, and shows their progress in a notification. Started by PluckReelPlugin when a download
 * begins and stopped when the last one ends.
 */
class DownloadService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannel(this)
        // Keep the CPU (and so the network transfer) running with the screen off.
        wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PluckReel:download")
            .apply { setReferenceCounted(false); acquire(2 * 60 * 60 * 1000L) }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = build(this, intent?.getStringExtra(EXTRA_TEXT) ?: "Preparing download…",
            intent?.getIntExtra(EXTRA_PERCENT, -1) ?: -1)
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        wakeLock?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    // Android may stop dataSync services after their daily time limit; downloads then just stop.
    override fun onTimeout(startId: Int, fgsType: Int) {
        stopSelf()
    }

    companion object {
        private const val CHANNEL_ID = "downloads"
        private const val DONE_CHANNEL_ID = "downloads_done"
        private const val NOTIFICATION_ID = 1
        private const val EXTRA_TEXT = "text"
        private const val EXTRA_PERCENT = "percent"
        @Volatile private var running = false

        fun start(context: Context, text: String) {
            running = true
            val intent = Intent(context, DownloadService::class.java).putExtra(EXTRA_TEXT, text)
            ContextCompat.startForegroundService(context, intent)
        }

        /** Updates the ongoing notification (only while the service is running). */
        fun update(context: Context, text: String, percent: Int) {
            if (!running) return
            nm(context).notify(NOTIFICATION_ID, build(context, text, percent))
        }

        fun stop(context: Context) {
            running = false
            context.stopService(Intent(context, DownloadService::class.java))
        }

        /** A separate, dismissible notification when a download finishes or fails. */
        fun finished(context: Context, title: String, text: String) {
            ensureChannel(context)
            val n = NotificationCompat.Builder(context, DONE_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(openApp(context))
                .setAutoCancel(true)
                .build()
            nm(context).notify((System.currentTimeMillis() % 100000).toInt() + 10, n)
        }

        private fun build(context: Context, text: String, percent: Int): Notification =
            NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle("PluckReel is downloading")
                .setContentText(text)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setSilent(true)
                .setProgress(100, percent.coerceIn(0, 100), percent < 0)
                .setContentIntent(openApp(context))
                .build()

        private fun openApp(context: Context): PendingIntent = PendingIntent.getActivity(
            context, 0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        private fun nm(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        private fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val nm = nm(context)
            nm.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Downloads in progress", NotificationManager.IMPORTANCE_LOW))
            nm.createNotificationChannel(NotificationChannel(DONE_CHANNEL_ID, "Finished downloads", NotificationManager.IMPORTANCE_DEFAULT))
        }
    }
}
