import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Loader2,
  LogOut,
  MessageCircle,
  Play,
  Settings2,
  Share2,
  ShieldAlert,
  UserX,
  Users,
  Zap,
} from 'lucide-react';
import { PublicRoomState, QuizConfig } from '../types';
import { formatDurationLabel } from '../lib/utils';
import { QuizConfigForm } from './QuizConfigForm';

const REACTIONS = ['👋', '🔥', '💪', '😂', '🚀', '🎯'];

interface Props {
  room: PublicRoomState;
  currentPlayerId: string;
  isCreator: boolean;
  starting: boolean;
  reactions: Array<{ id: number; displayName: string; emoji: string }>;
  onStart: () => void;
  onKick: (playerId: string) => void;
  onToggleReady: () => void;
  onUpdateConfig: (cfg: QuizConfig) => void;
  onReaction: (emoji: string) => void;
  onLeave: () => void;
}

export function RoomLobby({
  room,
  currentPlayerId,
  isCreator,
  starting,
  reactions,
  onStart,
  onKick,
  onToggleReady,
  onUpdateConfig,
  onReaction,
  onLeave,
}: Props) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const inviteUrl = `${window.location.origin}/join/${room.code}`;
  const shareText = `Join my ${room.topicName} quiz room on CompWorld! Private Code: ${room.code}\n${inviteUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const me = room.players.find((p) => p.id === currentPlayerId);
  const readyCount = room.players.filter((p) => p.ready || p.isCreator).length;

  const copyCode = async () => {
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'CompWorld Quiz Room', text: shareText, url: inviteUrl });
        return;
      } catch {
        // cancelled or unavailable
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Room Code Banner */}
      <div className="overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-6 text-white shadow-xl shadow-indigo-200/60 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              {room.topicName} · Private Room
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              {isCreator ? 'Share Your Room Code' : 'Waiting Lobby'}
            </h2>
            <p className="mt-1 text-sm text-indigo-100">
              {isCreator
                ? 'Send this 6-digit code to friends. Only you can edit rules and click Start.'
                : 'Click "I\'m Ready!" below and wait for the room creator to start.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white backdrop-blur transition hover:bg-white/25"
          >
            <LogOut className="h-3.5 w-3.5" />
            Leave
          </button>
        </div>

        <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-white/25 bg-white/10 px-6 py-4 backdrop-blur">
            <span className="font-mono text-4xl font-black tracking-[0.22em] sm:text-5xl">
              {room.code}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-col">
            <button
              type="button"
              onClick={copyCode}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-indigo-700 shadow-md transition hover:bg-indigo-50 sm:px-4 sm:text-sm"
            >
              {copiedCode ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copiedCode ? 'Copied' : 'Copy'}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-emerald-600 sm:px-4 sm:text-sm"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={shareInvite}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-indigo-900/40 px-3 py-2.5 text-xs font-bold text-white ring-1 ring-white/30 transition hover:bg-indigo-900/60 sm:px-4 sm:text-sm"
            >
              {copiedLink ? <Check className="h-4 w-4 text-emerald-300" /> : <Share2 className="h-4 w-4" />}
              {copiedLink ? 'Copied' : 'Share'}
            </button>
          </div>
        </div>

        {/* Quiz Rules Pills */}
        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-white/15 px-3 py-1">
            {room.config.questionCount} Questions
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1 capitalize">
            {room.config.difficulty} Difficulty
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1">
            <Clock className="h-3.5 w-3.5" />
            {formatDurationLabel(room.config.durationSec)} Overall
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1">
            <ShieldAlert className="h-3.5 w-3.5" />
            Negative: {room.config.negativeMarking === 0 ? 'Off' : `-${room.config.negativeMarking}`}
          </span>
          {room.config.speedBonus && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/25 px-3 py-1 text-emerald-100">
              <Zap className="h-3.5 w-3.5" />
              Speed Bonus ON
            </span>
          )}
          {isCreator && (
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className="ml-auto inline-flex items-center gap-1 rounded-full bg-white/25 px-3 py-1 text-xs font-bold text-white transition hover:bg-white/35"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {showSettings ? 'Hide Rules' : 'Edit Rules'}
            </button>
          )}
        </div>
      </div>

      {/* Live Creator Settings Editor */}
      {isCreator && showSettings && (
        <div className="rounded-3xl border border-indigo-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-indigo-700">
            Update Match Rules (Synced Live to Friends)
          </h3>
          <QuizConfigForm config={room.config} onChange={onUpdateConfig} showMaxPlayers />
        </div>
      )}

      {/* Floating Reactions Toast Bar */}
      {reactions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {reactions.slice(-5).map((r) => (
            <span
              key={r.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-slate-800 shadow-xs"
            >
              <span className="text-base">{r.emoji}</span> {r.displayName}
            </span>
          ))}
        </div>
      )}

      {/* Player Roster */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Users className="h-5 w-5 text-indigo-600" />
            Players in Room
          </h3>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              {readyCount}/{room.players.length} Ready
            </span>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              {room.players.length} / {room.maxPlayers}
            </span>
          </div>
        </div>

        <div className="grid max-h-[340px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {room.players.map((p) => {
            const isMe = p.id === currentPlayerId;
            const isReady = p.isCreator || Boolean(p.ready);
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                  p.isCreator
                    ? 'border-amber-200 bg-amber-50/70'
                    : isMe
                      ? 'border-indigo-200 bg-indigo-50/60'
                      : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm font-black text-white shadow-sm ${
                      p.isCreator ? 'bg-amber-500' : 'bg-indigo-600'
                    }`}
                  >
                    {p.displayName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <span>{p.displayName}</span>
                      {isMe && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          YOU
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      {p.isCreator ? (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Crown className="h-3.5 w-3.5" /> Room Creator
                        </span>
                      ) : isReady ? (
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                          <Check className="h-3.5 w-3.5" /> Ready
                        </span>
                      ) : (
                        <span>Not ready yet</span>
                      )}
                      {!p.connected && (
                        <span className="text-rose-500">· Reconnecting</span>
                      )}
                    </div>
                  </div>
                </div>

                {isCreator && !p.isCreator && (
                  <button
                    type="button"
                    onClick={() => onKick(p.id)}
                    title="Remove player"
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <UserX className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Emoji Reactions */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
            React:
          </span>
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onReaction(emoji)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-base transition hover:scale-110 hover:bg-white"
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Action Footer */}
        <div className="mt-5 border-t border-slate-100 pt-5">
          {isCreator ? (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <p className="text-sm text-slate-500">
                {room.players.length < 2
                  ? 'Wait for friends or start now to practice.'
                  : `${readyCount}/${room.players.length} ready — click Start whenever you want!`}
              </p>
              <button
                type="button"
                disabled={starting}
                onClick={onStart}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-8 py-3.5 text-base font-extrabold text-white shadow-lg shadow-emerald-200 transition hover:scale-[1.02] disabled:opacity-60 sm:w-auto"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Preparing Quiz...
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" />
                    Start Quiz
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Waiting for the room creator to click Start...
              </div>
              <button
                type="button"
                onClick={onToggleReady}
                className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold shadow-sm transition ${
                  me?.ready
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border-2 border-emerald-500 bg-white text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                <Check className="h-4 w-4" />
                {me?.ready ? 'Ready! (Click to undo)' : "I'm Ready!"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
