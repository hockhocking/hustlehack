import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  CreateFocusSessionInputSchema,
  CreateHabitInputSchema,
  CreateHustleInputSchema,
  CreateMilestoneInputSchema,
  LocalDateSchema,
  UpdateHustleInputSchema,
  UpdateProfileInputSchema,
  UpsertHabitLogInputSchema,
  computeHabitStreak,
  computeHeatmap,
  computeWeeklyBuckets,
  getLocalDateString,
  shiftLocalDate,
} from '@hustlehack/shared';
import type { HustleHackStore } from './store.js';

export function createApp(store: HustleHackStore, corsOrigin = '*') {
  const app = express();

  app.use(cors({ origin: corsOrigin === '*' ? true : corsOrigin.split(',') }));
  app.use(express.json({ limit: '256kb' }));

  // Defence-in-depth security headers matching the ejesse.com / juicedUP posture
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'hustlehack-api',
      version: '1.0.0',
      storageMode: store.mode,
      ecosystem: ['HustleHack', 'juicedUP', 'ejesse.com'],
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/bootstrap', async (req, res, next) => {
    try {
      const state = await store.getState();
      const tz = state.profile.timezone;
      const requestedDate =
        typeof req.query.today === 'string' && LocalDateSchema.safeParse(req.query.today).success
          ? req.query.today
          : getLocalDateString(new Date(), tz);

      const activeHabits = state.habits.filter((h) => !h.isArchived);
      const streakByHabitId = Object.fromEntries(
        activeHabits.map((habit) => [
          habit.id,
          computeHabitStreak(habit, state.habitLogs, requestedDate),
        ])
      );

      const heatmap = computeHeatmap(
        state.habitLogs,
        state.focusSessions,
        requestedDate,
        tz,
        91
      );
      const weeklyBuckets = computeWeeklyBuckets(
        state.habitLogs,
        state.focusSessions,
        requestedDate,
        tz
      );

      const weeklyFocusMinutes = weeklyBuckets.reduce((acc, b) => acc + b.focusMinutes, 0);
      const bestCurrentStreak = Object.values(streakByHabitId).reduce(
        (max, s) => Math.max(max, s.currentStreak),
        0
      );
      const bestLongestStreak = Object.values(streakByHabitId).reduce(
        (max, s) => Math.max(max, s.longestStreak),
        0
      );

      res.json({
        storageMode: store.mode,
        todayLocalDate: requestedDate,
        yesterdayLocalDate: shiftLocalDate(requestedDate, -1),
        profile: state.profile,
        hustles: state.hustles,
        habits: activeHabits,
        habitLogs: state.habitLogs,
        focusSessions: state.focusSessions,
        streakByHabitId,
        heatmap,
        weeklyBuckets,
        summary: {
          weeklyFocusMinutes,
          weeklyGoalMinutes: state.profile.weeklyGoalMinutes,
          bestCurrentStreak,
          bestLongestStreak,
          todayDoneCount: activeHabits.filter(
            (h) => streakByHabitId[h.id]?.todayStatus === 'done'
          ).length,
          todayFrozenCount: activeHabits.filter(
            (h) => streakByHabitId[h.id]?.todayStatus === 'frozen'
          ).length,
          totalActiveHabits: activeHabits.length,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/v1/profile', async (req, res, next) => {
    try {
      const parsed = UpdateProfileInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid profile update', details: parsed.error.flatten() });
        return;
      }
      const updated = await store.updateProfile(parsed.data);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/hustles', async (req, res, next) => {
    try {
      const parsed = CreateHustleInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid hustle payload', details: parsed.error.flatten() });
        return;
      }
      const state = await store.getState();
      const activeCount = state.hustles.filter((h) => h.status === 'active').length;
      if (activeCount >= 5) {
        res.status(400).json({
          error: 'MVP focus guardrail: pause or ship one of your 5 active Hustles before adding another.',
        });
        return;
      }
      const created = await store.createHustle(parsed.data);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/v1/hustles/:id', async (req, res, next) => {
    try {
      const parsed = UpdateHustleInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid hustle update', details: parsed.error.flatten() });
        return;
      }
      const updated = await store.updateHustle(req.params.id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Hustle not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/v1/hustles/:id', async (req, res, next) => {
    try {
      const removed = await store.deleteHustle(req.params.id);
      if (!removed) {
        res.status(404).json({ error: 'Hustle not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/hustles/:id/milestones', async (req, res, next) => {
    try {
      const parsed = CreateMilestoneInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid milestone payload', details: parsed.error.flatten() });
        return;
      }
      const created = await store.createMilestone(req.params.id, parsed.data);
      if (!created) {
        res.status(404).json({ error: 'Hustle not found' });
        return;
      }
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/v1/milestones/:id/toggle', async (req, res, next) => {
    try {
      const updated = await store.toggleMilestone(req.params.id);
      if (!updated) {
        res.status(404).json({ error: 'Milestone not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/v1/milestones/:id', async (req, res, next) => {
    try {
      const removed = await store.deleteMilestone(req.params.id);
      if (!removed) {
        res.status(404).json({ error: 'Milestone not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/habits', async (req, res, next) => {
    try {
      const parsed = CreateHabitInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid habit payload', details: parsed.error.flatten() });
        return;
      }
      const created = await store.createHabit(parsed.data);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/v1/habits/:id', async (req, res, next) => {
    try {
      const ok = await store.archiveHabit(req.params.id);
      if (!ok) {
        res.status(404).json({ error: 'Habit not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/habit-logs', async (req, res, next) => {
    try {
      const parsed = UpsertHabitLogInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid habit check-in payload', details: parsed.error.flatten() });
        return;
      }
      if (parsed.data.status === 'frozen') {
        const state = await store.getState();
        const habit = state.habits.find((h) => h.id === parsed.data.habitId);
        if (!habit) {
          res.status(404).json({ error: 'Habit not found' });
          return;
        }
        const stats = computeHabitStreak(habit, state.habitLogs, parsed.data.localDate);
        const alreadyFrozenThatDay = state.habitLogs.some(
          (l) =>
            l.habitId === parsed.data.habitId &&
            l.localDate === parsed.data.localDate &&
            l.status === 'frozen'
        );
        if (!alreadyFrozenThatDay && stats.graceDaysRemainingThisMonth <= 0) {
          res.status(400).json({
            error: 'No exam/crunch grace days remaining this month for this habit.',
          });
          return;
        }
      }
      const log = await store.upsertHabitLog(parsed.data);
      res.status(201).json(log);
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/v1/habit-logs', async (req, res, next) => {
    try {
      const habitId = typeof req.query.habitId === 'string' ? req.query.habitId : '';
      const localDate = typeof req.query.localDate === 'string' ? req.query.localDate : '';
      if (!habitId || !LocalDateSchema.safeParse(localDate).success) {
        res.status(400).json({ error: 'habitId and YYYY-MM-DD localDate are required' });
        return;
      }
      await store.deleteHabitLog(habitId, localDate);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/focus-sessions', async (req, res, next) => {
    try {
      const parsed = CreateFocusSessionInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: 'Invalid focus session payload', details: parsed.error.flatten() });
        return;
      }
      const created = await store.createFocusSession(parsed.data);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[hustlehack-api] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
