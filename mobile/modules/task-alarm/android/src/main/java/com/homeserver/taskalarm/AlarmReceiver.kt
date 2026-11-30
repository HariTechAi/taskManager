package com.homeserver.taskalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val taskId = intent.getIntExtra(EXTRA_TASK_ID, -1)
    val title = intent.getStringExtra(EXTRA_TITLE) ?: "Task Reminder"
    val timeText = intent.getStringExtra(EXTRA_TIME_TEXT) ?: ""
    val isTest = intent.getBooleanExtra(EXTRA_IS_TEST, false)

    if (!isTest && taskId > 0) {
      AlarmScheduler.rescheduleById(context, taskId)
    }

    val serviceIntent = Intent(context, AlarmService::class.java).apply {
      action = AlarmService.ACTION_START
      putExtra(EXTRA_TITLE, title)
      putExtra(EXTRA_TIME_TEXT, timeText)
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.startForegroundService(serviceIntent)
    } else {
      context.startService(serviceIntent)
    }
  }

  companion object {
    const val EXTRA_TASK_ID = "extra_task_id"
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_TIME_TEXT = "extra_time_text"
    const val EXTRA_IS_TEST = "extra_is_test"
  }
}
