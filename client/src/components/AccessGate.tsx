import { ReactNode, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { KeyRound, Loader2, Lock } from 'lucide-react';
import { api, setSavedAccessToken } from '../lib/api';
import { useBranding } from '../lib/branding';
import { reconnectSocketWithToken } from '../lib/socket';

export function AccessGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isAdminRoute = pathname.startsWith('/admin');
  const { branding, accentStyle } = useBranding();

  const [checking, setChecking] = useState(true);
  const [locked, setLocked] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAdminRoute) {
      setChecking(false);
      return;
    }
    api
      .getAccessStatus()
      .then((res) => {
        setLocked(res.required && !res.unlocked);
      })
      .catch(() => {
        setLocked(false);
      })
      .finally(() => setChecking(false));
  }, [isAdminRoute]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.verifyAccessCode(code);
      setSavedAccessToken(res.token);
      reconnectSocketWithToken();
      setLocked(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (isAdminRoute) {
    return <>{children}</>;
  }

  if (checking) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
        Verifying access...
      </div>
    );
  }

  if (!locked) {
    return <>{children}</>;
  }

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-9">
        {branding.logoUrl ? (
          <img
            src={branding.logoUrl}
            alt={branding.appName}
            className="mx-auto h-16 w-16 rounded-2xl object-cover shadow-lg"
          />
        ) : (
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${accentStyle.logoBg}`}
          >
            <Lock className="h-7 w-7" />
          </div>
        )}

        <h1 className="mt-5 text-center text-2xl font-black tracking-tight text-slate-900">
          {branding.appName}
        </h1>
        <p className="mt-2 text-center text-sm text-slate-500">
          Private access required. Enter the approved invite code provided by the owner to unlock.
        </p>

        <form onSubmit={handleUnlock} className="mt-6 space-y-4">
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="e.g. QZ-ABCD-1234"
            className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3.5 text-center font-mono text-lg font-black tracking-widest text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
          />

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:scale-[1.01] disabled:opacity-60 ${accentStyle.button}`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            Unlock {branding.appName}
          </button>
        </form>

        {branding.contactNote && (
          <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs font-medium text-slate-500">
            {branding.contactNote}
          </p>
        )}
      </div>
    </main>
  );
}
