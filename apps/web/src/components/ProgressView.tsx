import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import type { HeatmapCell, Hustle, UserProfile, WeeklyDayBucket } from '@hustlehack/shared';

interface ProgressViewProps {
  profile: UserProfile;
  hustles: Hustle[];
  heatmap: HeatmapCell[];
  weeklyBuckets: WeeklyDayBucket[];
  summary: {
    weeklyFocusMinutes: number;
    weeklyGoalMinutes: number;
    bestCurrentStreak: number;
    bestLongestStreak: number;
  };
}

export function ProgressView({
  profile,
  hustles,
  heatmap,
  weeklyBuckets,
  summary,
}: ProgressViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const maxMinutes = Math.max(
    60,
    ...weeklyBuckets.map((b) => b.focusMinutes)
  );
  const goalPct = Math.min(
    100,
    Math.round((summary.weeklyFocusMinutes / Math.max(1, summary.weeklyGoalMinutes)) * 100)
  );

  // Render crisp Build-in-Public PNG Share Card onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1120;
    const H = 560;
    canvas.width = W;
    canvas.height = H;

    // Warm ink dark card background (charcoal, no purple)
    ctx.fillStyle = '#14171A';
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent bar
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, W, 10);

    // Header
    ctx.fillStyle = '#14B8A6';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('HUSTLEHACK // BUILD IN PUBLIC', 56, 72);

    ctx.fillStyle = '#F3F2EE';
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${profile.displayName}'s Weekly Momentum`, 56, 130);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    const activeNames = hustles
      .filter((h) => h.status === 'active')
      .slice(0, 3)
      .map((h) => h.title)
      .join('  ·  ');
    ctx.fillText(activeNames || 'Side-Hustle Builder', 56, 168);

    // Three metric boxes
    const metrics = [
      { label: 'ACTIVE STREAK', value: `${summary.bestCurrentStreak}d`, color: '#F59E0B' },
      {
        label: 'WEEKLY FOCUS',
        value: `${(summary.weeklyFocusMinutes / 60).toFixed(1)}h`,
        color: '#14B8A6',
      },
      { label: 'WEEKLY GOAL', value: `${goalPct}%`, color: '#38BDF8' },
    ];

    metrics.forEach((m, idx) => {
      const x = 56 + idx * 344;
      const y = 216;
      ctx.fillStyle = '#1D2227';
      ctx.beginPath();
      ctx.roundRect(x, y, 316, 148, 16);
      ctx.fill();

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(m.label, x + 28, y + 48);

      ctx.fillStyle = m.color;
      ctx.font = '700 54px "JetBrains Mono", monospace';
      ctx.fillText(m.value, x + 28, y + 118);
    });

    // Mini trailing 28-day consistency strip
    const trailing = heatmap.slice(-28);
    const colors = ['#23272C', '#11433E', '#126B62', '#149689', '#2DD4BF'];
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText('LAST 28 DAYS', 56, 422);

    trailing.forEach((cell, i) => {
      const x = 56 + i * 36;
      const y = 440;
      ctx.fillStyle = colors[cell.level] ?? '#23272C';
      ctx.beginPath();
      ctx.roundRect(x, y, 28, 28, 6);
      ctx.fill();
    });

    // Footer
    ctx.fillStyle = '#6B7280';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText('juicedUP · HustleHack · ejesse.com', 56, 518);
  }, [profile.displayName, hustles, heatmap, summary, goalPct]);

  const downloadCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `hustlehack-weekly-${profile.username}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <section aria-labelledby="progress-heading">
      <div className="page-header">
        <div>
          <h1 id="progress-heading" className="page-title">
            Progress &amp; Streaks
          </h1>
          <p className="page-subtitle">
            91-day consistency heatmap, weekly focus hours, and shareable build-in-public card.
          </p>
        </div>
      </div>

      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Best Current Streak</div>
          <div className="kpi-value">{summary.bestCurrentStreak}d</div>
          <div className="kpi-hint">Longest ever: {summary.bestLongestStreak}d</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Weekly Focus</div>
          <div className="kpi-value">{(summary.weeklyFocusMinutes / 60).toFixed(1)}h</div>
          <div className="kpi-hint">
            {goalPct}% of {(summary.weeklyGoalMinutes / 60).toFixed(1)}h weekly goal
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Timezone Guard</div>
          <div className="kpi-value" style={{ fontSize: 16, paddingTop: 6 }}>
            {profile.timezone}
          </div>
          <div className="kpi-hint">DST &amp; midnight-safe streaks</div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">91-Day Consistency Heatmap</h2>
          <span className="eco-badge">Blue outline = Exam/Crunch Freeze</span>
        </div>
        <div className="heatmap-wrap">
          <div className="heatmap-grid" role="img" aria-label="91-day habit and focus consistency heatmap">
            {heatmap.map((cell) => (
              <div
                key={cell.localDate}
                className="heat-cell"
                data-level={cell.level}
                data-frozen={cell.frozenCount > 0 ? 'true' : 'false'}
                title={`${cell.localDate}: ${cell.count} habits done, ${cell.focusMinutes}m focus${cell.frozenCount > 0 ? `, ${cell.frozenCount} freeze` : ''}`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">This Week&apos;s Focus Minutes</h2>
          <span className="eco-badge">
            {summary.weeklyFocusMinutes} / {summary.weeklyGoalMinutes} min
          </span>
        </div>
        <div className="bar-chart">
          {weeklyBuckets.map((bucket) => {
            const pct = Math.max(4, Math.round((bucket.focusMinutes / maxMinutes) * 100));
            return (
              <div key={bucket.localDate} className="bar-col">
                <span className="bar-val">{bucket.focusMinutes}m</span>
                <div
                  className="bar-fill"
                  style={{ height: `${pct}%` }}
                  title={`${bucket.localDate}: ${bucket.focusMinutes} focus min, ${bucket.habitsDone} habits`}
                />
                <span className="bar-label">{bucket.dayLabel}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Build-in-Public Share Card</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={downloadCard}>
            <Download size={14} />
            Download PNG
          </button>
        </div>
        <canvas ref={canvasRef} className="share-canvas" />
      </div>
    </section>
  );
}
