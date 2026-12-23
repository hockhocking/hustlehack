import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw } from 'lucide-react';
import type { FocusSession, Habit, Hustle } from '@hustlehack/shared';

interface ActiveTimerState {
  hustleId: string;
  autoCheckHabitId: string;
  durationMinutes: number;
  startedAtMs: number;
  remainingSeconds: number;
  running: boolean;
}

const STORAGE_KEY = 'hustlehack.active_timer.v1';

interface FocusViewProps {
  hustles: Hustle[];
  habits: Habit[];
  sessions: FocusSession[];
  todayLocalDate: string;
  onLogSession: (payload: {
    hustleId: string;
    durationMinutes: number;
    startedAt: string;
    endedAt: string;
    reflection: string;
    autoCheckHabitId?: string;
    localDate?: string;
  }) => Promise<void>;
}

const PRESETS = [25, 45, 60];

export function FocusView({
  hustles,
  habits,
  sessions,
  todayLocalDate,
  onLogSession,
}: FocusViewProps) {
  const activeHustles = useMemo(
    () => hustles.filter((h) => h.status === 'active'),
    [hustles]
  );

  const [timer, setTimer] = useState<ActiveTimerState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ActiveTimerState;
        if (parsed.running) {
          const elapsed = Math.floor((Date.now() - parsed.startedAtMs) / 1000);
          const remaining = Math.max(0, parsed.durationMinutes * 60 - elapsed);
          return { ...parsed, remainingSeconds: remaining };
        }
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {
      hustleId: activeHustles[0]?.id ?? hustles[0]?.id ?? '',
      autoCheckHabitId: '',
      durationMinutes: 25,
      startedAtMs: 0,
      remainingSeconds: 25 * 60,
      running: false,
    };
  });

  const [reflection, setReflection] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!timer.hustleId && activeHustles[0]) {
      setTimer((prev) => ({ ...prev, hustleId: activeHustles[0]!.id }));
    }
  }, [activeHustles, timer.hustleId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    } catch {
      // ignore
    }
  }, [timer]);

  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.running) return prev;
        if (prev.remainingSeconds <= 1) {
          return { ...prev, remainingSeconds: 0, running: false };
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timer.running]);

  const linkedHabits = habits.filter((h) => h.hustleId === timer.hustleId);

  const selectPreset = (mins: number) => {
    setTimer((prev) => ({
      ...prev,
      durationMinutes: mins,
      remainingSeconds: mins * 60,
      running: false,
      startedAtMs: 0,
    }));
  };

  const toggleRun = () => {
    setTimer((prev) => {
      if (prev.running) {
        return { ...prev, running: false };
      }
      const totalSecs = prev.durationMinutes * 60;
      const alreadyElapsed = totalSecs - prev.remainingSeconds;
      return {
        ...prev,
        running: true,
        startedAtMs: Date.now() - alreadyElapsed * 1000,
      };
    });
  };

  const resetTimer = () => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      remainingSeconds: prev.durationMinutes * 60,
      startedAtMs: 0,
    }));
  };

  const handleComplete = async () => {
    if (!timer.hustleId) return;
    setSaving(true);
    try {
      const elapsedSeconds = timer.durationMinutes * 60 - timer.remainingSeconds;
      const loggedMinutes = Math.max(
        1,
        elapsedSeconds >= 60 ? Math.round(elapsedSeconds / 60) : timer.durationMinutes
      );
      const endedAt = new Date();
      const startedAt = new Date(endedAt.getTime() - loggedMinutes * 60_000);

      await onLogSession({
        hustleId: timer.hustleId,
        durationMinutes: loggedMinutes,
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        reflection: reflection.trim(),
        autoCheckHabitId: timer.autoCheckHabitId || undefined,
        localDate: todayLocalDate,
      });

      setReflection('');
      resetTimer();
    } finally {
      setSaving(false);
    }
  };

  const mm = String(Math.floor(timer.remainingSeconds / 60)).padStart(2, '0');
  const ss = String(timer.remainingSeconds % 60).padStart(2, '0');
  const hustleById = new Map(hustles.map((h) => [h.id, h]));

  return (
    <section aria-labelledby="focus-heading">
      <div className="page-header">
        <div>
          <h1 id="focus-heading" className="page-title">
            Focus Sprint
          </h1>
          <p className="page-subtitle">
            Lock in a distraction-free block. Timer state survives refreshes and phone locks.
          </p>
        </div>
      </div>

      <div className="focus-layout">
        <div className="panel">
          <div className="preset-row" role="group" aria-label="Sprint duration presets">
            {PRESETS.map((mins) => (
              <button
                key={mins}
                type="button"
                className={`btn btn-sm ${timer.durationMinutes === mins ? 'btn-primary' : ''}`}
                onClick={() => selectPreset(mins)}
                disabled={timer.running}
              >
                {mins} min
              </button>
            ))}
          </div>

          <div className="timer-display" aria-live="off">
            {mm}:{ss}
          </div>

          <div className="form-stack">
            <div className="field">
              <label htmlFor="focus-hustle">Active Hustle</label>
              <select
                id="focus-hustle"
                className="select"
                value={timer.hustleId}
                onChange={(e) =>
                  setTimer((prev) => ({
                    ...prev,
                    hustleId: e.target.value,
                    autoCheckHabitId: '',
                  }))
                }
              >
                {hustles.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.title} ({h.ecosystemTag})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="focus-habit">Auto-check habit on completion (optional)</label>
              <select
                id="focus-habit"
                className="select"
                value={timer.autoCheckHabitId}
                onChange={(e) =>
                  setTimer((prev) => ({ ...prev, autoCheckHabitId: e.target.value }))
                }
              >
                <option value="">None — log focus time only</option>
                {linkedHabits.map((hb) => (
                  <option key={hb.id} value={hb.id}>
                    {hb.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="focus-reflection">What did you ship? (optional)</label>
              <input
                id="focus-reflection"
                className="input"
                type="text"
                placeholder="e.g. Shipped Stripe webhook test or drafted 2 outreach emails"
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                maxLength={400}
              />
            </div>
          </div>

          <div className="timer-controls">
            <button type="button" className="btn btn-primary" onClick={toggleRun}>
              {timer.running ? <Pause size={16} /> : <Play size={16} />}
              {timer.running ? 'Pause' : 'Start Sprint'}
            </button>
            <button type="button" className="btn" onClick={resetTimer}>
              <RotateCcw size={16} />
              Reset
            </button>
            <button
              type="button"
              className="btn"
              onClick={handleComplete}
              disabled={saving || !timer.hustleId}
            >
              <CheckCircle2 size={16} />
              {saving ? 'Logging...' : 'Log Sprint'}
            </button>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Recent Ship Log</h2>
            <span className="eco-badge">{sessions.length} sprints</span>
          </div>

          {sessions.length === 0 ? (
            <p className="page-subtitle">No focus sprints logged yet. Start your first 25m block.</p>
          ) : (
            <div className="habit-list">
              {sessions.slice(0, 8).map((s) => {
                const hustle = hustleById.get(s.hustleId);
                return (
                  <div key={s.id} className="milestone-item" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                      <strong style={{ fontSize: 13.5 }}>
                        <span
                          className="hustle-dot"
                          style={{ background: hustle?.colorHex ?? '#0F766E' }}
                        />
                        {hustle?.title ?? 'Hustle'}
                      </strong>
                      <span className="streak-chip">{s.durationMinutes}m</span>
                    </div>
                    {s.reflection && (
                      <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                        {s.reflection}
                      </span>
                    )}
                    <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                      {new Date(s.endedAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
