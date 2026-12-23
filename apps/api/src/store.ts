import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import {
  type CreateFocusSessionInput,
  type CreateHabitInput,
  type CreateHustleInput,
  type CreateMilestoneInput,
  type FocusSession,
  type Habit,
  type HabitLog,
  type Hustle,
  type Milestone,
  type UpdateHustleInput,
  type UpdateProfileInput,
  type UpsertHabitLogInput,
  type UserProfile,
  getLocalDateString,
  shiftLocalDate,
} from '@hustlehack/shared';

export interface WorkspaceState {
  profile: UserProfile;
  hustles: Hustle[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focusSessions: FocusSession[];
}

export interface HustleHackStore {
  mode: 'postgres' | 'local-json';
  getState(): Promise<WorkspaceState>;
  updateProfile(input: UpdateProfileInput): Promise<UserProfile>;
  createHustle(input: CreateHustleInput): Promise<Hustle>;
  updateHustle(id: string, input: UpdateHustleInput): Promise<Hustle | null>;
  deleteHustle(id: string): Promise<boolean>;
  createMilestone(hustleId: string, input: CreateMilestoneInput): Promise<Milestone | null>;
  toggleMilestone(id: string): Promise<Milestone | null>;
  deleteMilestone(id: string): Promise<boolean>;
  createHabit(input: CreateHabitInput): Promise<Habit>;
  archiveHabit(id: string): Promise<boolean>;
  upsertHabitLog(input: UpsertHabitLogInput): Promise<HabitLog>;
  deleteHabitLog(habitId: string, localDate: string): Promise<boolean>;
  createFocusSession(input: CreateFocusSessionInput): Promise<FocusSession>;
}

const DEFAULT_USER_ID = '00000000-0000-4000-8000-000000000001';

function buildSeedState(): WorkspaceState {
  const tz = 'America/Los_Angeles';
  const today = getLocalDateString(new Date(), tz);
  const nowIso = new Date().toISOString();

  const h1 = '10000000-0000-4000-8000-000000000001';
  const h2 = '10000000-0000-4000-8000-000000000002';
  const h3 = '10000000-0000-4000-8000-000000000003';

  const hab1 = '20000000-0000-4000-8000-000000000001';
  const hab2 = '20000000-0000-4000-8000-000000000002';
  const hab3 = '20000000-0000-4000-8000-000000000003';
  const hab4 = '20000000-0000-4000-8000-000000000004';

  const habitLogs: HabitLog[] = [];
  for (let offset = 21; offset >= 1; offset--) {
    const d = shiftLocalDate(today, -offset);
    if (offset === 6) {
      // Exam crunch grace day on hab1
      habitLogs.push({
        id: crypto.randomUUID(),
        habitId: hab1,
        userId: DEFAULT_USER_ID,
        localDate: d,
        status: 'frozen',
        note: 'Finals crunch — streak freeze used',
        loggedAt: `${d}T21:00:00.000Z`,
      });
    } else if (offset !== 16) {
      habitLogs.push({
        id: crypto.randomUUID(),
        habitId: hab1,
        userId: DEFAULT_USER_ID,
        localDate: d,
        status: 'done',
        note: '',
        loggedAt: `${d}T20:15:00.000Z`,
      });
    }
    if (offset % 2 === 0 || offset <= 4) {
      habitLogs.push({
        id: crypto.randomUUID(),
        habitId: hab2,
        userId: DEFAULT_USER_ID,
        localDate: d,
        status: 'done',
        note: '',
        loggedAt: `${d}T22:00:00.000Z`,
      });
    }
    if (offset % 3 === 0) {
      habitLogs.push({
        id: crypto.randomUUID(),
        habitId: hab3,
        userId: DEFAULT_USER_ID,
        localDate: d,
        status: 'done',
        note: 'Posted changelog update',
        loggedAt: `${d}T19:00:00.000Z`,
      });
    }
    if (offset <= 8 && offset !== 5) {
      habitLogs.push({
        id: crypto.randomUUID(),
        habitId: hab4,
        userId: DEFAULT_USER_ID,
        localDate: d,
        status: 'done',
        note: '',
        loggedAt: `${d}T18:30:00.000Z`,
      });
    }
  }

  const makeSession = (
    daysAgo: number,
    hustleId: string,
    durationMinutes: number,
    reflection: string
  ): FocusSession => {
    const d = shiftLocalDate(today, -daysAgo);
    const start = new Date(`${d}T19:00:00.000Z`);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    return {
      id: crypto.randomUUID(),
      userId: DEFAULT_USER_ID,
      hustleId,
      durationMinutes,
      startedAt: start.toISOString(),
      endedAt: end.toISOString(),
      reflection,
    };
  };

  return {
    profile: {
      id: DEFAULT_USER_ID,
      email: 'builder@ejesse.com',
      username: 'jesse-builder',
      displayName: 'Jesse Campbell',
      timezone: tz,
      weeklyGoalMinutes: 420,
      reminderHour: 20,
      reminderEnabled: true,
    },
    hustles: [
      {
        id: h1,
        userId: DEFAULT_USER_ID,
        title: 'HustleHack MVP',
        description: 'Habit, streak, and focus sprint tracker for student & early-career builders.',
        category: 'SaaS',
        ecosystemTag: 'HustleHack',
        colorHex: '#0F766E',
        status: 'active',
        createdAt: nowIso,
        milestones: [
          {
            id: '30000000-0000-4000-8000-000000000001',
            hustleId: h1,
            title: 'Ship timezone-safe streak engine & unit tests',
            targetDate: shiftLocalDate(today, 3),
            completedAt: nowIso,
          },
          {
            id: '30000000-0000-4000-8000-000000000002',
            hustleId: h1,
            title: 'Onboard 20 campus beta builders',
            targetDate: shiftLocalDate(today, 14),
            completedAt: null,
          },
        ],
      },
      {
        id: h2,
        userId: DEFAULT_USER_ID,
        title: 'juicedUP Prompt Studio',
        description: 'Versioned Master Prompt Library workflows and evaluation benchmarks.',
        category: 'AI Tooling',
        ecosystemTag: 'juicedUP',
        colorHex: '#D97706',
        status: 'active',
        createdAt: nowIso,
        milestones: [
          {
            id: '30000000-0000-4000-8000-000000000003',
            hustleId: h2,
            title: 'Publish 10 starter builder templates',
            targetDate: shiftLocalDate(today, 10),
            completedAt: null,
          },
        ],
      },
      {
        id: h3,
        userId: DEFAULT_USER_ID,
        title: 'ejesse.com Creator Hub',
        description: 'Weekly build-in-public essays, consulting portal, and open-source starter kits.',
        category: 'Content',
        ecosystemTag: 'ejesse.com',
        colorHex: '#2563EB',
        status: 'active',
        createdAt: nowIso,
        milestones: [
          {
            id: '30000000-0000-4000-8000-000000000004',
            hustleId: h3,
            title: 'Write Q1 launch retrospective',
            targetDate: shiftLocalDate(today, 21),
            completedAt: null,
          },
        ],
      },
    ],
    habits: [
      {
        id: hab1,
        hustleId: h1,
        userId: DEFAULT_USER_ID,
        title: 'Ship 1 focused commit or PR',
        frequencyType: 'daily',
        targetPerWeek: 7,
        graceDaysPerMonth: 2,
        isArchived: false,
        createdAt: nowIso,
      },
      {
        id: hab2,
        hustleId: h2,
        userId: DEFAULT_USER_ID,
        title: 'Evaluate & refine 2 prompt templates',
        frequencyType: 'daily',
        targetPerWeek: 7,
        graceDaysPerMonth: 2,
        isArchived: false,
        createdAt: nowIso,
      },
      {
        id: hab3,
        hustleId: h3,
        userId: DEFAULT_USER_ID,
        title: 'Share a build-in-public progress update',
        frequencyType: 'weekly',
        targetPerWeek: 3,
        graceDaysPerMonth: 1,
        isArchived: false,
        createdAt: nowIso,
      },
      {
        id: hab4,
        hustleId: h1,
        userId: DEFAULT_USER_ID,
        title: '25-min deep work block before classes/work',
        frequencyType: 'daily',
        targetPerWeek: 7,
        graceDaysPerMonth: 2,
        isArchived: false,
        createdAt: nowIso,
      },
    ],
    habitLogs,
    focusSessions: [
      makeSession(0, h1, 45, 'Wired up Today checklist with optimistic check-ins and undo toast.'),
      makeSession(1, h2, 50, 'Audited Master Prompt Library schema and added starter presets.'),
      makeSession(2, h1, 25, 'Wrote DST and midnight boundary unit tests for streaks.'),
      makeSession(3, h3, 35, 'Drafted build-in-public launch thread for ejesse.com.'),
      makeSession(4, h1, 60, 'Built PostgreSQL schema and dual-mode API store.'),
    ],
  };
}

class LocalJsonStore implements HustleHackStore {
  mode: 'local-json' = 'local-json';
  private state: WorkspaceState;
  private filePath: string | null;

