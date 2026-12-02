import AsyncStorage from '@react-native-async-storage/async-storage';

const SERVER_URL_STORAGE_KEY = 'task_manager_server_url';

/**
 * Default backend URL on your local Wi-Fi (Dell OptiPlex 7070).
 * You can also change and save this anytime inside the app via the gear icon.
 */
export const DEFAULT_SERVER_URL = 'http://192.168.29.53:3000';

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export async function getServerUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY);
    return saved ? normalizeServerUrl(saved) : DEFAULT_SERVER_URL;
  } catch {
    return DEFAULT_SERVER_URL;
  }
}

export async function setServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
  return normalized;
}

export async function getWebSocketUrl(): Promise<string> {
  const httpUrl = await getServerUrl();
  if (httpUrl.startsWith('https://')) {
    return httpUrl.replace(/^https:\/\//, 'wss://');
  }
  return httpUrl.replace(/^http:\/\//, 'ws://');
}
