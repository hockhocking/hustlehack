import type {
  CreateFocusSessionInput,
  CreateHabitInput,
  CreateHustleInput,
  CreateMilestoneInput,
  FocusSession,
  Habit,
  HabitLog,
  HabitStreakStats,
  HeatmapCell,
  Hustle,
  Milestone,
  UpdateHustleInput,
  UpdateProfileInput,
  UpsertHabitLogInput,
  UserProfile,
  WeeklyDayBucket,
} from '@hustlehack/shared';

export interface BootstrapPayload {
  storageMode: 'postgres' | 'local-json';
  todayLocalDate: string;
  yesterdayLocalDate: string;
  profile: UserProfile;
  hustles: Hustle[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
  streakByHabitId: Record<string, HabitStreakStats>;
  heatmap: HeatmapCell[];
  weeklyBuckets: WeeklyDayBucket[];
  summary: {
    weeklyFocusMinutes: number;
    weeklyGoalMinutes: number;
    bestCurrentStreak: number;
    bestLongestStreak: number;
    todayDoneCount: number;
    todayFrozenCount: number;
    totalActiveHabits: number;
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  bootstrap: () => request<BootstrapPayload>('/api/v1/bootstrap'),
  updateProfile: (input: UpdateProfileInput) =>
    request<UserProfile>('/api/v1/profile', { method: 'PATCH', body: JSON.stringify(input) }),
  createHustle: (input: CreateHustleInput) =>
    request<Hustle>('/api/v1/hustles', { method: 'POST', body: JSON.stringify(input) }),
  updateHustle: (id: string, input: UpdateHustleInput) =>
    request<Hustle>(`/api/v1/hustles/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteHustle: (id: string) => request<void>(`/api/v1/hustles/${id}`, { method: 'DELETE' }),
  createMilestone: (hustleId: string, input: CreateMilestoneInput) =>
    request<Milestone>(`/api/v1/hustles/${hustleId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  toggleMilestone: (id: string) =>
    request<Milestone>(`/api/v1/milestones/${id}/toggle`, { method: 'PATCH' }),
  deleteMilestone: (id: string) =>
    request<void>(`/api/v1/milestones/${id}`, { method: 'DELETE' }),
  createHabit: (input: CreateHabitInput) =>
    request<Habit>('/api/v1/habits', { method: 'POST', body: JSON.stringify(input) }),
  archiveHabit: (id: string) => request<void>(`/api/v1/habits/${id}`, { method: 'DELETE' }),
  upsertHabitLog: (input: UpsertHabitLogInput) =>
    request<HabitLog>('/api/v1/habit-logs', { method: 'POST', body: JSON.stringify(input) }),
  deleteHabitLog: (habitId: string, localDate: string) =>
    request<void>(
      `/api/v1/habit-logs?habitId=${encodeURIComponent(habitId)}&localDate=${encodeURIComponent(localDate)}`,
      { method: 'DELETE' }
    ),
  createFocusSession: (input: CreateFocusSessionInput) =>
    request<FocusSession>('/api/v1/focus-sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
};
