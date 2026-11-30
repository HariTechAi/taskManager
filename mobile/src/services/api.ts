import { getServerUrl } from '@/config';
import { Task, TaskCategory, TaskPayload } from '@/types/task';

const REQUEST_TIMEOUT_MS = 6000;

async function request<T>(
  path: string,
  options: RequestInit = {},
  overrideBaseUrl?: string
): Promise<T> {
  const baseUrl = overrideBaseUrl || (await getServerUrl());
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });

    const text = await response.text();
    const data = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new Error(data?.error || `Server error (${response.status})`);
    }

    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Server timed out at ${baseUrl}. Check Wi-Fi and server IP.`);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function checkServerHealth(overrideBaseUrl?: string): Promise<boolean> {
  try {
    const res = await request<{ status: string }>('/health', {}, overrideBaseUrl);
    return res.status === 'ok';
  } catch {
    return false;
  }
}

export function fetchAllTasks(): Promise<Task[]> {
  return request<Task[]>('/tasks');
}

export function fetchTasksByCategory(category: TaskCategory): Promise<Task[]> {
  return request<Task[]>(`/tasks/${category}`);
}

export function createTask(payload: TaskPayload): Promise<Task> {
  return request<Task>('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTask(id: number, payload: TaskPayload): Promise<Task> {
  return request<Task>(`/tasks/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function togglePauseTask(id: number): Promise<Task> {
  return request<Task>(`/tasks/${id}/pause`, {
    method: 'PATCH',
  });
}

export function deleteTask(id: number): Promise<{ deleted: boolean; id: number }> {
  return request<{ deleted: boolean; id: number }>(`/tasks/${id}`, {
    method: 'DELETE',
  });
}
