import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Crown,
  Download,
  Home,
  Medal,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { MatchResultPayload } from '../types';
import { downloadCsv, formatDurationLabel, formatTime } from '../lib/utils';
import { ReviewList } from '../components/ReviewList';

interface ResultsViewProps {
  result: MatchResultPayload;
  currentPlayerId?: string;
  isCreator?: boolean;
  onRematch?: () => void;
}

export function ResultsView({
  result,
  currentPlayerId,
  isCreator = false,
  onRematch,
}: ResultsViewProps) {
  const [copied, setCopied] = useState(false);

  const myPlayerId =
    currentPlayerId && result.reviewByPlayer[currentPlayerId]
      ? currentPlayerId
      : result.leaderboard[0]?.playerId;
  const myRow = result.leaderboard.find((r) => r.playerId === myPlayerId);
  const reviewItems = (myPlayerId && result.reviewByPlayer[myPlayerId]) || [];

  const winner = result.leaderboard[0];

  const copySummary = async () => {
    const lines = [
      `🏆 CompWorld Results — ${result.topicName}`,
      result.roomCode ? `Room Code: ${result.roomCode}` : 'Mode: Solo Practice',
      ...result.leaderboard.map(
        (r) =>
          `#${r.rank} ${r.displayName}: ${r.totalScore} pts (${r.correctCount}/${r.totalQuestions} correct, ${r.accuracyPct}%, ${formatTime(r.timeTakenSec)})`
      ),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Winner / Summary Banner */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-700 via-violet-700 to-purple-800 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              {result.mode === 'multiplayer'
                ? `Final Sheet · Room ${result.roomCode}`
                : 'Solo Final Results Sheet'}
            </span>
            <h1 className="mt-2 flex items-center gap-2.5 text-3xl font-black tracking-tight sm:text-4xl">
              <Trophy className="h-8 w-8 text-amber-300" />
              {result.mode === 'multiplayer'
                ? `${winner?.displayName ?? 'Winner'} Wins!`
                : `${result.topicName} Complete`}
            </h1>
            <p className="mt-1 text-sm text-indigo-100">
              {result.config.questionCount} questions ·{' '}
              {formatDurationLabel(result.config.durationSec)} timer · Negative:{' '}
              {result.config.negativeMarking === 0 ? 'Off' : `-${result.config.negativeMarking}`}
              {result.config.speedBonus ? ' · Speed Bonus ON' : ''}
            </p>
          </div>

          {myRow && (
            <div className="rounded-2xl bg-white/15 px-6 py-4 text-center backdrop-blur">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                Your Final Score
              </div>
              <div className="mt-0.5 font-mono text-4xl font-black text-amber-300">
                {myRow.totalScore}
              </div>
              <div className="text-xs font-semibold text-indigo-100">
                Exam Score: {myRow.examScore} / {myRow.totalQuestions}
              </div>
            </div>
          )}
        </div>

        {/* Podium Preview for Multiplayer */}
        {result.mode === 'multiplayer' && result.leaderboard.length >= 2 && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {result.leaderboard.slice(0, 3).map((p) => {
              const badge =
                p.rank === 1
                  ? 'bg-amber-400 text-amber-950'
                  : p.rank === 2
                    ? 'bg-slate-200 text-slate-900'
                    : 'bg-orange-300 text-orange-950';
              return (
                <div
                  key={p.playerId}
                  className="flex items-center gap-3 rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/20 backdrop-blur"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-black ${badge}`}
                  >
                    {p.rank === 1 ? <Crown className="h-5 w-5" /> : <Medal className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-extrabold">{p.displayName}</div>
                    <div className="text-xs text-indigo-100">
                      {p.totalScore} pts · {p.accuracyPct}% acc
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Comparison Table (Final Sheet) */}
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-extrabold text-slate-900">
            Scorecard & Comparison Sheet
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `compworld-${result.topicName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-results.csv`,
                  ['Rank', 'Player', 'Correct', 'Wrong', 'Skipped', 'Accuracy %', 'Time (s)', 'Base', 'Penalty', 'Speed Bonus', 'Exam Score', 'Final Score'],
                  result.leaderboard.map((r) => [
                    r.rank,
                    r.displayName,
                    r.correctCount,
                    r.wrongCount,
                    r.skippedCount,
                    r.accuracyPct,
                    r.timeTakenSec,
                    r.baseScore,
                    r.negativePenalty,
                    r.speedBonus,
                    r.examScore,
                    r.totalScore,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy Summary'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-3 py-3 text-center">Correct</th>
                <th className="px-3 py-3 text-center">Wrong</th>
                <th className="px-3 py-3 text-center">Skipped</th>
                <th className="px-3 py-3 text-center">Accuracy</th>
                <th className="px-3 py-3 text-center">Time</th>
                <th className="px-3 py-3 text-right">Base</th>
                <th className="px-3 py-3 text-right">Penalty</th>
                <th className="px-3 py-3 text-right">Speed +</th>
                <th className="px-4 py-3 text-right">Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.leaderboard.map((row) => {
                const isMe = row.playerId === myPlayerId;
                return (
                  <tr
                    key={row.playerId}
                    className={isMe ? 'bg-indigo-50/60 font-semibold' : 'hover:bg-slate-50/70'}
                  >
                    <td className="px-4 py-3 font-mono font-black text-slate-700">
                      #{row.rank}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{row.displayName}</span>
                        {row.isCreator && result.mode === 'multiplayer' && (
                          <Crown className="h-3.5 w-3.5 text-amber-500" />
                        )}
                        {isMe && result.mode === 'multiplayer' && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                            YOU
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-emerald-700">
                      {row.correctCount}
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-rose-600">
                      {row.wrongCount}
                    </td>
                    <td className="px-3 py-3 text-center text-slate-500">
                      {row.skippedCount}
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-slate-800">
                      {row.accuracyPct}%
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs text-slate-600">
                      {formatTime(row.timeTakenSec)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-700">
                      +{row.baseScore}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-rose-600">
                      {row.negativePenalty > 0 ? `-${row.negativePenalty}` : '0'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-emerald-600">
                      {row.speedBonus > 0 ? `+${row.speedBonus}` : '0'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-base font-black text-indigo-700">
                      {row.totalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onRematch && (result.mode === 'solo' || isCreator) && (
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-200 transition hover:scale-[1.02]"
          >
            <RotateCcw className="h-4 w-4" />
            {result.mode === 'multiplayer' ? 'Return Lobby / Rematch' : 'Play Again'}
          </button>
        )}
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-800 shadow-xs transition hover:bg-slate-50"
        >
          <Home className="h-4 w-4" />
          Back to Topics
        </Link>
      </div>

      {/* Answer Review */}
      <ReviewList items={reviewItems} />
    </div>
  );
}
