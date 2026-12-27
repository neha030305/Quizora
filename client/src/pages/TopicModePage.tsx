import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  KeyRound,
  Layers,
  Loader2,
  Play,
  PlusCircle,
  User,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import {
  DEFAULT_CONFIG,
  getSavedPlayerName,
  getSeenQuestionIds,
  getTopicStyle,
  recordSeenQuestionIds,
  savePlayerName,
  saveRoomSession,
} from '../lib/utils';
import { QuizConfig, Topic } from '../types';
import { TopicCard, TopicIcon } from '../components/TopicCard';
import { QuizConfigForm } from '../components/QuizConfigForm';

export function TopicModePage() {
  const { topicId } = useParams<{ topicId: string }>();
  const [searchParams] = useSearchParams();
  const playAll = searchParams.get('play') === 'all';
  const navigate = useNavigate();

  const [topic, setTopic] = useState<Topic | null>(null);
  const [parentTopic, setParentTopic] = useState<Topic | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [mode, setMode] = useState<'solo' | 'friends'>('solo');
  const [friendsTab, setFriendsTab] = useState<'create' | 'join'>('create');
  const [displayName, setDisplayName] = useState(getSavedPlayerName());
  const [joinCode, setJoinCode] = useState('');
  const [config, setConfig] = useState<QuizConfig>(DEFAULT_CONFIG);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .getTopics(true)
      .then((topicsRes) => {
        const found = topicsRes.topics.find((t) => t.id === topicId || t.slug === topicId);
        if (!found) {
          setTopic(null);
          setParentTopic(null);
          setError('Topic block not found.');
        } else {
          setTopic(found);
          setParentTopic(
            found.parentId
              ? topicsRes.topics.find((t) => t.id === found.parentId) ?? null
              : null
          );
        }
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [topicId]);

  const requireName = (): string | null => {
    const clean = displayName.trim();
    if (!clean) {
      setError('Please enter your display name first.');
      return null;
    }
    savePlayerName(clean);
    return clean;
  };

  const handleStartSolo = async () => {
    if (!topic) return;
    setError('');
    const name = requireName();
    if (!name) return;

    setSubmitting(true);
    try {
      const excludeIds = getSeenQuestionIds(topic.id);
      const res = await api.startSolo({
        displayName: name,
        topicId: topic.id,
        config: { ...config, source: 'bank' },
        excludeIds,
      });
      recordSeenQuestionIds(
        topic.id,
        res.questions.map((q) => q.id),
        Boolean(res.exhaustedPool)
      );
      navigate(`/quiz/solo/${res.sessionId}`, {
        state: {
          mode: 'solo',
          sessionId: res.sessionId,
          topicName: res.topicName,
          config: res.config,
          questions: res.questions,
          endsAt: res.endsAt,
          note: res.note,
          playerName: name,
        },
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateRoom = () => {
    if (!topic) return;
    setError('');
    const name = requireName();
    if (!name) return;

    setSubmitting(true);
    const socket = getSocket();
    socket.emit(
      'room:create',
      { displayName: name, topicId: topic.id, config: { ...config, source: 'bank' } },
      (res: {
        ok: boolean;
        error?: string;
        room?: { code: string };
        playerId?: string;
        sessionToken?: string;
        creatorToken?: string;
      }) => {
        setSubmitting(false);
        if (!res.ok || !res.room || !res.playerId || !res.sessionToken) {
          setError(res.error || 'Could not create room.');
          return;
        }
        saveRoomSession({
          code: res.room.code,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          creatorToken: res.creatorToken,
        });
        navigate(`/room/${res.room.code}`);
      }
    );
  };

  const handleJoinRoom = () => {
    setError('');
    const name = requireName();
    if (!name) return;
    const cleanCode = joinCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Enter a valid 6-digit private room code.');
      return;
    }

    setSubmitting(true);
    const socket = getSocket();
    socket.emit(
      'room:join',
      { code: cleanCode, displayName: name },
      (res: {
        ok: boolean;
        error?: string;
        room?: { code: string };
        playerId?: string;
        sessionToken?: string;
        creatorToken?: string;
      }) => {
        setSubmitting(false);
        if (!res.ok || !res.room || !res.playerId || !res.sessionToken) {
          setError(res.error || 'Could not join room.');
          return;
        }
        saveRoomSession({
          code: res.room.code,
          playerId: res.playerId,
          sessionToken: res.sessionToken,
          creatorToken: res.creatorToken,
        });
        navigate(`/room/${res.room.code}`);
      }
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Loading topic...
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-base font-bold text-rose-600">{error || 'Topic not found.'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" /> Back Home
        </Link>
      </div>
    );
  }

  const style = getTopicStyle(topic.color);
  const subtopics = topic.subtopics ?? [];

  // Show Sub-Blocks screen first when clicking a main block that has sub-blocks!
  if (subtopics.length > 0 && !playAll) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Main Topics
        </Link>

        <div
          className={`mb-8 flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r p-6 text-white shadow-lg sm:flex-row sm:items-center sm:p-8 ${style.gradient}`}
        >
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <TopicIcon name={topic.icon} className="h-8 w-8" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                <Layers className="h-3 w-3" /> {subtopics.length} Sub-Blocks
              </span>
              <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
                {topic.name}
              </h1>
              <p className="mt-0.5 text-sm text-white/90">{topic.description}</p>
            </div>
          </div>
          <span className="self-start rounded-full bg-white/20 px-4 py-2 text-sm font-extrabold sm:self-center">
            {topic.questionCount} Total MCQs
          </span>
        </div>

        <div className="mb-5">
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
            Choose a Sub-Block
          </h2>
          <p className="text-sm text-slate-500">
            Pick a focused sub-topic below to play alone or create a private room with friends.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {subtopics.map((sub) => (
            <TopicCard key={sub.id} topic={sub} ctaLabel="Play Sub-Block" />
          ))}

          {/* Mixed option combining all sub-blocks of this topic */}
          <TopicCard
            topic={{
              ...topic,
              id: topic.id,
              name: `All ${topic.name} (Mixed)`,
              icon: 'sparkles',
              color: 'fuchsia',
              isMixed: true,
              subtopics: [],
              description: `Practice random MCQs combined across all ${subtopics.length} ${topic.name} sub-blocks.`,
            }}
            toOverride={`/topic/${topic.id}?play=all`}
            ctaLabel="Play Mixed"
          />
        </div>
      </main>
    );
  }

  const backLink = parentTopic
    ? `/topic/${parentTopic.id}`
    : playAll && subtopics.length > 0
      ? `/topic/${topic.id}`
      : '/';
  const backLabel = parentTopic
    ? `Back to ${parentTopic.name} Sub-Blocks`
    : playAll && subtopics.length > 0
      ? `Back to ${topic.name} Sub-Blocks`
      : 'Back to Topics';

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
      <Link
        to={backLink}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" /> {backLabel}
      </Link>

      {/* Topic Header */}
      <div
        className={`mb-6 flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r p-6 text-white shadow-lg sm:flex-row sm:items-center ${style.gradient}`}
      >
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
            <TopicIcon name={topic.icon} className="h-7 w-7" />
          </div>
          <div>
            {parentTopic && (
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                {parentTopic.name} · Sub-Block
              </div>
            )}
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              {playAll && subtopics.length > 0 ? `All ${topic.name} (Mixed)` : topic.name}
            </h1>
            <p className="text-sm text-white/90">{topic.description}</p>
          </div>
        </div>
        <span className="self-start rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-bold sm:self-center">
          {topic.questionCount} MCQs Ready
        </span>
      </div>

      {/* Mode Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setMode('solo');
            setError('');
          }}
          className={`flex items-center gap-4 rounded-2xl border-2 p-5 text-left transition ${
            mode === 'solo'
              ? 'border-indigo-600 bg-indigo-50/70 shadow-md'
              : 'border-slate-200 bg-white hover:border-indigo-300'
          }`}
        >
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl ${
              mode === 'solo' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <User className="h-6 w-6" />
          </div>
          <div>
            <div className="text-base font-extrabold text-slate-900">Play Alone</div>
            <div className="text-xs text-slate-500">
              Start MCQs immediately with timer & review sheet
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setMode('friends');
            setError('');
          }}
          className={`flex items-center gap-4 rounded-2xl border-2 p-5 text-left transition ${
            mode === 'friends'
              ? 'border-violet-600 bg-violet-50/70 shadow-md'
              : 'border-slate-200 bg-white hover:border-violet-300'
          }`}
        >
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl ${
              mode === 'friends' ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Users className="h-6 w-6" />
          </div>
          <div>
            <div className="text-base font-extrabold text-slate-900">
              Share with Friends
            </div>
            <div className="text-xs text-slate-500">
              Ludo King-style: Create Room (code + Start) or Join
            </div>
          </div>
        </button>
      </div>

      {/* Main Setup Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
            Your Display Name
          </label>
          <input
            type="text"
            maxLength={24}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Enter your name (no login required)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {mode === 'friends' && (
          <div className="mb-6 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setFriendsTab('create');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                friendsTab === 'create'
                  ? 'bg-white text-violet-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              Create Room
            </button>
            <button
              type="button"
              onClick={() => {
                setFriendsTab('join');
                setError('');
              }}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                friendsTab === 'join'
                  ? 'bg-white text-violet-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Join Room
            </button>
          </div>
        )}

        {mode === 'friends' && friendsTab === 'join' ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Enter 6-Digit Private Room Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 482915"
                className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-4 text-center font-mono text-3xl font-black tracking-[0.25em] text-slate-900 outline-none focus:border-violet-500 focus:bg-white"
              />
              <p className="mt-2 text-center text-xs text-slate-500">
                Once you join, wait for the room creator who shared the code to click Start.
              </p>
            </div>
          </div>
        ) : (
          <QuizConfigForm
            config={config}
            onChange={setConfig}
            showMaxPlayers={mode === 'friends'}
          />
        )}

        {error && (
          <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          {mode === 'solo' ? (
            <button
              type="button"
              disabled={submitting}
              onClick={handleStartSolo}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-8 py-3.5 text-base font-extrabold text-white shadow-lg shadow-indigo-200 transition hover:scale-[1.01] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Play className="h-5 w-5 fill-current" />
              )}
              Start Solo Quiz
            </button>
          ) : friendsTab === 'create' ? (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCreateRoom}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-8 py-3.5 text-base font-extrabold text-white shadow-lg shadow-violet-200 transition hover:scale-[1.01] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <PlusCircle className="h-5 w-5" />
              )}
              Create Room & Get Code
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleJoinRoom}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-8 py-3.5 text-base font-extrabold text-white shadow-lg shadow-violet-200 transition hover:scale-[1.01] disabled:opacity-60 sm:w-auto"
            >
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
              Join Room
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
