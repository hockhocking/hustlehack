import type { FocusSession, Habit, HabitLog } from './schemas.js';

/**
 * Returns a YYYY-MM-DD calendar date in the given IANA timezone.
 * Uses en-CA formatting which emits ISO YYYY-MM-DD consistently across Node & browsers.
 */
export function getLocalDateString(date: Date, timeZone: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Pure calendar date arithmetic on YYYY-MM-DD strings without local DST drift.
 */
export function shiftLocalDate(localDate: string, deltaDays: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid local date: ${localDate}`);
  }
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = utc.getUTCFullYear();
  const month = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utc.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthKey(localDate: string): string {
  return localDate.slice(0, 7);
}

/**
 * Returns the Monday YYYY-MM-DD of the ISO week containing localDate.
 */
export function getIsoWeekStart(localDate: string): string {
  const [y, m, d] = localDate.split('-').map(Number);
  if (!y || !m || !d) return localDate;
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = utc.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return shiftLocalDate(localDate, diffToMonday);
}

export interface HabitStreakStats {
  habitId: string;
  currentStreak: number;
  longestStreak: number;
  completedThisWeek: number;
  targetPerWeek: number;
  graceDaysUsedThisMonth: number;
  graceDaysRemainingThisMonth: number;
  todayStatus: 'done' | 'frozen' | 'pending';
  yesterdayStatus: 'done' | 'frozen' | 'pending';
}

/**
 * Computes timezone-safe streaks for a single habit.
 * - For `daily` habits: counts consecutive days ending today (or yesterday if today is still pending).
 *   `done` increments the streak; `frozen` (exam/crunch grace day) preserves continuity without breaking.
 * - For `weekly` habits: counts consecutive ISO weeks meeting `targetPerWeek` (done + frozen).
 */
export function computeHabitStreak(
  habit: Habit,
  logs: HabitLog[],
  todayLocalDate: string
): HabitStreakStats {
  const habitLogs = logs.filter((l) => l.habitId === habit.id);
  const byDate = new Map<string, HabitLog>();
  for (const log of habitLogs) {
    byDate.set(log.localDate, log);
  }

  const currentMonth = getMonthKey(todayLocalDate);
  const graceDaysUsedThisMonth = habitLogs.filter(
    (l) => l.status === 'frozen' && getMonthKey(l.localDate) === currentMonth
  ).length;
  const graceDaysRemainingThisMonth = Math.max(
    0,
    habit.graceDaysPerMonth - graceDaysUsedThisMonth
  );

  const yesterday = shiftLocalDate(todayLocalDate, -1);
  const todayLog = byDate.get(todayLocalDate);
  const yesterdayLog = byDate.get(yesterday);

  const weekStart = getIsoWeekStart(todayLocalDate);
  let completedThisWeek = 0;
  for (let i = 0; i < 7; i++) {
    const d = shiftLocalDate(weekStart, i);
    const entry = byDate.get(d);
    if (entry && (entry.status === 'done' || entry.status === 'frozen')) {
      completedThisWeek += 1;
    }
  }

  if (habit.frequencyType === 'weekly') {
    const weekCounts = new Map<string, number>();
    for (const log of habitLogs) {
      const ws = getIsoWeekStart(log.localDate);
      weekCounts.set(ws, (weekCounts.get(ws) ?? 0) + 1);
    }

    // Current weekly streak
    let currentStreak = 0;
    let cursorWeek = weekStart;
    if ((weekCounts.get(cursorWeek) ?? 0) >= habit.targetPerWeek) {
      currentStreak += 1;
      cursorWeek = shiftLocalDate(cursorWeek, -7);
    } else {
      // Allow current in-progress week to not break streak from prior weeks
      cursorWeek = shiftLocalDate(cursorWeek, -7);
    }
    while ((weekCounts.get(cursorWeek) ?? 0) >= habit.targetPerWeek) {
      currentStreak += 1;
      cursorWeek = shiftLocalDate(cursorWeek, -7);
    }

    // Longest weekly streak
    const qualifyingWeeks = Array.from(weekCounts.entries())
      .filter(([, count]) => count >= habit.targetPerWeek)
      .map(([ws]) => ws)
      .sort();

    let longestStreak = 0;
    let run = 0;
    let prevWeek: string | null = null;
    for (const ws of qualifyingWeeks) {
      if (prevWeek && shiftLocalDate(prevWeek, 7) === ws) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevWeek = ws;
    }

    return {
      habitId: habit.id,
      currentStreak,
      longestStreak: Math.max(longestStreak, currentStreak),
      completedThisWeek,
      targetPerWeek: habit.targetPerWeek,
      graceDaysUsedThisMonth,
      graceDaysRemainingThisMonth,
      todayStatus: todayLog?.status ?? 'pending',
      yesterdayStatus: yesterdayLog?.status ?? 'pending',
    };
  }

  // Daily streak computation
  let currentStreak = 0;
  let cursor = todayLog ? todayLocalDate : yesterday;
  while (true) {
    const entry = byDate.get(cursor);
    if (!entry) break;
    if (entry.status === 'done') {
      currentStreak += 1;
    }
    // frozen preserves chain without adding or breaking
    cursor = shiftLocalDate(cursor, -1);
  }

  // Longest daily streak across all historical logs
  const sortedDates = Array.from(byDate.keys()).sort();
  let longestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const dateStr of sortedDates) {
    const entry = byDate.get(dateStr)!;
    const isConsecutive = prevDate !== null && shiftLocalDate(prevDate, 1) === dateStr;
    if (!isConsecutive) {
      run = entry.status === 'done' ? 1 : 0;
    } else if (entry.status === 'done') {
      run += 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDate = dateStr;
  }

  return {
    habitId: habit.id,
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    completedThisWeek,
    targetPerWeek: 7,
    graceDaysUsedThisMonth,
    graceDaysRemainingThisMonth,
    todayStatus: todayLog?.status ?? 'pending',
    yesterdayStatus: yesterdayLog?.status ?? 'pending',
  };
}

export interface HeatmapCell {
  localDate: string;
  count: number;
  frozenCount: number;
  focusMinutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function computeHeatmap(
  logs: HabitLog[],
  sessions: FocusSession[],
  todayLocalDate: string,
  timeZone: string,
  days = 91
): HeatmapCell[] {
  const doneByDate = new Map<string, number>();
  const frozenByDate = new Map<string, number>();
  const focusByDate = new Map<string, number>();

  for (const log of logs) {
    if (log.status === 'done') {
      doneByDate.set(log.localDate, (doneByDate.get(log.localDate) ?? 0) + 1);
    } else {
      frozenByDate.set(log.localDate, (frozenByDate.get(log.localDate) ?? 0) + 1);
    }
  }

  for (const session of sessions) {
    const localDate = getLocalDateString(new Date(session.startedAt), timeZone);
    focusByDate.set(localDate, (focusByDate.get(localDate) ?? 0) + session.durationMinutes);
  }

  const cells: HeatmapCell[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const localDate = shiftLocalDate(todayLocalDate, -offset);
    const count = doneByDate.get(localDate) ?? 0;
    const frozenCount = frozenByDate.get(localDate) ?? 0;
    const focusMinutes = focusByDate.get(localDate) ?? 0;
    const score = count + Math.floor(focusMinutes / 25);
    const level: 0 | 1 | 2 | 3 | 4 =
      score === 0 ? 0 : score === 1 ? 1 : score <= 3 ? 2 : score <= 5 ? 3 : 4;
    cells.push({ localDate, count, frozenCount, focusMinutes, level });
  }
  return cells;
}

export interface WeeklyDayBucket {
  localDate: string;
  dayLabel: string;
  focusMinutes: number;
  habitsDone: number;
}

export function computeWeeklyBuckets(
  logs: HabitLog[],
  sessions: FocusSession[],
  todayLocalDate: string,
  timeZone: string
): WeeklyDayBucket[] {
  const weekStart = getIsoWeekStart(todayLocalDate);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const buckets: WeeklyDayBucket[] = [];

  for (let i = 0; i < 7; i++) {
    const localDate = shiftLocalDate(weekStart, i);
    const habitsDone = logs.filter(
      (l) => l.localDate === localDate && l.status === 'done'
    ).length;
    const focusMinutes = sessions
      .filter((s) => getLocalDateString(new Date(s.startedAt), timeZone) === localDate)
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    buckets.push({
      localDate,
      dayLabel: labels[i] ?? '',
      focusMinutes,
      habitsDone,
    });
  }

  return buckets;
}
