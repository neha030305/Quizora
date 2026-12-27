import {
  ArrowRight,
  Award,
  BookOpen,
  Bookmark,
  Brain,
  Building2,
  Compass,
  Cpu,
  Flag,
  Flame,
  FlaskConical,
  Globe,
  Landmark,
  Layers,
  MapPin,
  Mountain,
  Palette,
  Rocket,
  Scale,
  Shield,
  Sparkles,
  TrendingUp,
  Waves,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Topic } from '../types';
import { getSeenQuestionIds, getTopicStyle } from '../lib/utils';

export function TopicIcon({ name, className = 'h-6 w-6' }: { name: string; className?: string }) {
  switch (name) {
    case 'scale':
      return <Scale className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'flask-conical':
      return <FlaskConical className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'trending-up':
      return <TrendingUp className={className} />;
    case 'brain':
      return <Brain className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'waves':
      return <Waves className={className} />;
    case 'mountain':
      return <Mountain className={className} />;
    case 'map-pin':
      return <MapPin className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'building-2':
      return <Building2 className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flag':
      return <Flag className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'bookmark':
      return <Bookmark className={className} />;
    default:
      return <BookOpen className={className} />;
  }
}

export function TopicCard({
  topic,
  toOverride,
  ctaLabel,
}: {
  topic: Topic;
  toOverride?: string;
  ctaLabel?: string;
}) {
  const style = getTopicStyle(topic.color);
  const subCount = topic.subtopics?.length ?? 0;
  const href = toOverride ?? `/topic/${topic.id}`;

  // Calculate personal mastery progress using locally tracked seen question IDs
  const seenCount = topic.isMixed
    ? 0
    : topic.subtopics?.length
      ? topic.subtopics.reduce((acc, s) => acc + getSeenQuestionIds(s.id).length, 0) +
        getSeenQuestionIds(topic.id).length
      : getSeenQuestionIds(topic.id).length;
  const masteryPct =
    topic.questionCount > 0 ? Math.min(100, Math.round((seenCount / topic.questionCount) * 100)) : 0;

  return (
    <Link
      to={href}
      className={`group relative flex flex-col justify-between rounded-2xl border-2 p-5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${style.bg} ${style.border}`}
    >
      <div>
        <div className="mb-4 flex items-start justify-between gap-2">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl shadow-md transition-transform duration-200 group-hover:scale-110 ${style.iconBg}`}
          >
            <TopicIcon name={topic.icon} className="h-6 w-6" />
          </div>
          <div className="flex flex-col items-end gap-1">
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${style.badge}`}
            >
              {topic.questionCount} MCQs
            </span>
            {subCount > 0 && (
              <span className="rounded-full bg-slate-900/5 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                {subCount} Sub-blocks
              </span>
            )}
          </div>
        </div>

        <h3 className="text-lg font-extrabold tracking-tight text-slate-900">
          {topic.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
          {topic.description || 'Test your knowledge solo or challenge friends in a live room.'}
        </p>
      </div>

      <div className="mt-4">
        {!topic.isMixed && seenCount > 0 && (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
              <span>Mastery</span>
              <span>
                {Math.min(seenCount, topic.questionCount)}/{topic.questionCount} ({masteryPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${masteryPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <div className="flex gap-1.5 text-[11px] font-semibold text-slate-500">
          {topic.isMixed ? (
            <span>All Topics</span>
          ) : (
            <span>
              E:{topic.difficultyBreakdown?.easy ?? 0} · M:
              {topic.difficultyBreakdown?.medium ?? 0} · H:
              {topic.difficultyBreakdown?.hard ?? 0}
            </span>
          )}
        </div>
        <span
          className={`inline-flex items-center gap-1 text-xs font-bold ${style.text}`}
        >
          {ctaLabel ?? (subCount > 0 ? 'Explore' : 'Play')}
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
        </span>
      </div>
      </div>
    </Link>
  );
}
