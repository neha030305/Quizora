export const DEFAULT_CONFIG = {
  questionCount: 10,
  difficulty: 'mixed' as const,
  durationSec: 300,
  negativeMarking: 0.25 as const,
  speedBonus: true,
  source: 'bank' as const,
  maxPlayers: 50,
};

export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationLabel(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.round(sec / 60);
  return `${m} min`;
}

const NAME_KEY = 'compworld_player_name';

export function getSavedPlayerName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}

export function savePlayerName(name: string) {
  localStorage.setItem(NAME_KEY, name.trim());
}

export interface RoomSessionInfo {
  code: string;
  playerId: string;
  sessionToken: string;
  creatorToken?: string;
}

export function saveRoomSession(info: RoomSessionInfo) {
  sessionStorage.setItem(`compworld_room_${info.code}`, JSON.stringify(info));
}

export function getRoomSession(code: string): RoomSessionInfo | null {
  const raw = sessionStorage.getItem(`compworld_room_${code}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RoomSessionInfo;
  } catch {
    return null;
  }
}

export function clearRoomSession(code: string) {
  sessionStorage.removeItem(`compworld_room_${code}`);
}

export function getSeenQuestionIds(topicId: string): string[] {
  try {
    const raw = localStorage.getItem(`compworld_seen_${topicId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordSeenQuestionIds(
  topicId: string,
  ids: string[],
  resetFirst = false
) {
  const base = resetFirst ? [] : getSeenQuestionIds(topicId);
  const merged = Array.from(new Set([...base, ...ids]));
  localStorage.setItem(`compworld_seen_${topicId}`, JSON.stringify(merged));
}

export interface SavedMistakeItem {
  questionId: string;
  topicName?: string;
  questionText: string;
  options: [string, string, string, string];
  difficulty: 'easy' | 'medium' | 'hard';
  correctIndex: number;
  selectedIndex: number | null;
  explanation: string;
  tag: 'mistake' | 'bookmark';
  savedAt: string;
}

const MISTAKES_KEY = 'compworld_mistakes_deck';

export function getSavedMistakes(): SavedMistakeItem[] {
  try {
    const raw = localStorage.getItem(MISTAKES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertMistakes(items: SavedMistakeItem[]) {
  if (!items.length) return;
  const map = new Map(getSavedMistakes().map((i) => [i.questionId, i]));
  for (const item of items) {
    const prev = map.get(item.questionId);
    map.set(item.questionId, {
      ...item,
      tag: prev?.tag === 'bookmark' ? 'bookmark' : item.tag,
    });
  }
  localStorage.setItem(MISTAKES_KEY, JSON.stringify(Array.from(map.values()).slice(-400)));
}

export function toggleBookmarkItem(item: SavedMistakeItem): boolean {
  const map = new Map(getSavedMistakes().map((i) => [i.questionId, i]));
  const existing = map.get(item.questionId);
  let nowBookmarked = false;
  if (existing && existing.tag === 'bookmark') {
    map.delete(item.questionId);
  } else {
    map.set(item.questionId, { ...item, tag: 'bookmark', savedAt: new Date().toISOString() });
    nowBookmarked = true;
  }
  localStorage.setItem(MISTAKES_KEY, JSON.stringify(Array.from(map.values()).slice(-400)));
  return nowBookmarked;
}

export function removeMistakeItem(questionId: string) {
  const filtered = getSavedMistakes().filter((i) => i.questionId !== questionId);
  localStorage.setItem(MISTAKES_KEY, JSON.stringify(filtered));
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function playTimerBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // ignore autoplay restriction
  }
}

export const TOPIC_COLOR_MAP: Record<
  string,
  { bg: string; border: string; iconBg: string; text: string; badge: string; gradient: string }
> = {
  indigo: {
    bg: 'bg-white hover:bg-indigo-50/40',
    border: 'border-indigo-100 hover:border-indigo-300',
    iconBg: 'bg-indigo-600 text-white shadow-indigo-200',
    text: 'text-indigo-700',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    gradient: 'from-indigo-600 to-violet-600',
  },
  amber: {
    bg: 'bg-white hover:bg-amber-50/40',
    border: 'border-amber-100 hover:border-amber-300',
    iconBg: 'bg-amber-500 text-white shadow-amber-200',
    text: 'text-amber-700',
    badge: 'bg-amber-50 text-amber-800 border-amber-100',
    gradient: 'from-amber-500 to-orange-500',
  },
  cyan: {
    bg: 'bg-white hover:bg-cyan-50/40',
    border: 'border-cyan-100 hover:border-cyan-300',
    iconBg: 'bg-cyan-600 text-white shadow-cyan-200',
    text: 'text-cyan-700',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-100',
    gradient: 'from-cyan-600 to-blue-600',
  },
  emerald: {
    bg: 'bg-white hover:bg-emerald-50/40',
    border: 'border-emerald-100 hover:border-emerald-300',
    iconBg: 'bg-emerald-600 text-white shadow-emerald-200',
    text: 'text-emerald-700',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-100',
    gradient: 'from-emerald-600 to-teal-600',
  },
  sky: {
    bg: 'bg-white hover:bg-sky-50/40',
    border: 'border-sky-100 hover:border-sky-300',
    iconBg: 'bg-sky-600 text-white shadow-sky-200',
    text: 'text-sky-700',
    badge: 'bg-sky-50 text-sky-800 border-sky-100',
    gradient: 'from-sky-500 to-indigo-600',
  },
  violet: {
    bg: 'bg-white hover:bg-violet-50/40',
    border: 'border-violet-100 hover:border-violet-300',
    iconBg: 'bg-violet-600 text-white shadow-violet-200',
    text: 'text-violet-700',
    badge: 'bg-violet-50 text-violet-800 border-violet-100',
    gradient: 'from-violet-600 to-purple-600',
  },
  rose: {
    bg: 'bg-white hover:bg-rose-50/40',
    border: 'border-rose-100 hover:border-rose-300',
    iconBg: 'bg-rose-600 text-white shadow-rose-200',
    text: 'text-rose-700',
    badge: 'bg-rose-50 text-rose-800 border-rose-100',
    gradient: 'from-rose-500 to-pink-600',
  },
  fuchsia: {
    bg: 'bg-gradient-to-br from-fuchsia-50 via-white to-indigo-50 hover:from-fuchsia-100/70',
    border: 'border-fuchsia-200 hover:border-fuchsia-400',
    iconBg: 'bg-gradient-to-br from-fuchsia-600 to-indigo-600 text-white shadow-fuchsia-200',
    text: 'text-fuchsia-700',
    badge: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
    gradient: 'from-fuchsia-600 to-indigo-600',
  },
};

export function getTopicStyle(color: string) {
  return TOPIC_COLOR_MAP[color] ?? TOPIC_COLOR_MAP.indigo;
}
