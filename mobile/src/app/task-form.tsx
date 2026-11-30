import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ToggleSwitch } from '@/components/ToggleSwitch';
import { Colors } from '@/constants/colors';
import { createTask, deleteTask, fetchAllTasks, updateTask } from '@/services/api';
import { syncTaskNotifications } from '@/services/notifications';
import {
  DAYS_OF_WEEK,
  DayOfWeek,
  formatTime12h,
  TaskCategory,
  TaskPayload,
} from '@/types/task';

const CATEGORIES: { key: TaskCategory; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function timeStringToDate(timeStr: string | null): Date {
  const d = new Date();
  if (timeStr) {
    const [h, m] = timeStr.split(':').map(Number);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      d.setHours(h, m, 0, 0);
      return d;
    }
  }
  d.setHours(6, 0, 0, 0);
  return d;
}

function dateToTimeString(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export default function TaskFormScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; category?: string }>();
  const taskId = params.id ? Number(params.id) : null;
  const isEditing = taskId !== null && !Number.isNaN(taskId);

  const initialCategory: TaskCategory =
    params.category === 'weekly' || params.category === 'monthly' ? params.category : 'daily';

  const [loadingInitial, setLoadingInitial] = useState(isEditing);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>(initialCategory);
  const [reminderTime, setReminderTime] = useState<string | null>('06:00');
  const [dayOfWeek, setDayOfWeek] = useState<DayOfWeek>('Sunday');
  const [dayOfMonth, setDayOfMonth] = useState<number>(1);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  useEffect(() => {
    if (!isEditing || taskId === null) return;

    fetchAllTasks()
      .then((all) => {
        const found = all.find((t) => t.id === taskId);
        if (!found) {
          Alert.alert('Not Found', 'This task no longer exists.');
          router.back();
          return;
        }
        setTitle(found.title);
        setCategory(found.category);
        setReminderTime(found.reminder_time);
        setDayOfWeek(found.day_of_week || 'Sunday');
        setDayOfMonth(found.day_of_month || 1);
        setReminderEnabled(found.reminder_enabled);
        setIsPaused(found.is_paused);
      })
      .catch((err) => {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load task.');
        router.back();
      })
      .finally(() => setLoadingInitial(false));
  }, [isEditing, taskId, router]);

  function handleTimeChange(event: DateTimePickerEvent, selectedDate?: Date) {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }
    if (event.type === 'set' && selectedDate) {
      setReminderTime(dateToTimeString(selectedDate));
    }
  }

  function handleToggleReminder() {
    const next = !reminderEnabled;
    setReminderEnabled(next);
    if (next && !reminderTime) {
      setReminderTime('09:00');
    }
  }

  async function handleSave() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      Alert.alert('Missing Title', 'Please enter a task name.');
      return;
    }

    if (reminderEnabled && !reminderTime) {
      Alert.alert('Missing Time', 'Please choose a time for the reminder.');
      return;
    }

    const payload: TaskPayload = {
      title: trimmedTitle,
      category,
      reminder_enabled: reminderEnabled,
      reminder_time: reminderTime,
      day_of_week: category === 'weekly' ? dayOfWeek : null,
      day_of_month: category === 'monthly' ? dayOfMonth : null,
      is_paused: isEditing ? isPaused : false,
    };

    setSaving(true);
    try {
      if (isEditing && taskId !== null) {
        await updateTask(taskId, payload);
      } else {
        await createTask(payload);
      }
      const allTasks = await fetchAllTasks();
      await syncTaskNotifications(allTasks);
      router.back();
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not save task.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!isEditing || taskId === null) return;
    Alert.alert('Delete Task', `Delete "${title || 'this task'}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await deleteTask(taskId);
            const allTasks = await fetchAllTasks();
            await syncTaskNotifications(allTasks);
            router.back();
          } catch (err) {
            Alert.alert(
              'Delete Failed',
              err instanceof Error ? err.message : 'Could not delete task.'
            );
            setSaving(false);
          }
        },
      },
    ]);
  }

  if (loadingInitial) {
    return (
      <SafeAreaView style={styles.centerBox}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{isEditing ? 'Edit Task' : 'Add New Task'}</Text>
        {isEditing ? (
          <Pressable
            onPress={handleDelete}
            disabled={saving}
            style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
          >
            <Text style={styles.deleteBtnText}>🗑️ Delete</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Task Name */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>TASK NAME</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Morning Meditation"
            placeholderTextColor={Colors.placeholder}
            style={styles.input}
            returnKeyType="done"
          />
        </View>

        {/* Category */}
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>CATEGORY</Text>
          <View style={styles.categoryRow}>
            {CATEGORIES.map((cat) => {
              const active = cat.key === category;
              return (
                <Pressable
                  key={cat.key}
                  onPress={() => setCategory(cat.key)}
                  style={[styles.catBtn, active && styles.catBtnActive]}
                >
                  <Text style={[styles.catBtnText, active && styles.catBtnTextActive]}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Day of Week (Weekly only) */}
        {category === 'weekly' ? (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>DAY OF WEEK</Text>
            <View style={styles.chipWrap}>
              {DAYS_OF_WEEK.map((day) => {
                const selected = day === dayOfWeek;
                return (
                  <Pressable
                    key={day}
                    onPress={() => setDayOfWeek(day)}
                    style={[styles.dayChip, selected && styles.dayChipActive]}
                  >
                    <Text style={[styles.dayChipText, selected && styles.dayChipTextActive]}>
                      {day.slice(0, 3)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Day of Month (Monthly only) */}
        {category === 'monthly' ? (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>DAY OF MONTH</Text>
            <View style={styles.monthGrid}>
              {MONTH_DAYS.map((dayNum) => {
                const selected = dayNum === dayOfMonth;
                return (
                  <Pressable
                    key={dayNum}
                    onPress={() => setDayOfMonth(dayNum)}
                    style={[styles.monthCell, selected && styles.monthCellActive]}
                  >
                    <Text style={[styles.monthCellText, selected && styles.monthCellTextActive]}>
                      {dayNum}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Time Picker */}
        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>
              TIME <Text style={styles.labelHint}>(optional)</Text>
            </Text>
            {reminderTime && !reminderEnabled ? (
              <Pressable onPress={() => setReminderTime(null)}>
                <Text style={styles.clearText}>Clear time</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setShowTimePicker((prev) => !prev)}
            style={styles.timeField}
          >
            <Text style={[styles.timeText, !reminderTime && styles.placeholderText]}>
              {reminderTime ? formatTime12h(reminderTime) : 'No specific time'}
            </Text>
            <Ionicons name="time-outline" size={20} color={Colors.muted} />
          </Pressable>

          {showTimePicker ? (
            <DateTimePicker
              value={timeStringToDate(reminderTime)}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={handleTimeChange}
            />
          ) : null}
        </View>

        {/* Enable Reminder Toggle */}
        <View style={styles.toggleCard}>
          <View style={styles.toggleInfo}>
            <Text style={styles.toggleTitle}>🔔 Enable Reminder</Text>
            <Text style={styles.toggleSubtitle}>Alarm notification at task time</Text>
          </View>
          <ToggleSwitch value={reminderEnabled} onValueChange={handleToggleReminder} />
        </View>

        {/* Pause This Task (Edit mode only) */}
        {isEditing ? (
          <View style={styles.pauseSection}>
            <View style={styles.toggleInfo}>
              <Text style={styles.toggleTitle}>⏸ Pause This Task</Text>
              <Text style={styles.toggleSubtitle}>Temporarily stop reminders</Text>
            </View>
            <ToggleSwitch
              value={isPaused}
              onValueChange={() => setIsPaused((prev) => !prev)}
              activeColor={Colors.warning}
            />
          </View>
        ) : null}

        {/* Save / Update Button */}
        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            pressed && styles.pressed,
            saving && styles.disabledBtn,
          ]}
        >
          {saving ? (
            <ActivityIndicator color={Colors.primaryFg} />
          ) : (
            <Text style={styles.saveBtnText}>
              {isEditing ? 'Update Task' : '✓ Save Task'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    flex: 1,
    fontSize: 19,
    fontWeight: '700',
    color: Colors.text,
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.error,
  },
  deleteBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.error,
  },
  scrollContent: {
    padding: 18,
    gap: 18,
    paddingBottom: 36,
  },
  fieldGroup: {
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.muted,
    letterSpacing: 0.6,
  },
  labelHint: {
    fontWeight: '400',
  },
  clearText: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: '600',
  },
  input: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  catBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.card,
    alignItems: 'center',
  },
  catBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.muted,
  },
  catBtnTextActive: {
    color: Colors.primaryFg,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.card,
  },
  dayChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dayChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.muted,
  },
  dayChipTextActive: {
    color: Colors.primaryFg,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  monthCell: {
    width: 38,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthCellActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  monthCellText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.muted,
  },
  monthCellTextActive: {
    color: Colors.primaryFg,
  },
  timeField: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    fontSize: 15,
    color: Colors.text,
  },
  placeholderText: {
    color: Colors.placeholder,
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  toggleInfo: {
    flex: 1,
    paddingRight: 12,
  },
  toggleTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
  },
  toggleSubtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 2,
  },
  pauseSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 12,
    padding: 14,
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 6,
  },
  saveBtnText: {
    color: Colors.primaryFg,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  disabledBtn: {
    opacity: 0.7,
  },
  pressed: {
    opacity: 0.75,
  },
});
