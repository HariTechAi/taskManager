import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ServerSettingsModal } from '@/components/ServerSettingsModal';
import { TaskCard } from '@/components/TaskCard';
import { getWebSocketUrl } from '@/config';
import { Colors } from '@/constants/colors';
import { deleteTask, fetchAllTasks, togglePauseTask } from '@/services/api';
import { syncTaskNotifications } from '@/services/notifications';
import { Task, TaskCategory } from '@/types/task';

const TABS: { key: TaskCategory; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
];

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TaskCategory>('daily');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [wsNonce, setWsNonce] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadTasks = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }
    try {
      setErrorMsg(null);
      const allTasks = await fetchAllTasks();
      setTasks(allTasks);
      await syncTaskNotifications(allTasks);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach home server.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTasks();
    }, [loadTasks])
  );

  // Auto-refresh whenever the app returns to the foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        loadTasks();
      }
    });
    return () => sub.remove();
  }, [loadTasks]);

  // Real-time WebSocket sync from the OptiPlex server
  useEffect(() => {
    let active = true;

    async function connectWs() {
      if (!active) return;
      try {
        const wsUrl = await getWebSocketUrl();
        if (!active) return;
        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.type === 'tasks_updated') {
              loadTasks();
            }
          } catch {
            // Ignore non-JSON messages
          }
        };

        socket.onclose = () => {
          if (!active) return;
          reconnectTimerRef.current = setTimeout(connectWs, 4000);
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        if (active) {
          reconnectTimerRef.current = setTimeout(connectWs, 5000);
        }
      }
    }

    connectWs();

    return () => {
      active = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [loadTasks, wsNonce]);

  // Filter by active tab and guarantee paused tasks appear at the bottom
  const visibleTasks = useMemo(() => {
    return tasks
      .filter((t) => t.category === activeTab)
      .sort((a, b) => {
        if (a.is_paused !== b.is_paused) {
          return a.is_paused ? 1 : -1;
        }
        const timeA = a.reminder_time || '99:99';
        const timeB = b.reminder_time || '99:99';
        if (timeA !== timeB) return timeA.localeCompare(timeB);
        return a.id - b.id;
      });
  }, [tasks, activeTab]);

  async function handleTogglePause(task: Task) {
    setBusyId(task.id);
    try {
      const updated = await togglePauseTask(task.id);
      const nextTasks = tasks.map((t) => (t.id === updated.id ? updated : t));
      setTasks(nextTasks);
      await syncTaskNotifications(nextTasks);
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Could not update task.');
    } finally {
      setBusyId(null);
    }
  }

  function handleDelete(task: Task) {
    Alert.alert('Delete Task', `Delete "${task.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusyId(task.id);
          try {
            await deleteTask(task.id);
            const nextTasks = tasks.filter((t) => t.id !== task.id);
            setTasks(nextTasks);
            await syncTaskNotifications(nextTasks);
          } catch (err) {
            Alert.alert(
              'Delete Failed',
              err instanceof Error ? err.message : 'Could not delete task.'
            );
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  }

  function handleEdit(task: Task) {
    router.push({
      pathname: '/task-form',
      params: { id: String(task.id) },
    });
  }

  function handleAdd() {
    router.push({
      pathname: '/task-form',
      params: { category: activeTab },
    });
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.brandBadge}>
            <View style={styles.notepadWrapper}>
              <View style={styles.notepadClip} />
              <View style={styles.notepadBody}>
                <View style={styles.notepadLineFull} />
                <View style={styles.notepadLineHalf} />
              </View>
            </View>
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>Task Manager</Text>
            <Text style={styles.headerSubtitle}>Your recurring tasks & reminders</Text>
          </View>
        </View>
        <Pressable
          onPress={() => setSettingsVisible(true)}
          style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}
          accessibilityLabel="Server settings"
        >
          <Ionicons name="settings-outline" size={20} color={Colors.muted} />
        </Pressable>
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabItem, isActive && styles.tabItemActive]}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Connection error banner */}
      {errorMsg ? (
        <Pressable onPress={() => setSettingsVisible(true)} style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>
            ⚠️ {errorMsg} Tap here to check server IP.
          </Text>
        </Pressable>
      ) : null}

      {/* Task list */}
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={visibleTasks}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, 16) + 96 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadTasks(true)}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          renderItem={({ item }) => (
            <TaskCard
              task={item}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onTogglePause={handleTogglePause}
              busy={busyId === item.id}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No {activeTab} tasks yet</Text>
              <Text style={styles.emptySubtitle}>
                Tap the + button below to add your first {activeTab} task.
              </Text>
            </View>
          }
        />
      )}

      {/* Floating Action Button */}
      <Pressable
        onPress={handleAdd}
        style={({ pressed }) => [
          styles.fab,
          { bottom: Math.max(insets.bottom, 16) + 20 },
          pressed && styles.fabPressed,
        ]}
        accessibilityLabel="Add new task"
      >
        <Ionicons name="add" size={28} color={Colors.primaryFg} />
      </Pressable>

      <ServerSettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        onSaved={() => {
          setWsNonce((n) => n + 1);
          loadTasks(true);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notepadWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  notepadClip: {
    width: 9,
    height: 3.5,
    borderRadius: 1.5,
    backgroundColor: Colors.primaryFg,
    marginBottom: -2,
    zIndex: 1,
  },
  notepadBody: {
    width: 16,
    height: 19,
    borderRadius: 3.5,
    borderWidth: 1.8,
    borderColor: Colors.primaryFg,
    paddingHorizontal: 2.5,
    paddingTop: 5,
    gap: 2.5,
  },
  notepadLineFull: {
    width: 8,
    height: 1.8,
    borderRadius: 1,
    backgroundColor: Colors.primaryFg,
  },
  notepadLineHalf: {
    width: 5,
    height: 1.8,
    borderRadius: 1,
    backgroundColor: Colors.primaryFg,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: Colors.muted,
    marginTop: 2,
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.cardBorder,
    backgroundColor: Colors.bg,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: Colors.primary,
  },
  tabText: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.muted,
  },
  tabTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  errorBanner: {
    marginHorizontal: 14,
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warning,
  },
  errorBannerText: {
    fontSize: 12,
    color: Colors.pauseBadgeText,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 96,
    flexGrow: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.text,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.muted,
    textAlign: 'center',
    marginTop: 6,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  fabPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  pressed: {
    opacity: 0.7,
  },
});
