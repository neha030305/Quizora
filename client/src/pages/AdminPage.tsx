import { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import { api, getSavedAdminPin, setSavedAdminPin } from '../lib/api';
import {
  BRAND_ACCENT_STYLES,
  extractDominantColorFromImage,
  getBrandPalette,
  useBranding,
} from '../lib/branding';
import {
  AccessCodeRecord,
  ActivityOverview,
  BrandAccent,
  BrandingConfig,
  QuestionRecord,
  SystemStatus,
  Topic,
} from '../types';

const COLOR_OPTIONS = ['indigo', 'amber', 'cyan', 'emerald', 'sky', 'violet', 'rose', 'fuchsia'];
const ICON_OPTIONS = [
  'scale',
  'landmark',
  'cpu',
  'flask-conical',
  'globe',
  'trending-up',
  'brain',
  'waves',
  'mountain',
  'map-pin',
  'award',
  'rocket',
  'palette',
  'building-2',
  'book-open',
  'sparkles',
];

export function AdminPage() {
  const { branding, setBrandingLocal } = useBranding();
  const [tab, setTab] = useState<'questions' | 'topics' | 'generate' | 'import' | 'access' | 'branding' | 'activity'>('questions');
  const [brandDraft, setBrandDraft] = useState<BrandingConfig>(branding);
  const [activity, setActivity] = useState<ActivityOverview | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [accessCodes, setAccessCodes] = useState<AccessCodeRecord[]>([]);
  const [acLabel, setAcLabel] = useState('');
  const [acCustom, setAcCustom] = useState('');
  const [acMaxUses, setAcMaxUses] = useState('');
  const [acDays, setAcDays] = useState('30');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState(getSavedAdminPin());
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [pinError, setPinError] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [detectingColor, setDetectingColor] = useState(false);
  const [colorHint, setColorHint] = useState('');

  const [filterTopic, setFilterTopic] = useState('all');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // New Topic form
  const [topicName, setTopicName] = useState('');
  const [topicDesc, setTopicDesc] = useState('');
  const [topicColor, setTopicColor] = useState('indigo');
  const [topicIcon, setTopicIcon] = useState('book-open');
  const [topicOtdb, setTopicOtdb] = useState('');

  // New Question form
  const [qTopicId, setQTopicId] = useState('');
  const [qText, setQText] = useState('');
  const [qOpts, setQOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrect, setQCorrect] = useState(0);
  const [qDiff, setQDiff] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [qExplanation, setQExplanation] = useState('');

  // Generator form
  const [genProvider, setGenProvider] = useState<'opentdb' | 'ai'>('opentdb');
  const [genTopicId, setGenTopicId] = useState('');
  const [genCount, setGenCount] = useState(5);
  const [genDiff, setGenDiff] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [genSave, setGenSave] = useState(true);
  const [genPreview, setGenPreview] = useState<QuestionRecord[]>([]);

  // Import JSON
  const [importJson, setImportJson] = useState('');

  const loadAll = async () => {
    try {
      const [tRes, qRes, sRes] = await Promise.all([
        api.getTopics(),
        api.getQuestions({
          topicId: filterTopic !== 'all' ? filterTopic : undefined,
          search: search || undefined,
        }),
        api.getSystemStatus(),
      ]);
      setTopics(tRes.topics);
      setQuestions(qRes.questions);
      setStatus(sRes);
      api
        .getBranding()
        .then((br) => setBrandDraft(br.branding))
        .catch(() => {});
      api
        .listAccessCodes()
        .then((ac) => setAccessCodes(ac.codes))
        .catch(() => {});
      api
        .getActivityOverview()
        .then((ov) => setActivity(ov))
        .catch(() => {});
      const firstRegular = tRes.topics.find((t) => !t.isMixed);
      if (firstRegular) {
        if (!qTopicId) setQTopicId(firstRegular.id);
        if (!genTopicId) setGenTopicId(firstRegular.id);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Verify Admin PIN server-side BEFORE showing any admin panel controls or data
  useEffect(() => {
    let active = true;
    const bootstrapAuth = async () => {
      try {
        const sRes = await api.getSystemStatus();
        if (!active) return;
        setStatus(sRes);

        if (!sRes.adminPinRequired) {
          setPinUnlocked(true);
          setCheckingAuth(false);
          await loadAll();
          return;
        }

        const saved = getSavedAdminPin();
        if (saved) {
          try {
            const verify = await api.verifyAdminPin(saved);
            if (!active) return;
            if (verify.ok) {
              setPinUnlocked(true);
              setCheckingAuth(false);
              await loadAll();
              return;
            }
          } catch {
            if (!active) return;
            setSavedAdminPin('');
            setPinInput('');
          }
        }
        setPinUnlocked(false);
      } catch (err) {
        if (!active) return;
        setPinError((err as Error).message);
      } finally {
        if (active) setCheckingAuth(false);
      }
    };
    void bootstrapAuth();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pinUnlocked && !checkingAuth) {
      void loadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterTopic]);

  const handleUnlockAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = pinInput.trim();
    if (!candidate) {
      setPinError('Please enter your Admin PIN.');
      return;
    }
    setPinBusy(true);
    setPinError('');
    try {
      const res = await api.verifyAdminPin(candidate);
      if (!res.ok) {
        setPinError('Incorrect Admin PIN.');
        return;
      }
      setSavedAdminPin(candidate);
      setPinUnlocked(true);
      await loadAll();
    } catch (err) {
      setSavedAdminPin('');
      setPinUnlocked(false);
      setPinError((err as Error).message || 'Incorrect Admin PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleLockAdmin = () => {
    setSavedAdminPin('');
    setPinInput('');
    setPinUnlocked(false);
    setPinError('');
    setActivity(null);
    setAccessCodes([]);
  };

  const handleAutoDetectLogoColor = async () => {
    setColorHint('');
    if (!brandDraft.logoUrl.trim()) {
      setColorHint('Paste a Logo URL first, then click Auto-Match.');
      return;
    }
    setDetectingColor(true);
    try {
      const result = await extractDominantColorFromImage(brandDraft.logoUrl);
      if (!result) {
        setColorHint(
          'This logo host blocks automatic color reading (CORS). Click "B&W" for black-and-white logos or pick a color manually below.'
        );
        return;
      }
      if (result.isMonochrome) {
        setBrandDraft((prev) => ({
          ...prev,
          accent: 'monochrome',
          customHex: '#111827',
        }));
        setColorHint('Detected a black & white logo — switched theme to B&W.');
        flash('Detected B&W logo! Click "Save & Apply Live" to publish.');
      } else {
        setBrandDraft((prev) => ({
          ...prev,
          accent: 'custom',
          customHex: result.hex,
        }));
        setColorHint(`Matched dominant logo color: ${result.hex}`);
        flash(`Matched logo color ${result.hex}! Click "Save & Apply Live" to publish.`);
      }
    } finally {
      setDetectingColor(false);
    }
  };

  const flash = (msg: string) => {
    setNotice(msg);
    setError('');
    setTimeout(() => setNotice(''), 3500);
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.createTopic({
        name: topicName,
        description: topicDesc,
        color: topicColor,
        icon: topicIcon,
        otdbCategoryId: topicOtdb ? Number(topicOtdb) : null,
      });
      setTopicName('');
      setTopicDesc('');
      setTopicOtdb('');
      flash('Topic block created!');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTopic = async (id: string) => {
    if (!confirm('Delete this topic block and all its questions?')) return;
    try {
      await api.deleteTopic(id);
      flash('Topic deleted.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.createQuestion({
        topicId: qTopicId,
        questionText: qText,
        options: qOpts,
        correctIndex: qCorrect,
        difficulty: qDiff,
        explanation: qExplanation,
      });
      setQText('');
      setQOpts(['', '', '', '']);
      setQExplanation('');
      setQCorrect(0);
      flash('Question added to the bank!');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await api.deleteQuestion(id);
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      flash('Question removed.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleGenerate = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api.generateQuestions({
        provider: genProvider,
        topicId: genTopicId,
        count: genCount,
        difficulty: genDiff,
        saveToBank: genSave,
      });
      setGenPreview(res.questions);
      flash(
        `Fetched ${res.count} MCQ(s)${res.saved ? ' and saved them to your question bank' : ''}!`
      );
      if (res.saved) await loadAll();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify({ questions }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'compworld-questions.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    setError('');
    setBusy(true);
    try {
      const parsed = JSON.parse(importJson);
      const list = Array.isArray(parsed) ? parsed : parsed.questions;
      const res = await api.createQuestionsBulk(list);
      setImportJson('');
      flash(`Imported ${res.inserted} question(s)!`);
      await loadAll();
    } catch (err) {
      setError(`Import failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.createAccessCode({
        label: acLabel,
        customCode: acCustom || undefined,
        maxUses: acMaxUses ? Number(acMaxUses) : null,
        expiresInDays: acDays ? Number(acDays) : null,
      });
      setAccessCodes((prev) => [res.code, ...prev]);
      setAcLabel('');
      setAcCustom('');
      setAcMaxUses('');
      flash(`Created access code: ${res.code.code}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAccessCode = async (c: AccessCodeRecord) => {
    try {
      const res = await api.setAccessCodeActive(c.id, !c.active);
      setAccessCodes((prev) => prev.map((x) => (x.id === c.id ? res.code : x)));
      flash(res.code.active ? 'Access code re-enabled.' : 'Access code revoked immediately.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteAccessCode = async (id: string) => {
    try {
      await api.deleteAccessCode(id);
      setAccessCodes((prev) => prev.filter((x) => x.id !== id));
      flash('Access code deleted.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.updateBranding(brandDraft);
      setBrandingLocal(res.branding);
      setBrandDraft(res.branding);
      flash('White-label branding updated live!');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetBranding = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await api.resetBranding();
      setBrandingLocal(res.branding);
      setBrandDraft(res.branding);
      flash('Branding reset to defaults.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const refreshActivity = async () => {
    setActivityLoading(true);
    setError('');
    try {
      const ov = await api.getActivityOverview();
      setActivity(ov);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActivityLoading(false);
    }
  };

  const handleClearActivity = async () => {
    if (!confirm('Clear all recorded activity logs?')) return;
    try {
      await api.clearActivityLogs();
      await refreshActivity();
      flash('Activity logs cleared.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (checkingAuth) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" style={{ color: 'var(--brand-primary)' }} />
          Verifying admin access...
        </div>
      </main>
    );
  }

  if (status?.adminPinRequired && !pinUnlocked) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <form
          onSubmit={handleUnlockAdmin}
          className="rounded-3xl border border-slate-200 bg-white p-8 shadow-lg"
        >
          <div className="brand-gradient mx-auto flex h-12 w-12 items-center justify-center rounded-2xl shadow-md">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-center text-xl font-black text-slate-900">
            Admin PIN Required
          </h1>
          <p className="mt-1 text-center text-xs text-slate-500">
            Enter your server <code>ADMIN_PIN</code> to unlock owner controls.
          </p>
          <input
            type="password"
            autoFocus
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value);
              if (pinError) setPinError('');
            }}
            placeholder="Enter ADMIN_PIN"
            className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-center text-base font-bold outline-none focus:border-slate-500"
          />
          {pinError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {pinError}
            </div>
          )}
          <button
            type="submit"
            disabled={pinBusy}
            className="brand-gradient mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold shadow-md disabled:opacity-60"
          >
            {pinBusy && <Loader2 className="h-4 w-4 animate-spin" />}
            Unlock Admin
          </button>
        </form>
      </main>
    );
  }

  const regularTopics = topics.filter((t) => !t.isMixed);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            Admin Control Panel
          </h1>
          <p className="text-sm text-slate-500">
            Manage topic blocks, edit MCQs, or generate fresh questions via Open Trivia DB / AI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              status?.aiEnabled
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
            }`}
          >
            AI: {status?.aiEnabled ? 'Configured' : 'Key Not Set (.env)'}
          </span>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
            {questions.length} MCQs Loaded
          </span>
          {status?.adminPinRequired && (
            <button
              type="button"
              onClick={handleLockAdmin}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Lock Admin
            </button>
          )}
        </div>
      </div>

      {status && !status.adminPinRequired && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          <strong>Admin password is NOT enabled on this server:</strong> <code>ADMIN_PIN</code> is
          not set, so anyone visiting <code>/admin</code> can enter without a password. Add{' '}
          <code>ADMIN_PIN=your-secret-pin</code> in <strong>Render Dashboard → Environment</strong>{' '}
          (or <code>server/.env</code>) and redeploy to lock it immediately.
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ['questions', 'Questions Bank'],
            ['topics', 'Topic Blocks'],
            ['generate', 'Generate (API / AI)'],
            ['import', 'Import / Export'],
            ['access', 'Access Codes'],
            ['branding', 'Branding'],
            ['activity', 'Live Activity'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === id
                ? 'brand-solid shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* QUESTIONS TAB */}
      {tab === 'questions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={handleCreateQuestion}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
              <Plus className="h-4 w-4 text-indigo-600" /> Add New MCQ
            </h2>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={qTopicId}
                onChange={(e) => setQTopicId(e.target.value)}
                required
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-indigo-500"
              >
                {regularTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={qDiff}
                onChange={(e) => setQDiff(e.target.value as 'easy' | 'medium' | 'hard')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-indigo-500"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <textarea
              required
              rows={3}
              value={qText}
              onChange={(e) => setQText(e.target.value)}
              placeholder="Question text..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />

            <div className="space-y-2">
              {qOpts.map((val, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correctIdx"
                    checked={qCorrect === idx}
                    onChange={() => setQCorrect(idx)}
                    title="Mark as correct answer"
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <input
                    required
                    type="text"
                    value={val}
                    onChange={(e) => {
                      const next = [...qOpts] as [string, string, string, string];
                      next[idx] = e.target.value;
                      setQOpts(next);
                    }}
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium outline-none focus:border-indigo-500"
                  />
                </div>
              ))}
              <p className="text-[11px] text-slate-500">
                Select the radio button beside the correct option.
              </p>
            </div>

            <textarea
              rows={2}
              value={qExplanation}
              onChange={(e) => setQExplanation(e.target.value)}
              placeholder="Explanation (shown on the Final Results Sheet)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              Save Question
            </button>
          </form>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <select
                value={filterTopic}
                onChange={(e) => setFilterTopic(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="all">All Topics</option>
                {regularTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.questionCount})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void loadAll()}
                placeholder="Search question text & press Enter..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => void loadAll()}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
              >
                Filter
              </button>
            </div>

            <div className="max-h-[600px] space-y-3 overflow-y-auto pr-1">
              {questions.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">
                        {q.topicName}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 capitalize text-slate-600">
                        {q.difficulty}
                      </span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 uppercase text-emerald-700">
                        {q.source}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteQuestion(q.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{q.questionText}</p>
                  <div className="mt-2 grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                    {q.options.map((o, idx) => (
                      <div
                        key={idx}
                        className={
                          idx === q.correctIndex
                            ? 'font-bold text-emerald-700'
                            : 'text-slate-600'
                        }
                      >
                        {String.fromCharCode(65 + idx)}. {o}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TOPICS TAB */}
      {tab === 'topics' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
          <form
            onSubmit={handleCreateTopic}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-base font-extrabold text-slate-900">Create Topic Block</h2>
            <input
              required
              type="text"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
              placeholder="Topic name (e.g. Current Affairs)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            <textarea
              rows={2}
              value={topicDesc}
              onChange={(e) => setTopicDesc(e.target.value)}
              placeholder="Short description"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={topicColor}
                onChange={(e) => setTopicColor(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold capitalize"
              >
                {COLOR_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={topicIcon}
                onChange={(e) => setTopicIcon(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                {ICON_OPTIONS.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="number"
              value={topicOtdb}
              onChange={(e) => setTopicOtdb(e.target.value)}
              placeholder="Optional Open Trivia DB category ID (e.g. 23)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              Add Topic Block
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {topics.map((t) => (
              <div
                key={t.id}
                className="flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="font-extrabold text-slate-900">{t.name}</div>
                  <div className="text-xs text-slate-500">{t.description}</div>
                  <div className="mt-2 text-xs font-bold text-indigo-700">
                    {t.questionCount} MCQs
                  </div>
                </div>
                {!t.isMixed && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteTopic(t.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GENERATE TAB */}
      {tab === 'generate' && (
        <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <Sparkles className="h-5 w-5 text-violet-600" /> Dynamic Question Generator
            </h2>
            <p className="text-sm text-slate-500">
              Pull fresh MCQs from free <strong>Open Trivia DB</strong> or generate custom
              competitive-exam MCQs using <strong>Gemini / OpenAI</strong> (configured via{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">server/.env</code>).
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <select
              value={genProvider}
              onChange={(e) => setGenProvider(e.target.value as 'opentdb' | 'ai')}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold"
            >
              <option value="opentdb">Open Trivia DB (Free)</option>
              <option value="ai">
                AI Generator {status?.aiEnabled ? '(Ready)' : '(Key Required)'}
              </option>
            </select>
            <select
              value={genTopicId}
              onChange={(e) => setGenTopicId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold"
            >
              {regularTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              value={genDiff}
              onChange={(e) =>
                setGenDiff(e.target.value as 'easy' | 'medium' | 'hard' | 'mixed')
              }
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold capitalize"
            >
              <option value="mixed">Mixed</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <input
              type="number"
              min={1}
              max={20}
              value={genCount}
              onChange={(e) => setGenCount(Number(e.target.value))}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={genSave}
                onChange={(e) => setGenSave(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              Automatically save fetched questions to SQLite bank
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generate MCQs
            </button>
          </div>

          {genPreview.length > 0 && (
            <div className="space-y-2 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-extrabold text-slate-800">
                Generated Preview ({genPreview.length})
              </h3>
              {genPreview.map((q) => (
                <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="font-bold text-slate-900">{q.questionText}</div>
                  <div className="mt-1 text-emerald-700">
                    Answer: {q.options[q.correctIndex]}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* IMPORT / EXPORT TAB */}
      {tab === 'import' && (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Bulk JSON Import / Export
              </h2>
              <p className="text-xs text-slate-500">
                Export your entire bank as JSON backup or paste an array of questions to bulk import.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white"
            >
              <Download className="h-4 w-4" /> Export JSON
            </button>
          </div>

          <textarea
            rows={10}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder={`[\n  {\n    "topicId": "polity",\n    "questionText": "Example question?",\n    "options": ["A", "B", "C", "D"],\n    "correctIndex": 0,\n    "difficulty": "easy",\n    "explanation": "Why A is right"\n  }\n]`}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            disabled={busy || !importJson.trim()}
            onClick={() => void handleImport()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            <Upload className="h-4 w-4" /> Import Questions
          </button>
        </div>
      )}

      {/* ACCESS CODES TAB */}
      {tab === 'access' && (
        <div className="space-y-6">
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
              status?.accessRequired
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {status?.accessRequired ? (
              <span>
                <strong>Site Locked (Private Mode ON):</strong> Visitors must enter an active Access
                Code below before accessing topics, MCQs, or multiplayer rooms.
              </span>
            ) : (
              <span>
                <strong>Private Mode is currently OFF.</strong> To block unauthorized access on
                Render, add env var <code>ACCESS_REQUIRED=true</code> (and <code>ADMIN_PIN</code>)
                in your Render dashboard.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
            <form
              onSubmit={handleCreateAccessCode}
              className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                <KeyRound className="h-4 w-4 text-indigo-600" /> Generate Client Access Code
              </h2>
              <input
                required
                type="text"
                value={acLabel}
                onChange={(e) => setAcLabel(e.target.value)}
                placeholder="Client / batch name (e.g. Sharma SSC)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={acCustom}
                onChange={(e) => setAcCustom(e.target.value)}
                placeholder="Custom code (optional, auto if blank)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-xs uppercase outline-none focus:border-indigo-500"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Max Uses / Devices
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={acMaxUses}
                    onChange={(e) => setAcMaxUses(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500">
                    Valid For (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={acDays}
                    onChange={(e) => setAcDays(e.target.value)}
                    placeholder="Never expires"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
              >
                Create Access Code
              </button>
            </form>

            <div className="space-y-3">
              {accessCodes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                  No access codes created yet. Generate one on the left to grant a client access.
                </div>
              ) : (
                accessCodes.map((c) => (
                  <div
                    key={c.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs ${
                      c.active ? 'border-slate-200 bg-white' : 'border-rose-200 bg-rose-50/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-black text-indigo-700">
                          {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(c.code);
                            setCopiedId(c.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-200"
                        >
                          {copiedId === c.id ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Check className="h-3 w-3" /> Copied
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Copy className="h-3 w-3" /> Copy
                            </span>
                          )}
                        </button>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            c.active
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {c.active ? 'ACTIVE' : 'REVOKED'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-slate-600">
                        {c.label} · Uses: {c.usedCount}/{c.maxUses ?? '∞'}
                        {c.expiresAt
                          ? ` · Expires ${new Date(c.expiresAt).toLocaleDateString()}`
                          : ' · No expiry'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleAccessCode(c)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                          c.active
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        }`}
                      >
                        {c.active ? 'Revoke' : 'Re-enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAccessCode(c.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* WHITE-LABEL BRANDING TAB */}
      {tab === 'branding' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
          <form
            onSubmit={handleSaveBranding}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Palette className="h-5 w-5 text-indigo-600" /> White-Label Branding
              </h2>
              <p className="text-xs text-slate-500">
                Rebrand this app for any coaching center or creator instantly — no rebuild needed.
                Changes also apply to the Private Access Gate screen.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Brand / Institute Name
                </label>
                <input
                  required
                  type="text"
                  maxLength={60}
                  value={brandDraft.appName}
                  onChange={(e) => setBrandDraft({ ...brandDraft, appName: e.target.value })}
                  placeholder="e.g. Sharma SSC Academy"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Tagline
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={brandDraft.tagline}
                  onChange={(e) => setBrandDraft({ ...brandDraft, tagline: e.target.value })}
                  placeholder="e.g. Daily Live Quiz Arena"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Logo URL (Optional)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  maxLength={400}
                  value={brandDraft.logoUrl}
                  onChange={(e) => {
                    setBrandDraft({ ...brandDraft, logoUrl: e.target.value });
                    if (colorHint) setColorHint('');
                  }}
                  placeholder="https://example.com/logo.png (leave blank for Trophy icon)"
                  className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-slate-500"
                />
                <button
                  type="button"
                  disabled={detectingColor}
                  onClick={() => void handleAutoDetectLogoColor()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60"
                >
                  {detectingColor ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  Auto-Match Logo
                </button>
              </div>
              {colorHint && (
                <p className="mt-1.5 text-[11px] font-semibold text-amber-700">{colorHint}</p>
              )}
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold uppercase text-slate-600">
                Website Theme Color
              </label>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                {(Object.keys(BRAND_ACCENT_STYLES) as BrandAccent[]).map((key) => {
                  const st = BRAND_ACCENT_STYLES[key];
                  const active = brandDraft.accent === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBrandDraft({ ...brandDraft, accent: key })}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-2 text-[11px] font-bold transition ${
                        active
                          ? 'border-slate-900 bg-slate-50 shadow-xs'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`h-6 w-6 rounded-full ${key === 'custom' ? '' : st.swatch}`}
                        style={
                          key === 'custom'
                            ? { backgroundColor: brandDraft.customHex || '#4f46e5' }
                            : undefined
                        }
                      />
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <input
                  type="color"
                  aria-label="Custom Brand Color"
                  value={
                    /^#[0-9a-fA-F]{6}$/.test(brandDraft.customHex)
                      ? brandDraft.customHex
                      : '#4f46e5'
                  }
                  onChange={(e) =>
                    setBrandDraft({
                      ...brandDraft,
                      accent: 'custom',
                      customHex: e.target.value,
                    })
                  }
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                />
                <div className="flex flex-1 flex-col gap-0.5">
                  <span className="text-[11px] font-bold text-slate-700">
                    Custom Hex Color (matches any exact logo color)
                  </span>
                  <input
                    type="text"
                    maxLength={7}
                    value={brandDraft.customHex}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBrandDraft({
                        ...brandDraft,
                        accent: /^#[0-9a-fA-F]{6}$/.test(val) ? 'custom' : brandDraft.accent,
                        customHex: val,
                      });
                    }}
                    placeholder="#111827"
                    className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs font-bold uppercase outline-none focus:border-slate-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                Contact / Help Note (Shown on Access Gate)
              </label>
              <input
                type="text"
                maxLength={160}
                value={brandDraft.contactNote}
                onChange={(e) => setBrandDraft({ ...brandDraft, contactNote: e.target.value })}
                placeholder="e.g. Need an access code? WhatsApp +91 98765 43210"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="brand-gradient rounded-xl px-6 py-2.5 text-sm font-extrabold shadow transition hover:opacity-95 disabled:opacity-60"
              >
                Save & Apply Live
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleResetBranding()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
              </button>
            </div>
          </form>

          {/* Live Preview Card */}
          {(() => {
            const previewPalette = getBrandPalette(brandDraft.accent, brandDraft.customHex);
            const previewBg = {
              backgroundImage: `linear-gradient(135deg, ${previewPalette.primary}, ${previewPalette.secondary})`,
              color: previewPalette.contrast,
            };
            return (
              <div className="space-y-4">
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Live Preview
                  </div>
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3">
                    {brandDraft.logoUrl ? (
                      <img
                        src={brandDraft.logoUrl}
                        alt="Preview"
                        className="h-10 w-10 rounded-xl bg-white object-cover ring-1 ring-slate-200"
                      />
                    ) : (
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl"
                        style={previewBg}
                      >
                        <Trophy className="h-5 w-5" />
                      </span>
                    )}
                    <div>
                      <div className="text-base font-extrabold text-slate-900">
                        {brandDraft.appName || 'CompWorld'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {brandDraft.tagline || 'Competitive Quiz Arena'}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl p-5 shadow-sm" style={previewBg}>
                    <div className="text-lg font-black">{brandDraft.appName || 'CompWorld'}</div>
                    <div className="mt-1 text-xs opacity-90">
                      {brandDraft.tagline || 'Pick a Topic. Challenge Your Friends.'}
                    </div>
                  </div>
                  {brandDraft.contactNote && (
                    <div className="mt-3 text-center text-[11px] text-slate-500">
                      {brandDraft.contactNote}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* OWNER-ONLY LIVE ACTIVITY TAB */}
      {tab === 'activity' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
                <Activity className="h-5 w-5 text-emerald-600" /> Owner-Only Live Activity
              </h2>
              <p className="text-xs text-slate-500">
                Only visible inside <code>/admin</code> (locked behind your <code>ADMIN_PIN</code>).
                Regular players and clients cannot see this.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshActivity()}
                disabled={activityLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${activityLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => void handleClearActivity()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear Logs
              </button>
            </div>
          </div>

          {/* Summary KPI Counters */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Live Rooms', activity?.activeRooms.length ?? 0, 'text-emerald-700'],
              ['Site Visits', activity?.counts.site_visit ?? 0, 'text-indigo-700'],
              ['Code Unlocks', activity?.counts.code_redeemed ?? 0, 'text-amber-700'],
              ['Solo Starts', activity?.counts.solo_start ?? 0, 'text-sky-700'],
              ['Solo Finishes', activity?.counts.solo_finish ?? 0, 'text-emerald-700'],
              ['Rooms Created', activity?.counts.room_create ?? 0, 'text-violet-700'],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  {label}
                </div>
                <div className={`mt-1 font-mono text-2xl font-black ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          {/* Active Live Rooms */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-700">
              <Users className="h-4 w-4 text-emerald-600" /> Active Multiplayer Rooms Right Now
            </h3>
            {!activity?.activeRooms.length ? (
              <p className="text-sm text-slate-500">No rooms are active right now.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activity.activeRooms.map((r) => (
                  <div key={r.code} className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-black text-indigo-700">
                        Room {r.code}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700 shadow-xs">
                        {r.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-800">
                      {r.topicName} · {r.questionCount} Qs
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      Creator: {r.creatorName} · Players: {r.connectedCount}/{r.playerCount} (max{' '}
                      {r.maxPlayers})
                    </div>
                    {r.players.length > 0 && (
                      <div className="mt-2 truncate text-[11px] text-slate-500">
                        In room: {r.players.join(', ')}
                        {r.playerCount > r.players.length ? ` +${r.playerCount - r.players.length} more` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Log Feed */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3.5 text-sm font-extrabold text-slate-900">
              Recent Activity Feed ({activity?.logs.length ?? 0} latest events)
            </div>
            {!activity?.logs.length ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No activity recorded yet. Visits, code unlocks, solo quizzes, and room games will
                appear here live!
              </div>
            ) : (
              <div className="max-h-[480px] overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-3 py-2.5">Event</th>
                      <th className="px-3 py-2.5">Who / Client</th>
                      <th className="px-3 py-2.5">Topic / Room</th>
                      <th className="px-4 py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activity.logs.map((log) => {
                      const badgeCls =
                        log.eventType === 'code_redeemed'
                          ? 'bg-amber-100 text-amber-800'
                          : log.eventType.endsWith('finish')
                            ? 'bg-emerald-100 text-emerald-700'
                            : log.eventType.startsWith('room_')
                              ? 'bg-violet-100 text-violet-700'
                              : log.eventType === 'solo_start'
                                ? 'bg-sky-100 text-sky-700'
                                : 'bg-slate-100 text-slate-700';
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                            {new Date(log.createdAt).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badgeCls}`}>
                              {log.eventType.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-bold text-slate-800">
                            {log.actor || 'Visitor'}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600">
                            {log.topicName}
                            {log.roomCode ? ` (Room ${log.roomCode})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