  constructor(filePath: string | null) {
    this.filePath = filePath;
    if (filePath && fs.existsSync(filePath)) {
      try {
        this.state = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as WorkspaceState;
        return;
      } catch {
        // Fall back to fresh seed if corrupted
      }
    }
    this.state = buildSeedState();
    this.persist();
  }

  private persist() {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  async getState(): Promise<WorkspaceState> {
    return structuredClone(this.state);
  }

  async updateProfile(input: UpdateProfileInput): Promise<UserProfile> {
    this.state.profile = { ...this.state.profile, ...input };
    this.persist();
    return structuredClone(this.state.profile);
  }

  async createHustle(input: CreateHustleInput): Promise<Hustle> {
    const hustle: Hustle = {
      id: crypto.randomUUID(),
      userId: this.state.profile.id,
      title: input.title,
      description: input.description ?? '',
      category: input.category ?? 'SaaS',
      ecosystemTag: input.ecosystemTag ?? 'HustleHack',
      colorHex: input.colorHex ?? '#0F766E',
      status: 'active',
      createdAt: new Date().toISOString(),
      milestones: [],
    };
    this.state.hustles.unshift(hustle);
    this.persist();
    return structuredClone(hustle);
  }

  async updateHustle(id: string, input: UpdateHustleInput): Promise<Hustle | null> {
    const target = this.state.hustles.find((h) => h.id === id);
    if (!target) return null;
    Object.assign(target, input);
    this.persist();
    return structuredClone(target);
  }

  async deleteHustle(id: string): Promise<boolean> {
    const before = this.state.hustles.length;
    this.state.hustles = this.state.hustles.filter((h) => h.id !== id);
    if (this.state.hustles.length === before) return false;
    const removedHabits = new Set(
      this.state.habits.filter((hb) => hb.hustleId === id).map((hb) => hb.id)
    );
    this.state.habits = this.state.habits.filter((hb) => hb.hustleId !== id);
    this.state.habitLogs = this.state.habitLogs.filter((l) => !removedHabits.has(l.habitId));
    this.state.focusSessions = this.state.focusSessions.filter((s) => s.hustleId !== id);
    this.persist();
    return true;
  }

  async createMilestone(
    hustleId: string,
    input: CreateMilestoneInput
  ): Promise<Milestone | null> {
    const hustle = this.state.hustles.find((h) => h.id === hustleId);
    if (!hustle) return null;
    const milestone: Milestone = {
      id: crypto.randomUUID(),
      hustleId,
      title: input.title,
      targetDate: input.targetDate ?? null,
      completedAt: null,
    };
    hustle.milestones.push(milestone);
    this.persist();
    return structuredClone(milestone);
  }

  async toggleMilestone(id: string): Promise<Milestone | null> {
    for (const hustle of this.state.hustles) {
      const m = hustle.milestones.find((item) => item.id === id);
      if (m) {
        m.completedAt = m.completedAt ? null : new Date().toISOString();
        this.persist();
        return structuredClone(m);
      }
    }
    return null;
  }

  async deleteMilestone(id: string): Promise<boolean> {
    for (const hustle of this.state.hustles) {
      const before = hustle.milestones.length;
      hustle.milestones = hustle.milestones.filter((m) => m.id !== id);
      if (hustle.milestones.length !== before) {
        this.persist();
        return true;
      }
    }
    return false;
  }

  async createHabit(input: CreateHabitInput): Promise<Habit> {
    const habit: Habit = {
      id: crypto.randomUUID(),
      hustleId: input.hustleId,
      userId: this.state.profile.id,
      title: input.title,
      frequencyType: input.frequencyType ?? 'daily',
      targetPerWeek: input.frequencyType === 'daily' ? 7 : input.targetPerWeek ?? 3,
      graceDaysPerMonth: input.graceDaysPerMonth ?? 2,
      isArchived: false,
      createdAt: new Date().toISOString(),
    };
    this.state.habits.unshift(habit);
    this.persist();
    return structuredClone(habit);
  }

  async archiveHabit(id: string): Promise<boolean> {
    const target = this.state.habits.find((h) => h.id === id);
    if (!target) return false;
    target.isArchived = true;
    this.persist();
    return true;
  }

  async upsertHabitLog(input: UpsertHabitLogInput): Promise<HabitLog> {
    const existing = this.state.habitLogs.find(
      (l) => l.habitId === input.habitId && l.localDate === input.localDate
    );
    if (existing) {
      existing.status = input.status;
      existing.note = input.note ?? '';
      existing.loggedAt = new Date().toISOString();
      this.persist();
      return structuredClone(existing);
    }
    const created: HabitLog = {
      id: crypto.randomUUID(),
      habitId: input.habitId,
      userId: this.state.profile.id,
      localDate: input.localDate,
      status: input.status,
      note: input.note ?? '',
      loggedAt: new Date().toISOString(),
    };
    this.state.habitLogs.push(created);
    this.persist();
    return structuredClone(created);
  }

  async deleteHabitLog(habitId: string, localDate: string): Promise<boolean> {
    const before = this.state.habitLogs.length;
    this.state.habitLogs = this.state.habitLogs.filter(
      (l) => !(l.habitId === habitId && l.localDate === localDate)
    );
    if (this.state.habitLogs.length === before) return false;
    this.persist();
    return true;
  }

  async createFocusSession(input: CreateFocusSessionInput): Promise<FocusSession> {
    const session: FocusSession = {
      id: crypto.randomUUID(),
      userId: this.state.profile.id,
      hustleId: input.hustleId,
      durationMinutes: input.durationMinutes,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      reflection: input.reflection ?? '',
    };
    this.state.focusSessions.unshift(session);
    if (input.autoCheckHabitId && input.localDate) {
      await this.upsertHabitLog({
        habitId: input.autoCheckHabitId,
        localDate: input.localDate,
        status: 'done',
        note: input.reflection ? `Focus sprint: ${input.reflection}` : 'Completed via Focus Sprint',
      });
    } else {
      this.persist();
    }
    return structuredClone(session);
  }
}

class PostgresStore implements HustleHackStore {
  mode: 'postgres' = 'postgres';
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    this.pool = new pg.Pool({ connectionString: databaseUrl });
  }

