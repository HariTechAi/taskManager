import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  canScheduleExactAlarms,
  canUseFullScreenIntent,
  isNativeAlarmAvailable,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  triggerTestNativeAlarm,
} from '../../modules/task-alarm';
import { DEFAULT_SERVER_URL, getServerUrl, normalizeServerUrl, setServerUrl } from '@/config';
import { Colors } from '@/constants/colors';
import { checkServerHealth } from '@/services/api';

interface ServerSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ServerSettingsModal({ visible, onClose, onSaved }: ServerSettingsModalProps) {
  const [urlInput, setUrlInput] = useState(DEFAULT_SERVER_URL);
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusOk, setStatusOk] = useState<boolean | null>(null);
  const [exactAlarmOk, setExactAlarmOk] = useState(true);
  const [fullScreenOk, setFullScreenOk] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setStatusMessage(null);
    setStatusOk(null);
    setExactAlarmOk(canScheduleExactAlarms());
    setFullScreenOk(canUseFullScreenIntent());
    getServerUrl().then(setUrlInput);
  }, [visible]);

  async function handleTest() {
    setTesting(true);
    setStatusMessage(null);
    const normalized = normalizeServerUrl(urlInput);
    setUrlInput(normalized);
    const ok = await checkServerHealth(normalized);
    setStatusOk(ok);
    setStatusMessage(
      ok
        ? 'Connected! Server responded cleanly.'
        : 'Could not reach server. Check Wi-Fi, IP, and port 3000.'
    );
    setTesting(false);
  }

  async function handleSave() {
    setTesting(true);
    const saved = await setServerUrl(urlInput);
    setUrlInput(saved);
    setTesting(false);
    onSaved();
    onClose();
  }

  async function handleTestAlarm() {
    try {
      await triggerTestNativeAlarm('Test Task Alarm', 5);
      Alert.alert(
        'Test Alarm Scheduled',
        'Lock your screen or leave the app — the loud alarm will ring in 5 seconds.'
      );
    } catch (err) {
      Alert.alert('Alarm Unavailable', err instanceof Error ? err.message : 'Test failed.');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.title}>Home Server URL</Text>
          <Text style={styles.subtitle}>
            Enter your Dell OptiPlex local IP (or Tailscale IP later), e.g. http://192.168.1.50:3000
          </Text>

          <TextInput
            value={urlInput}
            onChangeText={setUrlInput}
            placeholder="http://192.168.1.50:3000"
            placeholderTextColor={Colors.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={styles.input}
          />

          {statusMessage ? (
            <Text style={[styles.statusText, { color: statusOk ? Colors.success : Colors.error }]}>
              {statusMessage}
            </Text>
          ) : null}

          {isNativeAlarmAvailable() ? (
            <View style={styles.alarmBox}>
              <Text style={styles.alarmHeading}>Alarm Diagnostics</Text>
              <View style={styles.permRow}>
                <Text style={styles.permLabel}>
                  Exact Alarms: {exactAlarmOk ? 'Allowed' : 'Blocked'}
                </Text>
                {!exactAlarmOk ? (
                  <Pressable onPress={openExactAlarmSettings}>
                    <Text style={styles.permLink}>Allow</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.permRow}>
                <Text style={styles.permLabel}>
                  Full-Screen Alarm: {fullScreenOk ? 'Allowed' : 'Restricted'}
                </Text>
                {!fullScreenOk ? (
                  <Pressable onPress={openFullScreenIntentSettings}>
                    <Text style={styles.permLink}>Allow</Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={handleTestAlarm}
                style={({ pressed }) => [styles.testAlarmBtn, pressed && styles.pressed]}
              >
                <Text style={styles.testAlarmText}>Test Ringing Alarm (5s)</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.buttonRow}>
            <Pressable
              onPress={handleTest}
              disabled={testing}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            >
              {testing ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <Text style={styles.secondaryBtnText}>Test</Text>
              )}
            </Pressable>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>

            <Pressable
              onPress={handleSave}
              disabled={testing}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.primaryBtnText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.muted,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.text,
    backgroundColor: Colors.bg,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  alarmBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    gap: 6,
  },
  alarmHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  permRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  permLabel: {
    fontSize: 12,
    color: Colors.muted,
  },
  permLink: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  testAlarmBtn: {
    marginTop: 4,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    alignItems: 'center',
    backgroundColor: Colors.card,
  },
  testAlarmText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.primary,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 18,
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primary,
    minWidth: 64,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Colors.primary,
    fontWeight: '600',
    fontSize: 13,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  cancelBtnText: {
    color: Colors.muted,
    fontWeight: '600',
    fontSize: 13,
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  primaryBtnText: {
    color: Colors.primaryFg,
    fontWeight: '700',
    fontSize: 13,
  },
  pressed: {
    opacity: 0.7,
  },
});
