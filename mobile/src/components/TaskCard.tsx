import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ToggleSwitch } from '@/components/ToggleSwitch';
import { Colors } from '@/constants/colors';
import { formatTaskSchedule, Task } from '@/types/task';

interface TaskCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onTogglePause: (task: Task) => void;
  busy?: boolean;
}

export function TaskCard({ task, onEdit, onDelete, onTogglePause, busy = false }: TaskCardProps) {
  const scheduleText = formatTaskSchedule(task);

  return (
    <View style={[styles.card, task.is_paused && styles.pausedCard]}>
      <View style={styles.row}>
        <View style={styles.leftColumn}>
          <Text style={styles.title}>{task.title}</Text>
          <Text style={styles.schedule}>
            {task.reminder_time ? `⏰ ${scheduleText}` : scheduleText}
          </Text>

          {task.is_paused ? (
            <View style={styles.pauseBadge}>
              <Text style={styles.pauseBadgeText}>⏸ PAUSED</Text>
            </View>
          ) : task.reminder_enabled ? (
            <Text style={styles.reminderOn}>🔔 Reminder ON</Text>
          ) : (
            <Text style={styles.reminderOff}>🔕 No reminder</Text>
          )}
        </View>

        <View style={styles.rightColumn}>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onEdit(task)}
              disabled={busy}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
              accessibilityLabel={`Edit ${task.title}`}
            >
              <Ionicons name="pencil" size={15} color={Colors.text} />
            </Pressable>
            <Pressable
              onPress={() => onDelete(task)}
              disabled={busy}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
              accessibilityLabel={`Delete ${task.title}`}
            >
              <Ionicons name="trash-outline" size={15} color={Colors.error} />
            </Pressable>
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>{task.is_paused ? 'Paused' : 'Active'}</Text>
            <ToggleSwitch
              value={!task.is_paused}
              onValueChange={() => onTogglePause(task)}
              disabled={busy}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  pausedCard: {
    opacity: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  leftColumn: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
  },
  schedule: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 4,
  },
  reminderOn: {
    fontSize: 12,
    color: Colors.success,
    fontWeight: '500',
    marginTop: 5,
  },
  reminderOff: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 5,
  },
  pauseBadge: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.pauseBadgeBg,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 6,
  },
  pauseBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.pauseBadgeText,
    letterSpacing: 0.3,
  },
  rightColumn: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.iconBg,
    borderWidth: 1,
    borderColor: Colors.iconBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPressed: {
    opacity: 0.65,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggleLabel: {
    fontSize: 12,
    color: Colors.muted,
  },
});
