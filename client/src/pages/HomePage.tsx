import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, KeyRound, Loader2, Search, Sparkles, Trophy, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useBranding } from '../lib/branding';
import { getSavedMistakes } from '../lib/utils';
import { Topic } from '../types';
import { TopicCard } from '../components/TopicCard';

export function HomePage() {
  const { accentStyle } = useBranding();
  const [topics, setTopics] = useState<Topic[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const mistakeCount = getSavedMistakes().length;

  useEffect(() => {
    api
      .getTopics()
      .then((res) => setTopics(res.topics))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = topics.filter(
    (t) =>
      t.name.toLowerCase().includes(query.toLowerCase()) ||
      t.description.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero Banner */}
      <section
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br p-6 text-white shadow-xl sm:p-10 ${accentStyle.hero}`}
      >
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              Live Multiplayer & Solo MCQ Arena
            </span>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl">
              Pick a Topic.
              <br />
              Challenge Your Friends.
            </h1>
            <p className="mt-3 text-sm text-indigo-100 sm:text-base">
              Choose a subject block to practice alone, or create a private room with a 6-digit
              code just like Ludo King Friends — with an overall timer, negative marking, speed
              bonuses, and full answer explanations.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/join"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-indigo-700 shadow-lg transition hover:scale-[1.02] hover:bg-indigo-50"
              >
                <KeyRound className="h-4 w-4" />
                Join Room with Code
              </Link>
              <a
                href="#topics"
                className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-5 py-3 text-sm font-bold text-white ring-1 ring-white/30 transition hover:bg-white/25"
              >
                <Trophy className="h-4 w-4" />
                Browse Topic Blocks
              </a>
              {mistakeCount > 0 && (
                <Link
                  to="/mistakes"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-amber-950 shadow-lg transition hover:bg-amber-300"
                >
                  <Bookmark className="h-4 w-4" />
                  Revise Mistakes ({mistakeCount})
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center sm:w-64">
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <Users className="mx-auto h-6 w-6 text-amber-300" />
              <div className="mt-1 text-xl font-black">Up to 200</div>
              <div className="text-[11px] font-medium text-indigo-100">Players / Room</div>
            </div>
            <div className="rounded-2xl bg-white/15 p-4 backdrop-blur">
              <Trophy className="mx-auto h-6 w-6 text-emerald-300" />
              <div className="mt-1 text-xl font-black">Live</div>
              <div className="text-[11px] font-medium text-indigo-100">Final Results Sheet</div>
            </div>
          </div>
        </div>
      </section>

      {/* Topics Grid */}
      <section id="topics" className="mt-10">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Choose a Topic Block
            </h2>
            <p className="text-sm text-slate-500">
              Click any block to play alone or create/join a private friends room.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search topics (e.g. Polity, History)..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
            Loading topic blocks...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-700">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No topic blocks matched &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((topic) => (
              <TopicCard key={topic.id} topic={topic} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
