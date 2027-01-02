import { Clock, Layers, ShieldAlert, Users, Zap } from 'lucide-react';
import { Difficulty, NegativeMarking, QuizConfig } from '../types';

interface Props {
  config: QuizConfig;
  onChange: (next: QuizConfig) => void;
  showMaxPlayers?: boolean;
}

const QUESTION_COUNTS = [5, 10, 15, 20, 30, 50];
const DIFFICULTIES: Array<{ value: Difficulty; label: string }> = [
  { value: 'mixed', label: 'Mixed' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];
const DURATIONS: Array<{ value: number; label: string }> = [
  { value: 120, label: '2 min' },
  { value: 300, label: '5 min' },
  { value: 600, label: '10 min' },
  { value: 900, label: '15 min' },
];
const NEGATIVES: Array<{ value: NegativeMarking; label: string }> = [
  { value: 0, label: 'Off (0)' },
  { value: 0.25, label: '-0.25' },
  { value: 0.33, label: '-0.33' },
  { value: 0.5, label: '-0.50' },
];

export function QuizConfigForm({
  config,
  onChange,
  showMaxPlayers = false,
}: Props) {
  const update = <K extends keyof QuizConfig>(key: K, value: QuizConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Question Count */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
            <Layers className="h-3.5 w-3.5 text-indigo-500" />
            Questions
          </label>
          <div className="grid grid-cols-6 gap-1.5">
            {QUESTION_COUNTS.map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => update('questionCount', cnt)}
                className={`rounded-lg border py-2 text-xs font-bold transition ${
                  config.questionCount === cnt
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
            Difficulty
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.value}
                type="button"
                onClick={() => update('difficulty', d.value)}
                className={`rounded-lg border py-2 text-xs font-bold transition ${
                  config.difficulty === d.value
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Overall Timer */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
            <Clock className="h-3.5 w-3.5 text-amber-500" />
            Overall Timer
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {DURATIONS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => update('durationSec', t.value)}
                className={`rounded-lg border py-2 text-xs font-bold transition ${
                  config.durationSec === t.value
                    ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Negative Marking */}
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
            Negative Marking
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {NEGATIVES.map((n) => (
              <button
                key={n.value}
                type="button"
                onClick={() => update('negativeMarking', n.value)}
                className={`rounded-lg border py-2 text-xs font-bold transition ${
                  config.negativeMarking === n.value
                    ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-rose-300'
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Speed Bonus + Max Players */}
      <div className="flex flex-wrap items-end gap-3">
        <button
          type="button"
          onClick={() => update('speedBonus', !config.speedBonus)}
          className={`flex flex-1 min-w-[200px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
            config.speedBonus
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-white text-slate-600'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Zap className="h-4 w-4" />
            Speed Bonus
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold shadow-xs">
            {config.speedBonus ? 'ON' : 'OFF'}
          </span>
        </button>

        {showMaxPlayers && (
          <div className="w-32">
            <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-slate-500">
              <Users className="h-3 w-3" /> Max Players
            </label>
            <select
              value={config.maxPlayers ?? 50}
              onChange={(e) => update('maxPlayers', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
            >
              {[2, 4, 8, 12, 20, 30, 50, 100, 150, 200].map((m) => (
                <option key={m} value={m}>
                  {m} ppl
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
