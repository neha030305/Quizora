import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eraser,
  Loader2,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../lib/api';
import { playTimerBeep } from '../lib/utils';
import { MatchResultPayload, PublicQuestion, QuizConfig } from '../types';
import { TimerBar } from '../components/TimerBar';
import { QuestionPalette } from '../components/QuestionPalette';
import { ResultsView } from './ResultsPage';

interface SoloNavState {
  sessionId: string;
  topicName: string;
  config: QuizConfig;
  questions: PublicQuestion[];
  endsAt: number;
  note?: string;
}

export function SoloQuizPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state as SoloNavState | null;

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    navState ? Math.max(0, Math.ceil((navState.endsAt - Date.now()) / 1000)) : 0
  );
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<MatchResultPayload | null>(null);
  const [error, setError] = useState('');
  const [soundOn, setSoundOn] = useState(true);

  const handleSubmit = async (currentAnswers: Record<string, number | null>) => {
    if (!sessionId || submitting || result) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.submitSolo({ sessionId, answers: currentAnswers });
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!navState || result) return;
    const interval = setInterval(() => {
      const left = Math.max(0, Math.ceil((navState.endsAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (soundOn && (left === 60 || left === 30 || (left <= 10 && left > 0))) {
        playTimerBeep();
      }
      if (left <= 0) {
        clearInterval(interval);
        void handleSubmit(answers);
      }
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navState?.endsAt, result, answers, soundOn]);

  // Keyboard shortcuts: A-D / 1-4 choose option, Left/Right navigate, C clears
  useEffect(() => {
    if (!navState || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const q = navState.questions[currentIdx];
      if (!q) return;
      const k = e.key.toLowerCase();
      if (['a', '1'].includes(k)) setAnswers((p) => ({ ...p, [q.id]: 0 }));
      else if (['b', '2'].includes(k)) setAnswers((p) => ({ ...p, [q.id]: 1 }));
      else if (['c', '3'].includes(k)) setAnswers((p) => ({ ...p, [q.id]: 2 }));
      else if (['d', '4'].includes(k)) setAnswers((p) => ({ ...p, [q.id]: 3 }));
      else if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(navState.questions.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        setAnswers((p) => ({ ...p, [q.id]: null }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navState, currentIdx, result]);

  if (result) {
    return (
      <ResultsView
        result={result}
        onRematch={() => navigate(-1)}
      />
    );
  }

  if (!navState || !navState.questions?.length) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-base font-bold text-slate-700">
          This solo session expired or was refreshed.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white"
        >
          Back to Topics
        </Link>
      </div>
    );
  }

  const question = navState.questions[currentIdx];
  const selected = answers[question.id] ?? null;
  const answeredCount = navState.questions.filter(
    (q) => answers[q.id] !== null && answers[q.id] !== undefined
  ).length;

  const setChoice = (idx: number | null) => {
    setAnswers((prev) => ({ ...prev, [question.id]: idx }));
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      {/* Top Quiz Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              {navState.topicName}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              Question {currentIdx + 1} of {navState.questions.length}
            </span>
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">
            Answered {answeredCount}/{navState.questions.length} · Negative:{' '}
            {navState.config.negativeMarking === 0 ? 'Off' : `-${navState.config.negativeMarking}`}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            title={soundOn ? 'Mute timer alerts' : 'Enable timer alerts'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
          <div className="w-40 sm:w-48">
            <TimerBar remainingSec={remainingSec} totalSec={navState.config.durationSec} />
          </div>
        </div>
      </div>

      {navState.note && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
          {navState.note}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        {/* Question Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase text-slate-600">
                {question.difficulty}
              </span>
            </div>

            <h2 className="text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">
              {question.questionText}
            </h2>

            <div className="mt-6 space-y-3">
              {question.options.map((opt, idx) => {
                const isSelected = selected === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setChoice(idx)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left text-sm font-semibold transition sm:text-base ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-950 shadow-sm'
                        : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                        isSelected
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white text-slate-600 shadow-xs'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1">{opt}</span>
                    {isSelected && <CheckCircle2 className="h-5 w-5 shrink-0 text-indigo-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" /> Prev
              </button>
              <button
                type="button"
                disabled={selected === null}
                onClick={() => setChoice(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <Eraser className="h-4 w-4" /> Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              {currentIdx < navState.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  Next <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit(answers)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Submit Quiz
              </button>
            </div>
          </div>
        </div>

        {/* Palette Sidebar */}
        <aside className="space-y-4">
          <QuestionPalette
            questions={navState.questions}
            currentIndex={currentIdx}
            answers={answers}
            onSelect={setCurrentIdx}
          />
          <div className="hidden rounded-2xl border border-slate-200 bg-white p-3.5 text-[11px] font-medium text-slate-500 lg:block">
            <div className="mb-1 font-bold uppercase tracking-wide text-slate-600">
              Shortcuts
            </div>
            <div><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">A-D</kbd> / <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">1-4</kbd> Pick option</div>
            <div className="mt-1"><kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">←</kbd> <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">→</kbd> Prev / Next · <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">Esc</kbd> Clear</div>
          </div>
        </aside>
      </div>
    </main>
  );
}
