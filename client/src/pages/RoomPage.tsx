import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eraser,
  Loader2,
  Send,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { getSocket } from '../lib/socket';
import {
  clearRoomSession,
  getRoomSession,
  getSavedPlayerName,
  playTimerBeep,
  saveRoomSession,
} from '../lib/utils';
import {
  MatchResultPayload,
  PublicQuestion,
  PublicRoomState,
  QuizConfig,
} from '../types';
import { RoomLobby } from '../components/RoomLobby';
import { TimerBar } from '../components/TimerBar';
import { QuestionPalette } from '../components/QuestionPalette';
import { ResultsView } from './ResultsPage';

interface ProgressPlayer {
  id: string;
  displayName: string;
  answeredCount: number;
  submitted: boolean;
  connected: boolean;
}

export function RoomPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();

  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [session, setSession] = useState(() => getRoomSession(code));
  const [countdown, setCountdown] = useState<number | null>(null);
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [quizConfig, setQuizConfig] = useState<QuizConfig | null>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [note, setNote] = useState<string | undefined>();
  const [remainingSec, setRemainingSec] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [submitted, setSubmitted] = useState(false);
  const [progress, setProgress] = useState<ProgressPlayer[]>([]);
  const [result, setResult] = useState<MatchResultPayload | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [disconnected, setDisconnected] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [reactions, setReactions] = useState<
    Array<{ id: number; displayName: string; emoji: string }>
  >([]);

  useEffect(() => {
    const socket = getSocket();
    const existing = getRoomSession(code);

    const onState = (state: PublicRoomState) => {
      setRoom(state);
      setConnecting(false);
      if (state.status === 'lobby') {
        setCountdown(null);
        setResult(null);
        setQuestions([]);
        setSubmitted(false);
        setAnswers({});
        setCurrentIdx(0);
        setStarting(false);
      }
    };
    const onCountdown = (payload: { secondsLeft: number }) => {
      setCountdown(payload.secondsLeft);
      setStarting(false);
    };
    const onStarted = (payload: {
      questions: PublicQuestion[];
      endsAt: number;
      config: QuizConfig;
      note?: string;
    }) => {
      setCountdown(null);
      setQuestions(payload.questions);
      setEndsAt(payload.endsAt);
      setQuizConfig(payload.config);
      setNote(payload.note);
      setAnswers({});
      setCurrentIdx(0);
      setSubmitted(false);
      setResult(null);
      setRemainingSec(Math.max(0, Math.ceil((payload.endsAt - Date.now()) / 1000)));
    };
    const onProgress = (payload: { players: ProgressPlayer[] }) => {
      setProgress(payload.players);
    };
    const onFinished = (payload: MatchResultPayload) => {
      setResult(payload);
      setSubmitted(true);
      setCountdown(null);
    };
    const onError = (payload: { message: string }) => {
      setError(payload.message);
      setStarting(false);
    };
    const onCancelled = (payload: { message: string }) => {
      clearRoomSession(code);
      setError(payload.message);
      setRoom(null);
      setConnecting(false);
    };
    const onKicked = (payload: { message: string }) => {
      clearRoomSession(code);
      setError(payload.message);
      setRoom(null);
      setConnecting(false);
    };
    const onReaction = (payload: { displayName: string; emoji: string; ts: number }) => {
      const id = payload.ts + Math.random();
      setReactions((prev) => [...prev.slice(-6), { id, displayName: payload.displayName, emoji: payload.emoji }]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 4000);
    };
    const onDisconnect = () => setDisconnected(true);
    const onReconnect = () => setDisconnected(false);

    socket.on('room:state', onState);
    socket.on('room:countdown', onCountdown);
    socket.on('room:started', onStarted);
    socket.on('room:progress', onProgress);
    socket.on('room:finished', onFinished);
    socket.on('room:error', onError);
    socket.on('room:cancelled', onCancelled);
    socket.on('room:kicked', onKicked);
    socket.on('room:reaction', onReaction);
    socket.on('disconnect', onDisconnect);
    socket.on('connect', onReconnect);

    // Sync / rejoin room on mount
    if (existing) {
      socket.emit(
        'room:join',
        {
          code,
          displayName: getSavedPlayerName() || 'Player',
          sessionToken: existing.sessionToken,
        },
        (res: {
          ok: boolean;
          error?: string;
          room?: PublicRoomState;
          playerId?: string;
          sessionToken?: string;
          creatorToken?: string;
          activePayload?: {
            questions: PublicQuestion[];
            endsAt: number;
            answers: Record<string, number | null>;
            submitted: boolean;
            config: QuizConfig;
          };
          lastResult?: MatchResultPayload;
        }) => {
          setConnecting(false);
          if (!res.ok || !res.room || !res.playerId || !res.sessionToken) {
            setError(res.error || 'Could not reconnect to room.');
            return;
          }
          const updated = {
            code: res.room.code,
            playerId: res.playerId,
            sessionToken: res.sessionToken,
            creatorToken: res.creatorToken,
          };
          saveRoomSession(updated);
          setSession(updated);
          setRoom(res.room);
          if (res.activePayload) {
            setQuestions(res.activePayload.questions);
            setEndsAt(res.activePayload.endsAt);
            setAnswers(res.activePayload.answers);
            setSubmitted(res.activePayload.submitted);
            setQuizConfig(res.activePayload.config);
          }
          if (res.lastResult) {
            setResult(res.lastResult);
          }
        }
      );
    } else {
      navigate(`/join/${code}`, { replace: true });
    }

    return () => {
      socket.off('room:state', onState);
      socket.off('room:countdown', onCountdown);
      socket.off('room:started', onStarted);
      socket.off('room:progress', onProgress);
      socket.off('room:finished', onFinished);
      socket.off('room:error', onError);
      socket.off('room:cancelled', onCancelled);
      socket.off('room:kicked', onKicked);
      socket.off('room:reaction', onReaction);
      socket.off('disconnect', onDisconnect);
      socket.off('connect', onReconnect);
    };
  }, [code, navigate]);

  useEffect(() => {
    if (!endsAt || result) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (soundOn && !submitted && (left === 60 || left === 30 || (left <= 10 && left > 0))) {
        playTimerBeep();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt, result, soundOn, submitted]);

  // Keyboard shortcuts during live multiplayer quiz
  useEffect(() => {
    if (!questions.length || submitted || result) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const q = questions[currentIdx];
      if (!q) return;
      const k = e.key.toLowerCase();
      if (['a', '1'].includes(k)) handleAnswer(q.id, 0);
      else if (['b', '2'].includes(k)) handleAnswer(q.id, 1);
      else if (['c', '3'].includes(k)) handleAnswer(q.id, 2);
      else if (['d', '4'].includes(k)) handleAnswer(q.id, 3);
      else if (e.key === 'ArrowRight') setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setCurrentIdx((i) => Math.max(0, i - 1));
      else if (e.key === 'Escape') handleAnswer(q.id, null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, currentIdx, submitted, result]);

  const isCreator = Boolean(session?.creatorToken);

  const handleStart = () => {
    if (!session?.creatorToken) return;
    setError('');
    setStarting(true);
    getSocket().emit('room:start', { code, creatorToken: session.creatorToken });
  };

  const handleKick = (targetPlayerId: string) => {
    if (!session?.creatorToken) return;
    getSocket().emit('room:kick', {
      code,
      creatorToken: session.creatorToken,
      targetPlayerId,
    });
  };

  const handleToggleReady = () => {
    getSocket().emit('room:ready', { code });
  };

  const handleUpdateConfig = (nextConfig: QuizConfig) => {
    if (!session?.creatorToken) return;
    getSocket().emit('room:update_config', {
      code,
      creatorToken: session.creatorToken,
      config: nextConfig,
    });
  };

  const handleReaction = (emoji: string) => {
    getSocket().emit('room:reaction', { code, emoji });
  };

  const handleLeave = () => {
    getSocket().emit('room:leave', { code });
    clearRoomSession(code);
    navigate('/');
  };

  const handleAnswer = (questionId: string, selectedIndex: number | null) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: selectedIndex }));
    getSocket().emit('room:answer', { code, questionId, selectedIndex });
  };

  const handleSubmit = () => {
    if (submitted) return;
    setSubmitted(true);
    getSocket().emit('room:submit', { code });
  };

  const handleRematch = () => {
    if (!session?.creatorToken) return;
    getSocket().emit('room:rematch', { code, creatorToken: session.creatorToken });
  };

  if (connecting) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Connecting to room {code}...
      </div>
    );
  }

  if (!room) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8">
          <p className="text-base font-bold text-rose-700">
            {error || 'Room is no longer active.'}
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            Back to Topics
          </Link>
        </div>
      </main>
    );
  }

  if (result) {
    return (
      <ResultsView
        result={result}
        currentPlayerId={session?.playerId}
        isCreator={isCreator}
        onRematch={isCreator ? handleRematch : undefined}
      />
    );
  }

  if (countdown !== null) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
        <div className="text-sm font-bold uppercase tracking-widest text-indigo-600">
          {room.topicName} Match Starting
        </div>
        <div className="mt-4 flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 font-mono text-7xl font-black text-white shadow-2xl shadow-indigo-300 animate-bounce">
          {countdown}
        </div>
        <p className="mt-6 text-sm font-semibold text-slate-500">
          Get ready! Same questions & overall timer for all {room.players.length} players.
        </p>
      </main>
    );
  }

  if (room.status === 'lobby' || !questions.length) {
    return (
      <main className="px-4 py-6 sm:px-6 sm:py-10">
        {error && (
          <div className="mx-auto mb-4 max-w-3xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}
        <RoomLobby
          room={room}
          currentPlayerId={session?.playerId ?? ''}
          isCreator={isCreator}
          starting={starting}
          reactions={reactions}
          onStart={handleStart}
          onKick={handleKick}
          onToggleReady={handleToggleReady}
          onUpdateConfig={handleUpdateConfig}
          onReaction={handleReaction}
          onLeave={handleLeave}
        />
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-lg">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <h2 className="mt-4 text-2xl font-black text-slate-900">
            Answers Submitted!
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Waiting for other players to finish (or the overall timer to expire).
          </p>

          <div className="mx-auto mt-5 w-48">
            <TimerBar
              remainingSec={remainingSec}
              totalSec={quizConfig?.durationSec ?? room.config.durationSec}
            />
          </div>

          <div className="mt-6 max-h-[320px] space-y-2 overflow-y-auto pr-1 text-left">
            {progress.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-sm"
              >
                <span className="font-bold text-slate-800">{p.displayName}</span>
                {p.submitted ? (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    Finished
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    {p.answeredCount}/{questions.length} answered
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  const question = questions[currentIdx];
  const selected = answers[question.id] ?? null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
      {/* Top Quiz Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-bold text-violet-700">
              Room {room.code} · {room.topicName}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              Q {currentIdx + 1}/{questions.length}
            </span>
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500">
            Negative:{' '}
            {room.config.negativeMarking === 0 ? 'Off' : `-${room.config.negativeMarking}`}
            {room.config.speedBonus ? ' · Speed Bonus ON' : ''}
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
            <TimerBar
              remainingSec={remainingSec}
              totalSec={quizConfig?.durationSec ?? room.config.durationSec}
            />
          </div>
        </div>
      </div>

      {disconnected && (
        <div className="mb-4 flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800">
          <WifiOff className="h-4 w-4" /> Connection lost — trying to reconnect automatically...
        </div>
      )}

      {/* Live Friends Progress Strip */}
      {progress.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <Users className="h-3.5 w-3.5 text-indigo-500" /> Live:
          </span>
          {progress.slice(0, 10).map((p) => (
            <span
              key={p.id}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                p.submitted
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {p.displayName}: {p.submitted ? 'Done ✓' : `${p.answeredCount}/${questions.length}`}
            </span>
          ))}
          {progress.length > 10 && (
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
              +{progress.length - 10} more ({progress.filter((p) => p.submitted).length} done)
            </span>
          )}
        </div>
      )}

      {note && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800">
          {note}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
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
                    onClick={() => handleAnswer(question.id, idx)}
                    className={`flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left text-sm font-semibold transition sm:text-base ${
                      isSelected
                        ? 'border-violet-600 bg-violet-50 text-violet-950 shadow-sm'
                        : 'border-slate-200 bg-slate-50/60 text-slate-800 hover:border-violet-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                        isSelected
                          ? 'bg-violet-600 text-white'
                          : 'bg-white text-slate-600 shadow-xs'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1">{opt}</span>
                    {isSelected && <CheckCircle2 className="h-5 w-5 shrink-0 text-violet-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" /> Prev
              </button>
              <button
                type="button"
                disabled={selected === null}
                onClick={() => handleAnswer(question.id, null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <Eraser className="h-4 w-4" /> Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              {currentIdx < questions.length - 1 && (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-violet-700"
                >
                  Next <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700"
              >
                <Send className="h-4 w-4" /> Submit
              </button>
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <QuestionPalette
            questions={questions}
            currentIndex={currentIdx}
            answers={answers}
            onSelect={setCurrentIdx}
          />
        </aside>
      </div>
    </main>
  );
}
