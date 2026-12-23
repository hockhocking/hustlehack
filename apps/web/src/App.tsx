import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  Check,
  CheckSquare,
  Flame,
  FolderKanban,
  Moon,
  Plus,
  Settings,
  Snowflake,
  Sun,
  Timer,
  Trash2,
} from 'lucide-react';
import type { EcosystemTag, Hustle } from '@hustlehack/shared';
import { api, type BootstrapPayload } from './api';
import { FocusView } from './components/FocusView';
import { ModalDialog } from './components/ModalDialog';
import { ProgressView } from './components/ProgressView';

type Tab = 'today' | 'hustles' | 'focus' | 'progress' | 'settings';

const TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const HUSTLE_COLORS = ['#0F766E', '#D97706', '#2563EB', '#BE123C', '#4D7C0F'];
const ECOSYSTEM_TAGS: EcosystemTag[] = ['HustleHack', 'juicedUP', 'ejesse.com', 'Independent'];

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dayMode, setDayMode] = useState<'today' | 'yesterday'>('today');
  const [toast, setToast] = useState<{
    message: string;
    undoAction?: () => Promise<void>;
  } | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('hustlehack.theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  // Modals
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [hustleModalOpen, setHustleModalOpen] = useState(false);

  // New Habit form state
  const [habitTitle, setHabitTitle] = useState('');
  const [habitHustleId, setHabitHustleId] = useState('');
  const [habitFreq, setHabitFreq] = useState<'daily' | 'weekly'>('daily');
  const [habitTarget, setHabitTarget] = useState(3);
  const [habitGrace, setHabitGrace] = useState(2);

  // New Hustle form state
  const [hustleTitle, setHustleTitle] = useState('');
  const [hustleDesc, setHustleDesc] = useState('');
  const [hustleCategory, setHustleCategory] = useState('SaaS');
  const [hustleEco, setHustleEco] = useState<EcosystemTag>('HustleHack');
  const [hustleColor, setHustleColor] = useState('#0F766E');

  // Inline milestone drafts keyed by hustleId
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('hustlehack.theme', theme);
  }, [theme]);

  const showToast = useCallback((message: string, undoAction?: () => Promise<void>) => {
    setToast({ message, undoAction });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refresh = useCallback(async () => {
    try {
      const payload = await api.bootstrap();
      setData(payload);
      setError(null);
      setHabitHustleId((prev) => prev || payload.hustles[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load HustleHack workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeDate = data
    ? dayMode === 'today'
      ? data.todayLocalDate
      : data.yesterdayLocalDate
    : '';

  const hustleById = useMemo(() => {
    const map = new Map<string, Hustle>();
    for (const h of data?.hustles ?? []) map.set(h.id, h);
    return map;
  }, [data?.hustles]);

  // Sort habits incomplete-first for Today view
  const sortedHabits = useMemo(() => {
    if (!data) return [];
    const statusFor = (habitId: string) => {
      const stats = data.streakByHabitId[habitId];
      if (!stats) return 'pending';
      return dayMode === 'today' ? stats.todayStatus : stats.yesterdayStatus;
    };
    const rank = (s: string) => (s === 'pending' ? 0 : s === 'frozen' ? 1 : 2);
    return [...data.habits].sort((a, b) => rank(statusFor(a.id)) - rank(statusFor(b.id)));
  }, [data, dayMode]);

  const handleToggleHabit = async (habitId: string, currentStatus: 'done' | 'frozen' | 'pending') => {
    if (!activeDate) return;
    try {
      if (currentStatus === 'done' || currentStatus === 'frozen') {
        await api.deleteHabitLog(habitId, activeDate);
        await refresh();
        showToast('Check-in removed', async () => {
          await api.upsertHabitLog({
            habitId,
            localDate: activeDate,
            status: currentStatus,
            note: '',
          });
          await refresh();
        });
      } else {
        await api.upsertHabitLog({ habitId, localDate: activeDate, status: 'done', note: '' });
        await refresh();
        showToast('Habit checked off — streak protected!', async () => {
          await api.deleteHabitLog(habitId, activeDate);
          await refresh();
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update check-in');
    }
  };

  const handleFreezeHabit = async (habitId: string) => {
    if (!activeDate) return;
    try {
      await api.upsertHabitLog({
        habitId,
        localDate: activeDate,
        status: 'frozen',
        note: 'Exam / crunch grace day',
      });
      await refresh();
      showToast('Exam/crunch freeze applied — streak stays intact.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not apply freeze');
    }
  };

  const handleCreateHabit = async (e: FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim() || !habitHustleId) return;
    try {
      await api.createHabit({
        hustleId: habitHustleId,
        title: habitTitle.trim(),
        frequencyType: habitFreq,
        targetPerWeek: habitFreq === 'daily' ? 7 : habitTarget,
        graceDaysPerMonth: habitGrace,
      });
      setHabitTitle('');
      setHabitModalOpen(false);
      await refresh();
      showToast('New habit added to Today.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create habit');
    }
  };

  const handleCreateHustle = async (e: FormEvent) => {
    e.preventDefault();
    if (!hustleTitle.trim()) return;
    try {
      await api.createHustle({
        title: hustleTitle.trim(),
        description: hustleDesc.trim(),
        category: hustleCategory.trim() || 'SaaS',
        ecosystemTag: hustleEco,
        colorHex: hustleColor,
      });
      setHustleTitle('');
      setHustleDesc('');
      setHustleModalOpen(false);
      await refresh();
      showToast('Hustle created.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create hustle');
    }
  };

  const handleAddMilestone = async (hustleId: string) => {
    const title = (milestoneDrafts[hustleId] ?? '').trim();
    if (!title) return;
    try {
      await api.createMilestone(hustleId, { title });
      setMilestoneDrafts((prev) => ({ ...prev, [hustleId]: '' }));
      await refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add milestone');
    }
  };

  const navItems: { id: Tab; label: string; icon: typeof CheckSquare }[] = [
    { id: 'today', label: 'Today', icon: CheckSquare },
    { id: 'hustles', label: 'Hustles', icon: FolderKanban },
    { id: 'focus', label: 'Focus', icon: Timer },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  if (loading) {
    return (
      <main className="main-area">
        <p className="page-subtitle">Loading HustleHack workspace...</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="main-area">
        <div className="panel">
          <h1 className="page-title">HustleHack API unreachable</h1>
          <p className="page-subtitle">{error ?? 'Check that the Node API server is running.'}</p>
          <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            HH
          </div>
          <div className="brand-text">
            <span className="brand-name">HustleHack</span>
            <span className="brand-sub">juicedUP · ejesse.com</span>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-btn"
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => setTab(item.id)}
              >
                <Icon size={17} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>
          <div className="eco-strip">
            <span>Storage: {data.storageMode === 'postgres' ? 'PostgreSQL' : 'Local Seeded'}</span>
            <div className="eco-links">
              <a href="https://ejesse.com" target="_blank" rel="noreferrer">
                ejesse.com
              </a>
              <a href="https://prompts.ejesse.com" target="_blank" rel="noreferrer">
                Prompt Studio
              </a>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {tab === 'today' && (
          <section aria-labelledby="today-heading">
            <div className="page-header">
              <div>
                <h1 id="today-heading" className="page-title">
                  {dayMode === 'today' ? 'Today' : 'Yesterday (24h Grace)'}
                </h1>
                <p className="page-subtitle">
                  {activeDate} · {data.profile.timezone}
                </p>
              </div>
              <div className="header-actions">
                <div className="segmented" role="group" aria-label="Choose day">
                  <button
                    type="button"
                    aria-pressed={dayMode === 'today'}
                    onClick={() => setDayMode('today')}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    aria-pressed={dayMode === 'yesterday'}
                    onClick={() => setDayMode('yesterday')}
                  >
                    Yesterday
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setHabitModalOpen(true)}
                >
                  <Plus size={16} />
                  New Habit
                </button>
              </div>
            </div>

            <div className="kpi-strip">
              <div className="kpi-card">
                <div className="kpi-label">Today&apos;s Check-ins</div>
                <div className="kpi-value">
                  {data.summary.todayDoneCount}/{data.summary.totalActiveHabits}
                </div>
                <div className="kpi-hint">
                  {data.summary.todayFrozenCount > 0
                    ? `${data.summary.todayFrozenCount} exam freeze active`
                    : 'Tap any habit to mark done'}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Top Streak</div>
                <div className="kpi-value">{data.summary.bestCurrentStreak}d</div>
                <div className="kpi-hint">Longest: {data.summary.bestLongestStreak}d</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Weekly Focus</div>
                <div className="kpi-value">
                  {(data.summary.weeklyFocusMinutes / 60).toFixed(1)}h
                </div>
                <div className="kpi-hint">
                  Goal: {(data.summary.weeklyGoalMinutes / 60).toFixed(1)}h / week
                </div>
              </div>
            </div>

            <div className="habit-list">
              {sortedHabits.map((habit) => {
                const stats = data.streakByHabitId[habit.id];
                const status =
                  dayMode === 'today'
                    ? stats?.todayStatus ?? 'pending'
                    : stats?.yesterdayStatus ?? 'pending';
                const hustle = hustleById.get(habit.hustleId);

                return (
                  <article
                    key={habit.id}
                    className={`habit-row ${status === 'done' ? 'is-done' : ''}`}
                  >
                    <div className="habit-left">
                      <button
                        type="button"
                        className={`check-btn ${status}`}
                        aria-label={`Mark "${habit.title}" ${status === 'pending' ? 'complete' : 'incomplete'}`}
                        onClick={() => void handleToggleHabit(habit.id, status)}
                      >
                        {status === 'frozen' ? <Snowflake size={18} /> : <Check size={20} />}
                      </button>

                      <div className="habit-meta">
                        <p className="habit-title">{habit.title}</p>
                        <div className="habit-tags">
                          <span>
                            <span
                              className="hustle-dot"
                              style={{ background: hustle?.colorHex ?? '#0F766E' }}
                            />
                            {hustle?.title ?? 'Side Hustle'}
                          </span>
                          <span className="streak-chip">
                            <Flame size={12} style={{ verticalAlign: '-1px', marginRight: 3 }} />
                            {stats?.currentStreak ?? 0}
                            {habit.frequencyType === 'weekly' ? 'w' : 'd'}
                          </span>
                          {habit.frequencyType === 'weekly' && (
                            <span className="eco-badge">
                              {stats?.completedThisWeek ?? 0}/{habit.targetPerWeek} this wk
                            </span>
                          )}
                          {status === 'frozen' && <span className="freeze-chip">Frozen</span>}
                        </div>
                      </div>
                    </div>

                    <div className="habit-actions">
                      {status === 'pending' && (stats?.graceDaysRemainingThisMonth ?? 0) > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          title={`Use 1 of ${stats?.graceDaysRemainingThisMonth} monthly exam/crunch freezes`}
                          onClick={() => void handleFreezeHabit(habit.id)}
                        >
                          <Snowflake size={14} />
                          Freeze ({stats?.graceDaysRemainingThisMonth})
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Archive "${habit.title}"`}
                        onClick={async () => {
                          await api.archiveHabit(habit.id);
                          await refresh();
                          showToast('Habit archived.');
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'hustles' && (
          <section aria-labelledby="hustles-heading">
            <div className="page-header">
              <div>
                <h1 id="hustles-heading" className="page-title">
                  Hustles &amp; Milestones
                </h1>
                <p className="page-subtitle">
                  Cap active side projects at 5 so you actually ship. Tagged across juicedUP &amp; ejesse.com.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setHustleModalOpen(true)}
              >
                <Plus size={16} />
                New Hustle
              </button>
            </div>

            <div className="hustle-grid">
              {data.hustles.map((hustle) => {
                const doneMilestones = hustle.milestones.filter((m) => m.completedAt).length;
                return (
                  <article key={hustle.id} className="hustle-card">
                    <div className="hustle-card-top">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="hustle-dot"
                            style={{ background: hustle.colorHex, width: 10, height: 10 }}
                          />
                          <h2 className="panel-title">{hustle.title}</h2>
                        </div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                          <span className="eco-badge">{hustle.ecosystemTag}</span>
                          <span className="eco-badge">{hustle.category}</span>
                        </div>
                      </div>
                      <select
                        aria-label={`Status for ${hustle.title}`}
                        className="select"
                        style={{ width: 'auto', minHeight: 32, padding: '2px 8px', fontSize: 12.5 }}
                        value={hustle.status}
                        onChange={async (e) => {
                          await api.updateHustle(hustle.id, {
                            status: e.target.value as Hustle['status'],
                          });
                          await refresh();
                        }}
                      >
                        <option value="active">Active</option>
                        <option value="paused">Paused</option>
                        <option value="shipped">Shipped</option>
                      </select>
                    </div>

                    {hustle.description && (
                      <p className="page-subtitle" style={{ margin: 0 }}>
                        {hustle.description}
                      </p>
                    )}

                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: 'var(--ink-muted)',
                          marginBottom: 8,
                        }}
                      >
                        MILESTONES ({doneMilestones}/{hustle.milestones.length})
                      </div>
                      <ul className="milestone-list">
                        {hustle.milestones.map((m) => (
                          <li key={m.id} className="milestone-item">
                            <button
                              type="button"
                              className={`milestone-toggle ${m.completedAt ? 'milestone-done' : ''}`}
                              onClick={async () => {
                                await api.toggleMilestone(m.id);
                                await refresh();
                              }}
                            >
                              <Check
                                size={15}
                                color={m.completedAt ? 'var(--accent)' : 'var(--ink-muted)'}
                              />
                              <span>{m.title}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Delete milestone ${m.title}`}
                              onClick={async () => {
                                await api.deleteMilestone(m.id);
                                await refresh();
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <form
                      style={{ display: 'flex', gap: 6, marginTop: 'auto' }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddMilestone(hustle.id);
                      }}
                    >
                      <input
                        className="input"
                        style={{ minHeight: 34, fontSize: 13 }}
                        placeholder="Add milestone..."
                        value={milestoneDrafts[hustle.id] ?? ''}
                        onChange={(e) =>
                          setMilestoneDrafts((prev) => ({
                            ...prev,
                            [hustle.id]: e.target.value,
                          }))
                        }
                      />
                      <button type="submit" className="btn btn-sm">
                        Add
                      </button>
                    </form>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'focus' && (
          <FocusView
            hustles={data.hustles}
            habits={data.habits}
            sessions={data.focusSessions}
            todayLocalDate={data.todayLocalDate}
            onLogSession={async (payload) => {
              await api.createFocusSession(payload);
              await refresh();
              showToast(`Logged ${payload.durationMinutes}m focus sprint!`);
            }}
          />
        )}

        {tab === 'progress' && (
          <ProgressView
            profile={data.profile}
            hustles={data.hustles}
            heatmap={data.heatmap}
            weeklyBuckets={data.weeklyBuckets}
            summary={data.summary}
          />
        )}

        {tab === 'settings' && (
          <section aria-labelledby="settings-heading">
            <div className="page-header">
              <div>
                <h1 id="settings-heading" className="page-title">
                  Settings &amp; Ecosystem
                </h1>
                <p className="page-subtitle">
                  Configure your timezone-safe streak clock, weekly goal, and ejesse.com links.
                </p>
              </div>
            </div>

            <form
              className="panel form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                await api.updateProfile({
                  displayName: String(fd.get('displayName') ?? data.profile.displayName),
                  timezone: String(fd.get('timezone') ?? data.profile.timezone),
                  weeklyGoalMinutes: Math.round(
                    Number(fd.get('weeklyGoalHours') ?? 7) * 60
                  ),
                  reminderHour: Number(fd.get('reminderHour') ?? 20),
                  reminderEnabled: fd.get('reminderEnabled') === 'on',
                });
                await refresh();
                showToast('Profile settings saved.');
              }}
            >
              <div className="field-row">
                <div className="field">
                  <label htmlFor="set-name">Display Name</label>
                  <input
                    id="set-name"
                    name="displayName"
                    className="input"
                    defaultValue={data.profile.displayName}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="set-tz">IANA Timezone</label>
                  <select
                    id="set-tz"
                    name="timezone"
                    className="select"
                    defaultValue={data.profile.timezone}
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="set-goal">Weekly Focus Goal (hours)</label>
                  <input
                    id="set-goal"
                    name="weeklyGoalHours"
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    className="input"
                    defaultValue={data.profile.weeklyGoalMinutes / 60}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="set-rem">Evening Nudge Hour (0–23)</label>
                  <input
                    id="set-rem"
                    name="reminderHour"
                    type="number"
                    min={0}
                    max={23}
                    className="input"
                    defaultValue={data.profile.reminderHour}
                    required
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                <input
                  type="checkbox"
                  name="reminderEnabled"
                  defaultChecked={data.profile.reminderEnabled}
                />
                Enable evening reminder &amp; Sunday recap digest
              </label>

              <div>
                <button type="submit" className="btn btn-primary">
                  Save Settings
                </button>
              </div>
            </form>

            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">juicedUP · HustleHack · ejesse.com Ecosystem</h2>
              </div>
              <p className="page-subtitle" style={{ marginBottom: 12 }}>
                Connected builder surfaces in the ecosystem:
              </p>
              <div className="header-actions">
                <a className="btn btn-sm" href="https://ejesse.com" target="_blank" rel="noreferrer">
                  ejesse.com Portal
                </a>
                <a
                  className="btn btn-sm"
                  href="https://prompts.ejesse.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  Master Prompt Library
                </a>
                <a
                  className="btn btn-sm"
                  href="https://github.com/hockhocking/juicedUP-repo"
                  target="_blank"
                  rel="noreferrer"
                >
                  juicedUP GitHub Repo
                </a>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => setTab(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* New Habit Modal */}
      <ModalDialog
        open={habitModalOpen}
        title="Add a Side-Hustle Habit"
        onClose={() => setHabitModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleCreateHabit}>
          <div className="field">
            <label htmlFor="new-habit-title">Habit Title</label>
            <input
              id="new-habit-title"
              className="input"
              placeholder="e.g. Ship 1 commit, 30m coding, or 2 outreach DMs"
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="new-habit-hustle">Linked Hustle</label>
            <select
              id="new-habit-hustle"
              className="select"
              value={habitHustleId}
              onChange={(e) => setHabitHustleId(e.target.value)}
              required
            >
              {data.hustles.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title} ({h.ecosystemTag})
                </option>
              ))}
            </select>
          </div>

          <div className="field-row">
            <div className="field">
              <label htmlFor="new-habit-freq">Cadence</label>
              <select
                id="new-habit-freq"
                className="select"
                value={habitFreq}
                onChange={(e) => setHabitFreq(e.target.value as 'daily' | 'weekly')}
              >
                <option value="daily">Daily</option>
                <option value="weekly">N times / week</option>
              </select>
            </div>
            {habitFreq === 'weekly' ? (
              <div className="field">
                <label htmlFor="new-habit-target">Days per week</label>
                <input
                  id="new-habit-target"
                  className="input"
                  type="number"
                  min={1}
                  max={6}
                  value={habitTarget}
                  onChange={(e) => setHabitTarget(Number(e.target.value))}
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="new-habit-grace">Monthly Exam Freezes</label>
                <input
                  id="new-habit-grace"
                  className="input"
                  type="number"
                  min={0}
                  max={6}
                  value={habitGrace}
                  onChange={(e) => setHabitGrace(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setHabitModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Habit
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* New Hustle Modal */}
      <ModalDialog
        open={hustleModalOpen}
        title="Launch a New Hustle"
        onClose={() => setHustleModalOpen(false)}
      >
        <form className="form-stack" onSubmit={handleCreateHustle}>
          <div className="field">
            <label htmlFor="new-hustle-title">Project Name</label>
            <input
              id="new-hustle-title"
              className="input"
              placeholder="e.g. Campus Study Buddy SaaS"
              value={hustleTitle}
              onChange={(e) => setHustleTitle(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="new-hustle-desc">One-line goal</label>
            <textarea
              id="new-hustle-desc"
              className="textarea"
              rows={2}
              placeholder="What does shipping v1 look like?"
              value={hustleDesc}
              onChange={(e) => setHustleDesc(e.target.value)}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="new-hustle-eco">Ecosystem</label>
              <select
                id="new-hustle-eco"
                className="select"
                value={hustleEco}
                onChange={(e) => setHustleEco(e.target.value as EcosystemTag)}
              >
                {ECOSYSTEM_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="new-hustle-cat">Category</label>
              <input
                id="new-hustle-cat"
                className="input"
                value={hustleCategory}
                onChange={(e) => setHustleCategory(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label>Accent Color</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {HUSTLE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  onClick={() => setHustleColor(hex)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    background: hex,
                    border: hustleColor === hex ? '3px solid var(--ink)' : '2px solid transparent',
                  }}
                />
              ))}
            </div>
          </div>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setHustleModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Hustle
            </button>
          </div>
        </form>
      </ModalDialog>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undoAction && (
            <button
              type="button"
              onClick={async () => {
                const fn = toast.undoAction;
                setToast(null);
                if (fn) await fn();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
