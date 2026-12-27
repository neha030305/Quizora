import { Clock } from 'lucide-react';
import { formatTime } from '../lib/utils';

interface Props {
  remainingSec: number;
  totalSec: number;
}

export function TimerBar({ remainingSec, totalSec }: Props) {
  const pct = Math.max(0, Math.min(100, (remainingSec / Math.max(1, totalSec)) * 100));
  const isDanger = remainingSec <= 60;
  const isWarn = remainingSec <= 120 && !isDanger;

  const badgeClass = isDanger
    ? 'bg-rose-600 text-white animate-pulse shadow-rose-200'
    : isWarn
      ? 'bg-amber-500 text-white shadow-amber-200'
      : 'bg-slate-900 text-white shadow-slate-200';

  const barClass = isDanger
    ? 'bg-rose-500'
    : isWarn
      ? 'bg-amber-500'
      : 'bg-indigo-600';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <div
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-sm font-bold shadow-sm sm:text-base ${badgeClass}`}
        >
          <Clock className="h-4 w-4" />
          <span>{formatTime(remainingSec)}</span>
        </div>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
