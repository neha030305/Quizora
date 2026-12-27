import { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, MinusCircle, Star, XCircle } from 'lucide-react';
import { AnswerReviewItem } from '../types';
import { getSavedMistakes, toggleBookmarkItem, upsertMistakes } from '../lib/utils';

export function ReviewList({ items }: { items: AnswerReviewItem[] }) {
  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong' | 'skipped'>('all');
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(
    () => new Set(getSavedMistakes().filter((i) => i.tag === 'bookmark').map((i) => i.questionId))
  );

  // Automatically save wrong answers into the user's Mistakes Revision Deck
  useEffect(() => {
    const wrongOnes = items
      .filter((i) => i.status === 'wrong')
      .map((i) => ({
        questionId: i.questionId,
        topicName: i.topicName,
        questionText: i.questionText,
        options: i.options,
        difficulty: i.difficulty,
        correctIndex: i.correctIndex,
        selectedIndex: i.selectedIndex,
        explanation: i.explanation,
        tag: 'mistake' as const,
        savedAt: new Date().toISOString(),
      }));
    if (wrongOnes.length > 0) upsertMistakes(wrongOnes);
  }, [items]);

  const handleToggleStar = (item: AnswerReviewItem) => {
    const nowStarred = toggleBookmarkItem({
      questionId: item.questionId,
      topicName: item.topicName,
      questionText: item.questionText,
      options: item.options,
      difficulty: item.difficulty,
      correctIndex: item.correctIndex,
      selectedIndex: item.selectedIndex,
      explanation: item.explanation,
      tag: 'bookmark',
      savedAt: new Date().toISOString(),
    });
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (nowStarred) next.add(item.questionId);
      else next.delete(item.questionId);
      return next;
    });
  };

  const counts = {
    all: items.length,
    correct: items.filter((i) => i.status === 'correct').length,
    wrong: items.filter((i) => i.status === 'wrong').length,
    skipped: items.filter((i) => i.status === 'skipped').length,
  };

  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900">Detailed Answer Review</h3>
          {counts.wrong > 0 && (
            <p className="text-xs text-slate-500">
              {counts.wrong} wrong answer(s) auto-saved to your <strong>Mistakes Deck</strong>. Star any question to bookmark it.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'correct', 'wrong', 'skipped'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize transition ${
                filter === tab
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No questions in this category.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const isStarred = bookmarkedIds.has(item.questionId);
            const borderCls =
              item.status === 'correct'
                ? 'border-emerald-200'
                : item.status === 'wrong'
                  ? 'border-rose-200'
                  : 'border-slate-200';
            const badge =
              item.status === 'correct' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Correct
                </span>
              ) : item.status === 'wrong' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                  <XCircle className="h-3.5 w-3.5" /> Wrong
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                  <MinusCircle className="h-3.5 w-3.5" /> Skipped
                </span>
              );

            const originalIdx = items.findIndex((x) => x.questionId === item.questionId) + 1;

            return (
              <div
                key={`${item.questionId}-${idx}`}
                className={`rounded-2xl border-2 bg-white p-5 shadow-xs ${borderCls}`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                      Q{originalIdx}
                    </span>
                    {item.topicName && <span>{item.topicName}</span>}
                    <span className="capitalize">· {item.difficulty}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleStar(item)}
                      title={isStarred ? 'Remove bookmark' : 'Bookmark question'}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold transition ${
                        isStarred
                          ? 'border-amber-300 bg-amber-50 text-amber-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${isStarred ? 'fill-amber-400 text-amber-500' : ''}`} />
                      {isStarred ? 'Saved' : 'Save'}
                    </button>
                    {badge}
                  </div>
                </div>

                <p className="text-base font-bold text-slate-900">{item.questionText}</p>

                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {item.options.map((opt, optIdx) => {
                    const isCorrect = optIdx === item.correctIndex;
                    const isSelected = optIdx === item.selectedIndex;

                    let optCls = 'border-slate-200 bg-slate-50 text-slate-700';
                    if (isCorrect) {
                      optCls = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                    } else if (isSelected && !isCorrect) {
                      optCls = 'border-rose-400 bg-rose-50 text-rose-900 font-semibold';
                    }

                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${optCls}`}
                      >
                        <span>
                          <strong className="mr-2">{String.fromCharCode(65 + optIdx)}.</strong>
                          {opt}
                        </span>
                        {isCorrect && (
                          <span className="ml-2 shrink-0 text-[11px] font-bold text-emerald-700">
                            Correct
                          </span>
                        )}
                        {isSelected && !isCorrect && (
                          <span className="ml-2 shrink-0 text-[11px] font-bold text-rose-700">
                            Your Pick
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {item.explanation && (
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
    </div>
  );
}