  private async ensureDefaultUser(): Promise<UserProfile> {
    const res = await this.pool.query(
      `SELECT id, email, username, display_name, timezone, weekly_goal_minutes, reminder_hour, reminder_enabled
       FROM users WHERE id = $1`,
      [DEFAULT_USER_ID]
    );
    if (res.rows[0]) {
      const r = res.rows[0];
      return {
        id: r.id,
        email: r.email,
        username: r.username,
        displayName: r.display_name,
        timezone: r.timezone,
        weeklyGoalMinutes: r.weekly_goal_minutes,
        reminderHour: r.reminder_hour,
        reminderEnabled: r.reminder_enabled,
      };
    }
    const inserted = await this.pool.query(
      `INSERT INTO users (id, email, username, display_name, timezone, weekly_goal_minutes, reminder_hour, reminder_enabled)
       VALUES ($1, 'builder@ejesse.com', 'jesse-builder', 'Jesse Campbell', 'America/Los_Angeles', 420, 20, TRUE)
       RETURNING id, email, username, display_name, timezone, weekly_goal_minutes, reminder_hour, reminder_enabled`,
      [DEFAULT_USER_ID]
    );
    const r = inserted.rows[0];
    return {
      id: r.id,
      email: r.email,
      username: r.username,
      displayName: r.display_name,
      timezone: r.timezone,
      weeklyGoalMinutes: r.weekly_goal_minutes,
      reminderHour: r.reminder_hour,
      reminderEnabled: r.reminder_enabled,
    };
  }

