import { PublicQuestion } from '../types';

interface Props {
  questions: PublicQuestion[];
  currentIndex: number;
  answers: Record<string, number | null>;
  onSelect: (index: number) => void;
}

export function QuestionPalette({
  questions,
  currentIndex,
  answers,
  onSelect,
}: Props) {
  const answeredCount = questions.filter(
    (q) => answers[q.id] !== null && answers[q.id] !== undefined
  ).length;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Question Palette
        </h4>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
          {answeredCount}/{questions.length} Done
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = answers[q.id] !== null && answers[q.id] !== undefined;

          let cls = 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100';
          if (isAnswered) {
            cls = 'border-emerald-300 bg-emerald-500 text-white hover:bg-emerald-600';
          }
          if (isCurrent) {
            cls = isAnswered
              ? 'border-indigo-700 bg-emerald-500 text-white ring-2 ring-indigo-500 ring-offset-1'
              : 'border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-300 ring-offset-1';
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelect(idx)}
              className={`flex h-9 w-full items-center justify-center rounded-lg border text-xs font-bold transition ${cls}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-[11px] font-medium text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Answered
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" /> Current
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-slate-100" /> Unanswered
        </span>
      </div>
    </div>
  );
}
