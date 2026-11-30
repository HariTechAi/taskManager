package com.homeserver.taskalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

class AlarmService : Service() {
  private var mediaPlayer: MediaPlayer? = null
  private var fallbackRingtone: Ringtone? = null
  private var vibrator: Vibrator? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private val handler = Handler(Looper.getMainLooper())
  private val autoStopRunnable = Runnable { stopAlarmAndSelf() }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_DISMISS) {
      stopAlarmAndSelf()
      return START_NOT_STICKY
    }

    val title = intent?.getStringExtra(AlarmReceiver.EXTRA_TITLE) ?: "Task Reminder"
    val timeText = intent?.getStringExtra(AlarmReceiver.EXTRA_TIME_TEXT) ?: ""

    ensureNotificationChannel()
    val notification = buildAlarmNotification(title, timeText)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    acquireWakeLock()
    startRinging()
    startVibrating()
    scheduleAutoStop()
    launchAlarmScreen(title, timeText)

    return START_NOT_STICKY
  }

  override fun onDestroy() {
    cleanupResources()
    super.onDestroy()
  }

  private fun stopAlarmAndSelf() {
    cleanupResources()
    sendBroadcast(
      Intent(ACTION_CLOSE_ACTIVITY).apply {
        setPackage(packageName)
      }
    )
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun cleanupResources() {
    handler.removeCallbacks(autoStopRunnable)

    try {
      mediaPlayer?.let {
        if (it.isPlaying) it.stop()
        it.release()
      }
    } catch (_: Exception) {
    } finally {
      mediaPlayer = null
    }

    try {
      fallbackRingtone?.stop()
    } catch (_: Exception) {
    } finally {
      fallbackRingtone = null
    }

    try {
      vibrator?.cancel()
    } catch (_: Exception) {
    } finally {
      vibrator = null
    }

    try {
      wakeLock?.let {
        if (it.isHeld) it.release()
      }
    } catch (_: Exception) {
    } finally {
      wakeLock = null
    }
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TaskManager:AlarmWakeLock").apply {
      acquire(TEN_MINUTES_MS)
    }
  }

  private fun scheduleAutoStop() {
    handler.removeCallbacks(autoStopRunnable)
    handler.postDelayed(autoStopRunnable, TEN_MINUTES_MS)
  }

  private fun startRinging() {
    if (mediaPlayer?.isPlaying == true || fallbackRingtone?.isPlaying == true) return

    val candidateUris = listOfNotNull(
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    )

    val alarmAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    for (uri in candidateUris) {
      if (tryStartMediaPlayer(uri, alarmAttributes)) {
        return
      }
    }

    // Fallback to Ringtone API if MediaPlayer fails on an OEM URI
    for (uri in candidateUris) {
      try {
        val ringtone = RingtoneManager.getRingtone(applicationContext, uri)
        if (ringtone != null) {
          ringtone.audioAttributes = alarmAttributes
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            ringtone.isLooping = true
          }
          ringtone.play()
          fallbackRingtone = ringtone
          return
        }
      } catch (_: Exception) {
      }
    }
  }

  private fun tryStartMediaPlayer(uri: Uri, attributes: AudioAttributes): Boolean {
    return try {
      val player = MediaPlayer().apply {
        setAudioAttributes(attributes)
        setDataSource(applicationContext, uri)
        isLooping = true
        prepare()
        start()
      }
      mediaPlayer = player
      true
    } catch (_: Exception) {
      false
    }
  }

  @Suppress("DEPRECATION")
  private fun startVibrating() {
    val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val manager = getSystemService(VibratorManager::class.java)
      manager?.defaultVibrator
    } else {
      getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }

    if (vib == null || !vib.hasVibrator()) return
    vibrator = vib

    val pattern = longArrayOf(0, 800, 500)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      vib.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs)
    } else {
      vib.vibrate(pattern, 0)
    }
  }

  private fun launchAlarmScreen(title: String, timeText: String) {
    try {
      val activityIntent = Intent(this, AlarmActivity::class.java).apply {
        addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or
            Intent.FLAG_ACTIVITY_CLEAR_TOP or
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        )
        putExtra(AlarmReceiver.EXTRA_TITLE, title)
        putExtra(AlarmReceiver.EXTRA_TIME_TEXT, timeText)
      }
      startActivity(activityIntent)
    } catch (_: Exception) {
    }
  }

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_ID) != null) return

    val channel = NotificationChannel(
      CHANNEL_ID,
      "Ringing Task Alarms",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Loud ringing alarms for scheduled tasks"
      setBypassDnd(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      // Sound is played in a continuous loop by AlarmService using USAGE_ALARM
      setSound(null, null)
      enableVibration(false)
    }
    nm.createNotificationChannel(channel)
  }

  private fun buildAlarmNotification(title: String, timeText: String): Notification {
    val fullScreenIntent = Intent(this, AlarmActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      putExtra(AlarmReceiver.EXTRA_TITLE, title)
      putExtra(AlarmReceiver.EXTRA_TIME_TEXT, timeText)
    }
    val fullScreenPi = PendingIntent.getActivity(
      this,
      1,
      fullScreenIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val dismissIntent = Intent(this, AlarmService::class.java).apply {
      action = ACTION_DISMISS
    }
    val dismissPi = PendingIntent.getService(
      this,
      2,
      dismissIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val smallIcon = if (applicationInfo.icon != 0) applicationInfo.icon else android.R.drawable.ic_lock_idle_alarm
    val contentLine = if (timeText.isNotEmpty()) "$title · $timeText" else title

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this).setPriority(Notification.PRIORITY_MAX)
    }

    val dismissAction = Notification.Action.Builder(
      Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
      "Dismiss Alarm",
      dismissPi
    ).build()

    return builder
      .setSmallIcon(smallIcon)
      .setContentTitle("Task Alarm Ringing")
      .setContentText(contentLine)
      .setCategory(Notification.CATEGORY_ALARM)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setContentIntent(fullScreenPi)
      .setFullScreenIntent(fullScreenPi, true)
      .addAction(dismissAction)
      .build()
  }

  companion object {
    const val CHANNEL_ID = "task_alarm_ringing_v1"
    const val NOTIFICATION_ID = 4201
    const val ACTION_START = "com.homeserver.taskalarm.ACTION_START"
    const val ACTION_DISMISS = "com.homeserver.taskalarm.ACTION_DISMISS"
    const val ACTION_CLOSE_ACTIVITY = "com.homeserver.taskalarm.ACTION_CLOSE_ACTIVITY"
    private const val TEN_MINUTES_MS = 10 * 60 * 1000L
  }
}
