import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Crown,
  Download,
  Loader2,
  Minus,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { api } from '../lib/api';
import { downloadCsv, formatTime, getSavedPlayerName } from '../lib/utils';
import { HistorySummary, Topic } from '../types';

function TrendChart({
  data,
  metric,
}: {
  data: Array<{ label: string; value: number; dateLabel: string }>;
  metric: 'accuracy' | 'score';
}) {
  if (data.length < 2) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
        Take at least 2 tests to see your performance trend line!
      </div>
    );
  }

  const width = 680;
  const height = 210;
  const padX = 44;
  const padY = 26;
  const values = data.map((d) => d.value);
  const minVal = metric === 'accuracy' ? 0 : Math.min(0, ...values);
  const maxVal =
    metric === 'accuracy'
      ? 100
      : Math.max(10, Math.ceil(Math.max(...values) * 1.15));
  const span = Math.max(1, maxVal - minVal);

  const pts = data.map((d, i) => {
    const x = padX + (i / (data.length - 1)) * (width - padX * 2);
    const y = height - padY - ((d.value - minVal) / span) * (height - padY * 2);
    return { ...d, x, y };
  });

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`;

  const stroke = metric === 'accuracy' ? '#10b981' : '#6366f1';
  const fillId = metric === 'accuracy' ? 'accGrad' : 'scoreGrad';

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-52 w-full min-w-[460px]">
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = height - padY - t * (height - padY * 2);
          const lbl = Math.round(minVal + t * span);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#e2e8f0"
                strokeDasharray="4 4"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] font-semibold"
              >
                {metric === 'accuracy' ? `${lbl}%` : lbl}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={`url(#${fillId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="5" fill="#fff" stroke={stroke} strokeWidth="2.5" />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              className="fill-slate-700 text-[10px] font-bold"
            >
              {metric === 'accuracy' ? `${p.value}%` : p.value}
            </text>
            <text
              x={p.x}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-medium"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function HistoryPage() {
  const savedName = getSavedPlayerName();
  const [scope, setScope] = useState<'mine' | 'all'>(savedName ? 'mine' : 'all');
  const [playerQuery, setPlayerQuery] = useState(savedName);
  const [topicFilter, setTopicFilter] = useState('all');
  const [metric, setMetric] = useState<'accuracy' | 'score'>('accuracy');
  const [topics, setTopics] = useState<Topic[]>([]);
  const [summary, setSummary] = useState<HistorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getTopics(false).then((r) => setTopics(r.topics)).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError('');
    const activeName = scope === 'mine' ? playerQuery.trim() : undefined;
    api
      .getHistory({ playerName: activeName || undefined, topicId: topicFilter })
      .then(setSummary)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [scope, playerQuery, topicFilter]);

  const chartData = summary
    ? [...summary.attempts]
        .reverse()
        .slice(-15)
        .map((a, idx) => ({
          label: `#${idx + 1}`,
          value: metric === 'accuracy' ? a.accuracyPct : a.totalScore,
          dateLabel: new Date(a.endedAt).toLocaleDateString(),
        }))
    : [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Topics
          </Link>
          <h1 className="flex items-center gap-2.5 text-3xl font-black tracking-tight text-slate-900">
            <BarChart3 className="h-8 w-8 text-emerald-600" />
            Test History & Progress Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track every test you&apos;ve written and see whether your score and accuracy are
            improving over time.
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`rounded-lg px-3 py-1.5 transition ${
                scope === 'mine' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              My Tests
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`rounded-lg px-3 py-1.5 transition ${
                scope === 'all' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              All Players
            </button>
          </div>

          {scope === 'mine' && (
            <input
              type="text"
              value={playerQuery}
              onChange={(e) => setPlayerQuery(e.target.value)}
              placeholder="Your player name"
              className="w-40 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-indigo-500"
            />
          )}

          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-indigo-500"
          >
            <option value="all">All Topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
          Loading your test history...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : !summary || summary.totalTests === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Trophy className="mx-auto h-12 w-12 text-slate-300" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">No tests recorded yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Finish a Solo or Friends quiz to start tracking your score improvement here!
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            Start a Quiz
          </Link>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Total Tests Written
              </div>
              <div className="mt-2 font-mono text-3xl font-black text-slate-900">
                {summary.totalTests}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500">
                Across {summary.byTopic.length} topic(s)
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>Avg Accuracy</span>
                <Target className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-2 font-mono text-3xl font-black text-emerald-700">
                {summary.avgAccuracyPct}%
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-500">
                {summary.overallAccuracyDelta !== null ? (
                  <span
                    className={
                      summary.overallAccuracyDelta > 0
                        ? 'text-emerald-600'
                        : summary.overallAccuracyDelta < 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                    }
                  >
                    {summary.overallAccuracyDelta > 0 ? '+' : ''}
                    {summary.overallAccuracyDelta}% from 1st to latest
                  </span>
                ) : (
                  'Take 1 more test for trend'
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>Best Score</span>
                <Trophy className="h-4 w-4 text-amber-500" />
              </div>
              <div className="mt-2 font-mono text-3xl font-black text-indigo-700">
                {summary.bestScore}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500">
                Average: {summary.avgScore} pts
              </div>
            </div>

            <div
              className={`rounded-2xl border-2 p-5 shadow-xs ${
                summary.trend === 'improved'
                  ? 'border-emerald-200 bg-emerald-50/60'
                  : summary.trend === 'declined'
                    ? 'border-rose-200 bg-rose-50/60'
                    : 'border-slate-200 bg-white'
              }`}
            >
              <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Vs Previous Test
              </div>
              <div className="mt-2 flex items-center gap-2 font-mono text-2xl font-black">
                {summary.trend === 'improved' ? (
                  <>
                    <TrendingUp className="h-6 w-6 text-emerald-600" />
                    <span className="text-emerald-700">+{summary.scoreDeltaVsPrev} pts</span>
                  </>
                ) : summary.trend === 'declined' ? (
                  <>
                    <TrendingDown className="h-6 w-6 text-rose-600" />
                    <span className="text-rose-700">{summary.scoreDeltaVsPrev} pts</span>
                  </>
                ) : (
                  <>
                    <Minus className="h-6 w-6 text-slate-500" />
                    <span className="text-slate-700">
                      {summary.trend === 'new' ? 'Baseline' : 'Steady (0)'}
                    </span>
                  </>
                )}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-600">
                {summary.trend === 'improved'
                  ? 'Performance increased!'
                  : summary.trend === 'declined'
                    ? 'Keep practicing to bounce back'
                    : summary.trend === 'steady'
                      ? 'Same score as previous attempt'
                      : 'Take another test to track growth'}
              </div>
            </div>
          </div>

          {/* Top Scores Leaderboard Card */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <Crown className="h-5 w-5 text-amber-500" /> Top Scores Leaderboard
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {[...summary.attempts]
                .sort((a, b) => b.totalScore - a.totalScore)
                .slice(0, 5)
                .map((row, idx) => (
                  <div
                    key={row.id}
                    className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-amber-800">
                      <span>#{idx + 1}</span>
                      <span>{row.accuracyPct}% acc</span>
                    </div>
                    <div className="mt-1 truncate text-sm font-extrabold text-slate-900">
                      {row.displayName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">{row.topicName}</div>
                    <div className="mt-1.5 font-mono text-lg font-black text-indigo-700">
                      {row.totalScore} pts
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Trend Chart */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Performance Trend
                </h2>
                <p className="text-xs text-slate-500">
                  Last {chartData.length} attempt(s) from oldest to newest
                </p>
              </div>
              <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setMetric('accuracy')}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    metric === 'accuracy' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Accuracy %
                </button>
                <button
                  type="button"
                  onClick={() => setMetric('score')}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    metric === 'score' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Total Score
                </button>
              </div>
            </div>
            <TrendChart data={chartData} metric={metric} />
          </div>

          {/* Topic-wise Improvement */}
          {summary.byTopic.length > 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-extrabold text-slate-900">
                Topic-by-Topic Improvement
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {summary.byTopic.map((t) => {
                  const improved = t.scoreDelta > 0 || t.accuracyDelta > 0;
                  const declined = t.scoreDelta < 0 && t.accuracyDelta <= 0;
                  return (
                    <div
                      key={t.topicId}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-extrabold text-slate-900">{t.topicName}</div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            {t.attempts} test(s) · Best: {t.bestScore} pts
                          </div>
                        </div>
                        {t.attempts > 1 ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              improved
                                ? 'bg-emerald-100 text-emerald-700'
                                : declined
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {improved ? '↑ Improved' : declined ? '↓ Dropped' : '→ Steady'}
                          </span>
                        ) : (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                            1st Try
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span>
                          Acc: {t.firstAccuracy}% → <strong>{t.latestAccuracy}%</strong>
                        </span>
                        <span>
                          Score: {t.firstScore} → <strong>{t.latestScore}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Full Attempts Table */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-extrabold text-slate-900">Recent Test Attempts</h2>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'compworld-test-history.csv',
                    ['Date', 'Player', 'Topic', 'Mode', 'Room', 'Correct', 'Wrong', 'Skipped', 'Accuracy %', 'Time (s)', 'Score', 'Delta vs Prev'],
                    summary.attempts.map((a) => [
                      a.endedAt,
                      a.displayName,
                      a.topicName,
                      a.mode,
                      a.roomCode ?? '',
                      a.correctCount,
                      a.wrongCount,
                      a.skippedCount,
                      a.accuracyPct,
                      a.timeTakenSec,
                      a.totalScore,
                      a.scoreDelta ?? '',
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">Topic / Sub-Block</th>
                    <th className="px-3 py-3 text-center">Mode</th>
                    <th className="px-3 py-3 text-center">C / W / S</th>
                    <th className="px-3 py-3 text-center">Accuracy</th>
                    <th className="px-3 py-3 text-center">Time</th>
                    <th className="px-3 py-3 text-right">Score</th>
                    <th className="px-4 py-3 text-right">Δ vs Prev</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.attempts.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(a.endedAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">{a.displayName}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{a.topicName}</td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            a.mode === 'multiplayer'
                              ? 'bg-violet-50 text-violet-700'
                              : 'bg-indigo-50 text-indigo-700'
                          }`}
                        >
                          {a.mode === 'multiplayer' ? `Room ${a.roomCode}` : 'Solo'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs">
                        <span className="font-bold text-emerald-700">{a.correctCount}</span> /{' '}
                        <span className="font-bold text-rose-600">{a.wrongCount}</span> /{' '}
                        <span className="text-slate-500">{a.skippedCount}</span>
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-slate-800">
                        {a.accuracyPct}%
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-xs text-slate-600">
                        {formatTime(a.timeTakenSec)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-black text-indigo-700">
                        {a.totalScore}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                        {a.scoreDelta === null ? (
                          <span className="text-slate-400">1st</span>
                        ) : a.scoreDelta > 0 ? (
                          <span className="text-emerald-600">↑ +{a.scoreDelta}</span>
                        ) : a.scoreDelta < 0 ? (
                          <span className="text-rose-600">↓ {a.scoreDelta}</span>
                        ) : (
                          <span className="text-slate-500">→ 0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
