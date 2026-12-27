import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2, Users } from 'lucide-react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import {
  formatDurationLabel,
  getSavedPlayerName,
  savePlayerName,
  saveRoomSession,
} from '../lib/utils';

export function JoinCodePage() {
  const { code: routeCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();

  const [code, setCode] = useState((routeCode ?? '').replace(/\D/g, '').slice(0, 6));
  const [name, setName] = useState(getSavedPlayerName());
  const [preview, setPreview] = useState<{
    topicName: string;
    creatorName: string;
    playerCount: number;
    maxPlayers: number;
    questionCount: number;
    durationSec: number;
    status: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    const clean = code.replace(/\D/g, '');
    if (clean.length !== 6) {
      setPreview(null);
      return;
    }
    api
      .previewRoom(clean)
      .then((res) => {
        setPreview({
          topicName: res.room.topicName,
          creatorName: res.room.creatorName,
          playerCount: res.room.playerCount,
          maxPlayers: res.room.maxPlayers,
          questionCount: res.room.config.questionCount,
          durationSec: res.room.config.durationSec,
          status: res.room.status,
        });
        setError('');
      })
      .catch(() => setPreview(null));
  }, [code]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = code.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Please enter a valid 6-digit private room code.');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter your display name.');
      return;
    }
    savePlayerName(cleanName);
    setJoining(true);

    const socket = getSocket();
    socket.emit(
      'room:join',
      { code: cleanCode, displayName: cleanName },
      (res: {
        ok: boolean;
        error?: string;
        room?: { code: string };
        playerId?: string;
        sessionToken?: string;
        creatorToken?: string;
      }) => {
        setJoining(false);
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

  return (
    <main className="mx-auto max-w-lg px-4 py-10 sm:px-6">
      <Link
        to="/"
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-600"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Topics
      </Link>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-md">
            <KeyRound className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900">Join Private Room</h1>
            <p className="text-xs text-slate-500">
              Enter the 6-digit code shared by your friend
            </p>
          </div>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Private Room Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-4 text-center font-mono text-3xl font-black tracking-[0.25em] text-slate-900 outline-none focus:border-violet-500 focus:bg-white"
            />
          </div>

          {preview && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold">{preview.topicName}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-emerald-700">
                  <Users className="h-3 w-3" /> {preview.playerCount}/{preview.maxPlayers}
                </span>
              </div>
              <div className="mt-1 text-emerald-700">
                Created by {preview.creatorName} · {preview.questionCount} Qs ·{' '}
                {formatDurationLabel(preview.durationSec)}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Your Display Name
            </label>
            <input
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-indigo-500 focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={joining}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 py-3.5 text-base font-extrabold text-white shadow-lg shadow-violet-200 transition hover:scale-[1.01] disabled:opacity-60"
          >
            {joining ? <Loader2 className="h-5 w-5 animate-spin" /> : <KeyRound className="h-5 w-5" />}
            Join Room
          </button>
        </form>
      </div>
    </main>
  );
}
