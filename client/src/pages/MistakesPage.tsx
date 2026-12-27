import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Star,
  Trash2,
} from 'lucide-react';
import {
  getSavedMistakes,
  removeMistakeItem,
  SavedMistakeItem,
} from '../lib/utils';

export function MistakesPage() {
  const [items, setItems] = useState<SavedMistakeItem[]>(() => getSavedMistakes());
  const [tab, setTab] = useState<'all' | 'mistake' | 'bookmark'>('all');
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  const counts = {
    all: items.length,
    mistake: items.filter((i) => i.tag === 'mistake').length,
    bookmark: items.filter((i) => i.tag === 'bookmark').length,
  };

  const filtered = tab === 'all' ? items : items.filter((i) => i.tag === tab);

  const handleRemove = (id: string) => {
    removeMistakeItem(id);
    setItems(getSavedMistakes());
  };

  const toggleReveal = (id: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const revealAll = () => {
    setRevealed(new Set(filtered.map((f) => f.questionId)));
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Topics
          </Link>
          <h1 className="flex items-center gap-2.5 text-3xl font-black tracking-tight text-slate-900">
            <Bookmark className="h-8 w-8 text-amber-500" />
            My Mistakes & Bookmarks
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Wrong answers save automatically here after every quiz. Hide answers to test yourself,
            then mark mastered questions done.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <button
              type="button"
              onClick={revealAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-3.5 w-3.5" /> Reveal All
            </button>
          )}
          <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
            {(['all', 'mistake', 'bookmark'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-3 py-1.5 capitalize transition ${
                  tab === t ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t === 'mistake' ? 'Mistakes' : t === 'bookmark' ? 'Saved' : 'All'} ({counts[t]})
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">Deck is empty!</h2>
          <p className="mt-1 text-sm text-slate-500">
            Wrong answers from quizzes and starred questions will appear here automatically.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            Start Practicing
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const isOpen = revealed.has(item.questionId);
            return (
              <div
                key={item.questionId}
                className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                      #{idx + 1}
                    </span>
                    {item.topicName && <span>{item.topicName}</span>}
                    <span className="capitalize">· {item.difficulty}</span>
                    {item.tag === 'bookmark' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                        <Star className="h-3 w-3 fill-amber-400" /> Saved
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        Mistake
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleReveal(item.questionId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    >
                      {isOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {isOpen ? 'Hide Answer' : 'Show Answer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.questionId)}
                      title="Mark mastered / remove"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Mastered
                    </button>
                  </div>
                </div>

                <p className="text-base font-bold text-slate-900">{item.questionText}</p>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {item.options.map((opt, optIdx) => {
                    const isCorrect = optIdx === item.correctIndex;
                    const cls =
                      isOpen && isCorrect
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold'
                        : 'border-slate-200 bg-slate-50 text-slate-700';
                    return (
                      <div key={optIdx} className={`rounded-xl border px-3.5 py-2.5 text-sm ${cls}`}>
                        <strong className="mr-2">{String.fromCharCode(65 + optIdx)}.</strong>
                        {opt}
                      </div>
                    );
                  })}
                </div>

                {isOpen && item.explanation && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm text-indigo-950">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <p>
                      <strong className="font-bold">Explanation: </strong>
                      {item.explanation}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