  async getState(): Promise<WorkspaceState> {
    const profile = await this.ensureDefaultUser();
    const [hustlesRes, milestonesRes, habitsRes, logsRes, sessionsRes] = await Promise.all([
      this.pool.query(
        `SELECT * FROM hustles WHERE user_id = $1 ORDER BY created_at DESC`,
        [profile.id]
      ),
      this.pool.query(
        `SELECT m.* FROM milestones m JOIN hustles h ON h.id = m.hustle_id WHERE h.user_id = $1 ORDER BY m.created_at ASC`,
        [profile.id]
      ),
      this.pool.query(
        `SELECT * FROM habits WHERE user_id = $1 ORDER BY created_at DESC`,
        [profile.id]
      ),
      this.pool.query(
        `SELECT id, habit_id, user_id, to_char(local_date, 'YYYY-MM-DD') AS local_date, status, note, logged_at
         FROM habit_logs WHERE user_id = $1 ORDER BY local_date DESC`,
        [profile.id]
      ),
      this.pool.query(
        `SELECT * FROM focus_sessions WHERE user_id = $1 ORDER BY started_at DESC LIMIT 100`,
        [profile.id]
      ),
    ]);

    const milestonesByHustle = new Map<string, Milestone[]>();
    for (const r of milestonesRes.rows) {
      const list = milestonesByHustle.get(r.hustle_id) ?? [];
      list.push({
        id: r.id,
        hustleId: r.hustle_id,
        title: r.title,
        targetDate: r.target_date ? String(r.target_date).slice(0, 10) : null,
        completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
      });
      milestonesByHustle.set(r.hustle_id, list);
    }

    return {
      profile,
      hustles: hustlesRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        title: r.title,
        description: r.description,
        category: r.category,
        ecosystemTag: r.ecosystem_tag,
        colorHex: r.color_hex,
        status: r.status,
        createdAt: new Date(r.created_at).toISOString(),
        milestones: milestonesByHustle.get(r.id) ?? [],
      })),
      habits: habitsRes.rows.map((r) => ({
        id: r.id,
        hustleId: r.hustle_id,
        userId: r.user_id,
        title: r.title,
        frequencyType: r.frequency_type,
        targetPerWeek: r.target_per_week,
        graceDaysPerMonth: r.grace_days_per_month,
        isArchived: r.is_archived,
        createdAt: new Date(r.created_at).toISOString(),
      })),
      habitLogs: logsRes.rows.map((r) => ({
        id: r.id,
        habitId: r.habit_id,
        userId: r.user_id,
        localDate: r.local_date,
        status: r.status,
        note: r.note,
        loggedAt: new Date(r.logged_at).toISOString(),
      })),
      focusSessions: sessionsRes.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        hustleId: r.hustle_id,
        durationMinutes: r.duration_minutes,
        startedAt: new Date(r.started_at).toISOString(),
        endedAt: new Date(r.ended_at).toISOString(),
        reflection: r.reflection,
      })),
    };
  }

  async updateProfile(input: UpdateProfileInput): Promise<UserProfile> {
    const current = await this.ensureDefaultUser();
    const next = { ...current, ...input };
    await this.pool.query(
      `UPDATE users SET display_name=$1, timezone=$2, weekly_goal_minutes=$3, reminder_hour=$4, reminder_enabled=$5, updated_at=NOW()
       WHERE id=$6`,
      [
        next.displayName,
        next.timezone,
        next.weeklyGoalMinutes,
        next.reminderHour,
        next.reminderEnabled,
        current.id,
      ]
    );
    return next;
  }

  async createHustle(input: CreateHustleInput): Promise<Hustle> {
    const profile = await this.ensureDefaultUser();
    const res = await this.pool.query(
      `INSERT INTO hustles (user_id, title, description, category, ecosystem_tag, color_hex)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        profile.id,
        input.title,
        input.description ?? '',
        input.category ?? 'SaaS',
        input.ecosystemTag ?? 'HustleHack',
        input.colorHex ?? '#0F766E',
      ]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      userId: r.user_id,
      title: r.title,
      description: r.description,
      category: r.category,
      ecosystemTag: r.ecosystem_tag,
      colorHex: r.color_hex,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      milestones: [],
    };
  }

  async updateHustle(id: string, input: UpdateHustleInput): Promise<Hustle | null> {
    const existing = await this.pool.query(`SELECT * FROM hustles WHERE id=$1 AND user_id=$2`, [
      id,
      DEFAULT_USER_ID,
    ]);
    if (!existing.rows[0]) return null;
    const cur = existing.rows[0];
    const res = await this.pool.query(
      `UPDATE hustles SET title=$1, description=$2, category=$3, ecosystem_tag=$4, color_hex=$5, status=$6, updated_at=NOW()
       WHERE id=$7 AND user_id=$8 RETURNING *`,
      [
        input.title ?? cur.title,
        input.description ?? cur.description,
        input.category ?? cur.category,
        input.ecosystemTag ?? cur.ecosystem_tag,
        input.colorHex ?? cur.color_hex,
        input.status ?? cur.status,
        id,
        DEFAULT_USER_ID,
      ]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      userId: r.user_id,
      title: r.title,
      description: r.description,
      category: r.category,
      ecosystemTag: r.ecosystem_tag,
      colorHex: r.color_hex,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      milestones: [],
    };
  }

  async deleteHustle(id: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM hustles WHERE id=$1 AND user_id=$2`, [
      id,
      DEFAULT_USER_ID,
    ]);
    return (res.rowCount ?? 0) > 0;
  }

  async createMilestone(
    hustleId: string,
    input: CreateMilestoneInput
  ): Promise<Milestone | null> {
    const res = await this.pool.query(
      `INSERT INTO milestones (hustle_id, title, target_date) VALUES ($1, $2, $3) RETURNING *`,
      [hustleId, input.title, input.targetDate ?? null]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      hustleId: r.hustle_id,
      title: r.title,
      targetDate: r.target_date ? String(r.target_date).slice(0, 10) : null,
      completedAt: null,
    };
  }

  async toggleMilestone(id: string): Promise<Milestone | null> {
    const res = await this.pool.query(
      `UPDATE milestones SET completed_at = CASE WHEN completed_at IS NULL THEN NOW() ELSE NULL END
       WHERE id=$1 RETURNING *`,
      [id]
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: r.id,
      hustleId: r.hustle_id,
      title: r.title,
      targetDate: r.target_date ? String(r.target_date).slice(0, 10) : null,
      completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
    };
  }

  async deleteMilestone(id: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM milestones WHERE id=$1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async createHabit(input: CreateHabitInput): Promise<Habit> {
    const res = await this.pool.query(
      `INSERT INTO habits (hustle_id, user_id, title, frequency_type, target_per_week, grace_days_per_month)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [
        input.hustleId,
        DEFAULT_USER_ID,
        input.title,
        input.frequencyType ?? 'daily',
        input.frequencyType === 'daily' ? 7 : input.targetPerWeek ?? 3,
        input.graceDaysPerMonth ?? 2,
      ]
    );
    const r = res.rows[0];
    return {
      id: r.id,
      hustleId: r.hustle_id,
      userId: r.user_id,
      title: r.title,
      frequencyType: r.frequency_type,
      targetPerWeek: r.target_per_week,
      graceDaysPerMonth: r.grace_days_per_month,
      isArchived: r.is_archived,
      createdAt: new Date(r.created_at).toISOString(),
    };
  }

  async archiveHabit(id: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE habits SET is_archived = TRUE WHERE id=$1 AND user_id=$2`,
      [id, DEFAULT_USER_ID]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async upsertHabitLog(input: UpsertHabitLogInput): Promise<HabitLog> {
    const res = await this.pool.query(
      `INSERT INTO habit_logs (habit_id, user_id, local_date, status, note)
       VALUES ($1, $2, $3::date, $4, $5)
       ON CONFLICT (habit_id, local_date)
       DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, logged_at = NOW()
       RETURNING id, habit_id, user_id, to_char(local_date, 'YYYY-MM-DD') AS local_date, status, note, logged_at`,
      [input.habitId, DEFAULT_USER_ID, input.localDate, input.status, input.note ?? '']
    );
    const r = res.rows[0];
    return {
      id: r.id,
      habitId: r.habit_id,
      userId: r.user_id,
      localDate: r.local_date,
      status: r.status,
      note: r.note,
      loggedAt: new Date(r.logged_at).toISOString(),
    };
  }

  async deleteHabitLog(habitId: string, localDate: string): Promise<boolean> {
    const res = await this.pool.query(
      `DELETE FROM habit_logs WHERE habit_id=$1 AND user_id=$2 AND local_date=$3::date`,
      [habitId, DEFAULT_USER_ID, localDate]
    );
    return (res.rowCount ?? 0) > 0;
  }

  async createFocusSession(input: CreateFocusSessionInput): Promise<FocusSession> {
    const res = await this.pool.query(
      `INSERT INTO focus_sessions (user_id, hustle_id, duration_minutes, started_at, ended_at, reflection)
       VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6) RETURNING *`,
      [
        DEFAULT_USER_ID,
        input.hustleId,
        input.durationMinutes,
        input.startedAt,
        input.endedAt,
        input.reflection ?? '',
      ]
    );
    if (input.autoCheckHabitId && input.localDate) {
      await this.upsertHabitLog({
        habitId: input.autoCheckHabitId,
        localDate: input.localDate,
        status: 'done',
        note: input.reflection ? `Focus sprint: ${input.reflection}` : 'Completed via Focus Sprint',
      });
    }
    const r = res.rows[0];
    return {
      id: r.id,
      userId: r.user_id,
      hustleId: r.hustle_id,
      durationMinutes: r.duration_minutes,
      startedAt: new Date(r.started_at).toISOString(),
      endedAt: new Date(r.ended_at).toISOString(),
      reflection: r.reflection,
    };
  }
}

export function createStore(options?: {
  databaseUrl?: string;
  localFilePath?: string | null;
}): HustleHackStore {
  if (options?.databaseUrl) {
    return new PostgresStore(options.databaseUrl);
  }
  return new LocalJsonStore(options?.localFilePath ?? null);
}
