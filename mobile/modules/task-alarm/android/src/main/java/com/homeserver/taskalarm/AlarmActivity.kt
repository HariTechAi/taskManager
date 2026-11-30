package com.homeserver.taskalarm

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class AlarmActivity : Activity() {
  private lateinit var titleView: TextView
  private lateinit var timeView: TextView

  private val closeReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      finish()
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

    val filter = IntentFilter(AlarmService.ACTION_CLOSE_ACTIVITY)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(closeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("DEPRECATION")
      registerReceiver(closeReceiver, filter)
    }

    buildUi()
    updateFromIntent(intent)
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    if (intent != null) {
      setIntent(intent)
      updateFromIntent(intent)
    }
  }

  override fun onDestroy() {
    try {
      unregisterReceiver(closeReceiver)
    } catch (_: Exception) {
    }
    super.onDestroy()
  }

  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    dismissAlarm()
  }

  private fun buildUi() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#F2F3F5"))
      setPadding(64, 96, 64, 96)
    }

    val badge = TextView(this).apply {
      text = "⏰  TASK ALARM"
      textSize = 14f
      setTextColor(Color.parseColor("#6E9B72"))
      typeface = Typeface.DEFAULT_BOLD
      letterSpacing = 0.12f
      gravity = Gravity.CENTER
    }

    titleView = TextView(this).apply {
      textSize = 30f
      setTextColor(Color.parseColor("#2D2D2D"))
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, 28, 0, 12)
    }

    timeView = TextView(this).apply {
      textSize = 18f
      setTextColor(Color.parseColor("#7A7F88"))
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 72)
    }

    val buttonBg = GradientDrawable().apply {
      setColor(Color.parseColor("#6E9B72"))
      cornerRadius = 42f
    }

    val dismissButton = Button(this).apply {
      text = "DISMISS ALARM"
      textSize = 16f
      setTextColor(Color.WHITE)
      typeface = Typeface.DEFAULT_BOLD
      background = buttonBg
      setPadding(72, 36, 72, 36)
      isAllCaps = true
      setOnClickListener { dismissAlarm() }
    }

    root.addView(badge)
    root.addView(titleView)
    root.addView(timeView)
    root.addView(dismissButton)
    setContentView(root)
  }

  private fun updateFromIntent(intent: Intent) {
    val title = intent.getStringExtra(AlarmReceiver.EXTRA_TITLE) ?: "Task Reminder"
    val timeText = intent.getStringExtra(AlarmReceiver.EXTRA_TIME_TEXT) ?: ""
    titleView.text = title
    timeView.text = if (timeText.isNotEmpty()) timeText else "Scheduled now"
  }

  private fun dismissAlarm() {
    val dismissIntent = Intent(this, AlarmService::class.java).apply {
      action = AlarmService.ACTION_DISMISS
    }
    startService(dismissIntent)
    finish()
  }
}
