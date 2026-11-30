package com.homeserver.taskalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

data class AlarmItem(
  val id: Int,
  val title: String,
  val category: String,
  val hour: Int,
  val minute: Int,
  val dayOfWeek: Int,
  val dayOfMonth: Int
)

object AlarmScheduler {
  private const val PREFS_NAME = "task_alarm_prefs"
  private const val KEY_ALARMS_JSON = "alarms_json"
  private const val TEST_ALARM_REQUEST_CODE = -999

  fun syncAlarms(context: Context, alarmsJson: String): Int {
    val previousAlarms = loadAlarms(context)
    for (old in previousAlarms) {
      cancelAlarmById(context, old.id)
    }

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_ALARMS_JSON, alarmsJson).apply()

    val newAlarms = parseAlarms(alarmsJson)
    val now = System.currentTimeMillis()
    var scheduledCount = 0

    for (alarm in newAlarms) {
      scheduleAlarm(context, alarm, now)
      scheduledCount++
    }

    return scheduledCount
  }

  fun cancelAllAlarms(context: Context) {
    val previousAlarms = loadAlarms(context)
    for (old in previousAlarms) {
      cancelAlarmById(context, old.id)
    }
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY_ALARMS_JSON, "[]").apply()
  }

  fun rescheduleAll(context: Context) {
    val alarms = loadAlarms(context)
    val now = System.currentTimeMillis()
    for (alarm in alarms) {
      scheduleAlarm(context, alarm, now)
    }
  }

  fun rescheduleById(context: Context, taskId: Int) {
    val alarms = loadAlarms(context)
    val match = alarms.firstOrNull { it.id == taskId } ?: return
    scheduleAlarm(context, match, System.currentTimeMillis())
  }

  fun triggerTestAlarm(context: Context, title: String, delaySeconds: Int) {
    val safeDelay = delaySeconds.coerceIn(2, 300)
    val triggerAt = System.currentTimeMillis() + safeDelay * 1000L
    val formattedTime = formatTime12hFromMillis(triggerAt)
    val pendingIntent = buildAlarmPendingIntent(
      context = context,
      requestCode = TEST_ALARM_REQUEST_CODE,
      taskId = TEST_ALARM_REQUEST_CODE,
      title = title,
      timeText = formattedTime,
      isTest = true
    )
    setExactAlarm(context, triggerAt, pendingIntent)
  }

  fun canScheduleExactAlarms(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    return alarmManager.canScheduleExactAlarms()
  }

  private fun scheduleAlarm(context: Context, alarm: AlarmItem, nowMillis: Long) {
    val triggerAt = computeNextTriggerMillis(alarm, nowMillis)
    val timeText = formatTime12h(alarm.hour, alarm.minute)
    val pendingIntent = buildAlarmPendingIntent(
      context = context,
      requestCode = alarm.id,
      taskId = alarm.id,
      title = alarm.title,
      timeText = timeText,
      isTest = false
    )
    setExactAlarm(context, triggerAt, pendingIntent)
  }

  private fun setExactAlarm(context: Context, triggerAtMillis: Long, pendingIntent: PendingIntent) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()) {
      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
      val showPendingIntent = if (launchIntent != null) {
        PendingIntent.getActivity(
          context,
          0,
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
      } else {
        pendingIntent
      }
      val info = AlarmManager.AlarmClockInfo(triggerAtMillis, showPendingIntent)
      alarmManager.setAlarmClock(info, pendingIntent)
    } else {
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
    }
  }

  private fun cancelAlarmById(context: Context, id: Int) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, AlarmReceiver::class.java)
    val pendingIntent = PendingIntent.getBroadcast(
      context,
      id,
      intent,
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
    )
    if (pendingIntent != null) {
      alarmManager.cancel(pendingIntent)
      pendingIntent.cancel()
    }
  }

  private fun buildAlarmPendingIntent(
    context: Context,
    requestCode: Int,
    taskId: Int,
    title: String,
    timeText: String,
    isTest: Boolean
  ): PendingIntent {
    val intent = Intent(context, AlarmReceiver::class.java).apply {
      putExtra(AlarmReceiver.EXTRA_TASK_ID, taskId)
      putExtra(AlarmReceiver.EXTRA_TITLE, title)
      putExtra(AlarmReceiver.EXTRA_TIME_TEXT, timeText)
      putExtra(AlarmReceiver.EXTRA_IS_TEST, isTest)
    }
    return PendingIntent.getBroadcast(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  fun computeNextTriggerMillis(alarm: AlarmItem, nowMillis: Long): Long {
    val cal = Calendar.getInstance().apply {
      timeInMillis = nowMillis
      set(Calendar.HOUR_OF_DAY, alarm.hour.coerceIn(0, 23))
      set(Calendar.MINUTE, alarm.minute.coerceIn(0, 59))
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }

    when (alarm.category) {
      "weekly" -> {
        val targetWeekday = if (alarm.dayOfWeek in 1..7) alarm.dayOfWeek else Calendar.SUNDAY
        cal.set(Calendar.DAY_OF_WEEK, targetWeekday)
        if (cal.timeInMillis <= nowMillis + 1000L) {
          cal.add(Calendar.WEEK_OF_YEAR, 1)
        }
      }
      "monthly" -> {
        val desiredDay = if (alarm.dayOfMonth in 1..31) alarm.dayOfMonth else 1
        val maxDayThisMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
        cal.set(Calendar.DAY_OF_MONTH, minOf(desiredDay, maxDayThisMonth))
        if (cal.timeInMillis <= nowMillis + 1000L) {
          cal.set(Calendar.DAY_OF_MONTH, 1)
          cal.add(Calendar.MONTH, 1)
          val maxDayNextMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
          cal.set(Calendar.DAY_OF_MONTH, minOf(desiredDay, maxDayNextMonth))
        }
      }
      else -> {
        if (cal.timeInMillis <= nowMillis + 1000L) {
          cal.add(Calendar.DAY_OF_YEAR, 1)
        }
      }
    }

    return cal.timeInMillis
  }

  private fun loadAlarms(context: Context): List<AlarmItem> {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_ALARMS_JSON, "[]") ?: "[]"
    return parseAlarms(raw)
  }

  private fun parseAlarms(rawJson: String): List<AlarmItem> {
    val result = mutableListOf<AlarmItem>()
    val array = JSONArray(rawJson)
    for (i in 0 until array.length()) {
      val obj: JSONObject = array.getJSONObject(i)
      result.add(
        AlarmItem(
          id = obj.getInt("id"),
          title = obj.optString("title", "Task Alarm"),
          category = obj.optString("category", "daily"),
          hour = obj.optInt("hour", 9),
          minute = obj.optInt("minute", 0),
          dayOfWeek = obj.optInt("dayOfWeek", 0),
          dayOfMonth = obj.optInt("dayOfMonth", 0)
        )
      )
    }
    return result
  }

  private fun formatTime12h(hour: Int, minute: Int): String {
    val suffix = if (hour >= 12) "PM" else "AM"
    val hour12 = if (hour % 12 == 0) 12 else hour % 12
    return String.format(Locale.getDefault(), "%d:%02d %s", hour12, minute, suffix)
  }

  private fun formatTime12hFromMillis(millis: Long): String {
    val cal = Calendar.getInstance().apply { timeInMillis = millis }
    return formatTime12h(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE))
  }
}
