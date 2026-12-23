import { describe, expect, it } from 'vitest';
import {
  computeHabitStreak,
  computeHeatmap,
  getIsoWeekStart,
  getLocalDateString,
  shiftLocalDate,
} from './streaks.js';
import type { Habit, HabitLog } from './schemas.js';

const baseHabit: Habit = {
  id: 'hab-1',
  hustleId: 'hus-1',
  userId: 'usr-1',
  title: 'Ship 1 commit',
  frequencyType: 'daily',
  targetPerWeek: 7,
  graceDaysPerMonth: 2,
  isArchived: false,
  createdAt: '2026-11-01T00:00:00.000Z',
};

function makeLog(localDate: string, status: 'done' | 'frozen' = 'done'): HabitLog {
  return {
    id: `log-${localDate}`,
    habitId: 'hab-1',
    userId: 'usr-1',
    localDate,
    status,
    note: '',
    loggedAt: `${localDate}T20:00:00.000Z`,
  };
}

describe('timezone-safe date helpers', () => {
  it('resolves late-night Pacific time without UTC midnight drift', () => {
    // 2026-12-16T05:30:00Z is Dec 15 9:30 PM in America/Los_Angeles
    const instant = new Date('2026-12-16T05:30:00.000Z');
    expect(getLocalDateString(instant, 'America/Los_Angeles')).toBe('2026-12-15');
    expect(getLocalDateString(instant, 'UTC')).toBe('2026-12-16');
  });

  it('shifts calendar dates cleanly across month, leap year, and DST boundaries', () => {
    expect(shiftLocalDate('2026-03-08', 1)).toBe('2026-03-09'); // US spring forward
    expect(shiftLocalDate('2026-11-01', 1)).toBe('2026-11-02'); // US fall back
    expect(shiftLocalDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftLocalDate('2028-03-01', -1)).toBe('2028-02-29'); // leap year
  });

  it('computes Monday ISO week start correctly', () => {
    expect(getIsoWeekStart('2026-12-15')).toBe('2026-12-14'); // Tuesday -> Monday
    expect(getIsoWeekStart('2026-12-20')).toBe('2026-12-14'); // Sunday -> Monday
  });
});

describe('computeHabitStreak', () => {
  it('counts consecutive daily check-ins and preserves streak across exam grace days', () => {
    const logs: HabitLog[] = [
      makeLog('2026-12-11', 'done'),
      makeLog('2026-12-12', 'done'),
      makeLog('2026-12-13', 'frozen'), // Exam grace day
      makeLog('2026-12-14', 'done'),
      makeLog('2026-12-15', 'done'),
    ];
    const stats = computeHabitStreak(baseHabit, logs, '2026-12-15');
    expect(stats.currentStreak).toBe(4);
    expect(stats.longestStreak).toBe(4);
    expect(stats.graceDaysUsedThisMonth).toBe(1);
    expect(stats.graceDaysRemainingThisMonth).toBe(1);
    expect(stats.todayStatus).toBe('done');
  });

  it('keeps streak alive if today is still pending but yesterday was completed', () => {
    const logs: HabitLog[] = [
      makeLog('2026-12-13', 'done'),
      makeLog('2026-12-14', 'done'),
    ];
    const stats = computeHabitStreak(baseHabit, logs, '2026-12-15');
    expect(stats.currentStreak).toBe(2);
    expect(stats.todayStatus).toBe('pending');
    expect(stats.yesterdayStatus).toBe('done');
  });

  it('computes weekly frequency habit streaks across ISO weeks', () => {
    const weeklyHabit: Habit = {
      ...baseHabit,
      frequencyType: 'weekly',
      targetPerWeek: 3,
    };
    const logs: HabitLog[] = [
      // Week of Nov 30 (3 done)
      makeLog('2026-12-01'),
      makeLog('2026-12-03'),
      makeLog('2026-12-05'),
      // Week of Dec 7 (3 done)
      makeLog('2026-12-08'),
      makeLog('2026-12-10'),
      makeLog('2026-12-12'),
      // Current week of Dec 14 (1 done so far -> in progress)
      makeLog('2026-12-15'),
    ];
    const stats = computeHabitStreak(weeklyHabit, logs, '2026-12-15');
    expect(stats.currentStreak).toBe(2);
    expect(stats.completedThisWeek).toBe(1);
    expect(stats.targetPerWeek).toBe(3);
  });
});

describe('computeHeatmap', () => {
  it('generates exact number of trailing days with activity levels', () => {
    const logs = [makeLog('2026-12-15', 'done'), makeLog('2026-12-14', 'frozen')];
    const cells = computeHeatmap(logs, [], '2026-12-15', 'America/Los_Angeles', 14);
    expect(cells).toHaveLength(14);
    expect(cells[cells.length - 1]?.localDate).toBe('2026-12-15');
    expect(cells[cells.length - 1]?.count).toBe(1);
    expect(cells[cells.length - 2]?.frozenCount).toBe(1);
  });
});
