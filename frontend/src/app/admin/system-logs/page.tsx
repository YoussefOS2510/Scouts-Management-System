'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '../../../lib/LanguageContext';
import { useAuth } from '../../../lib/AuthContext';
import {
  Terminal,
  ShieldAlert,
  Database,
  Activity,
  Server,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Sparkles,
} from 'lucide-react';

export default function SystemLogsPage() {
  const { language } = useLanguage();
  const { currentUser, isSuperAdmin, can, isLoadingPermissions } = useAuth();

  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasServerGeminiKey, setHasServerGeminiKey] = useState<boolean>(false);
  const [userGeminiApiKey, setUserGeminiApiKey] = useState<string>('');
  const [showApiKeyInput, setShowApiKeyInput] = useState<boolean>(false);

  const canViewSystemLogs = isSuperAdmin || can('admin.system_logs');

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const storedKey = localStorage.getItem('scouts_gemini_api_key') || '';
        if (storedKey) setUserGeminiApiKey(storedKey);
      }
    } catch {}
  }, []);

  const handleSaveUserApiKey = (val: string) => {
    setUserGeminiApiKey(val);
    try {
      if (typeof window !== 'undefined') {
        if (val.trim()) {
          localStorage.setItem('scouts_gemini_api_key', val.trim());
        } else {
          localStorage.removeItem('scouts_gemini_api_key');
        }
      }
    } catch {}
  };

  const fetchLogs = async () => {
    if (!currentUser?.id || !canViewSystemLogs) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/system-logs?userId=${encodeURIComponent(currentUser.id)}`, {
        headers: { 'x-user-id': currentUser.id },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || 'Forbidden');
      } else {
        setData(json);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load system logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoadingPermissions) {
      fetchLogs();
      if (canViewSystemLogs) {
        fetch('/api/attendance/scan-tamam')
          .then((r) => r.json())
          .then((res) => {
            if (res?.success) setHasServerGeminiKey(Boolean(res.hasServerApiKey));
          })
          .catch(() => {});
      }
    }
  }, [isLoadingPermissions, currentUser?.id, canViewSystemLogs]);

  if (isLoadingPermissions) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600" />
      </div>
    );
  }

  if (!canViewSystemLogs) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 mx-auto flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {language === 'ar' ? 'سجلات النظام التقنية مقصورة على مدير النظام فقط' : 'Restricted: System Administrator Only'}
        </h2>
        <p className="text-xs text-zinc-500">
          {language === 'ar'
            ? 'يتطلب صلاحية admin.system_logs (#27) للوصول إلى تشخيصات الخادم وسجلات الأعطال.'
            : 'Technical system logs require admin.system_logs (#27), reserved exclusively for system_admin.'}
        </p>
        <Link href="/" className="inline-flex px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold">
          {language === 'ar' ? 'العودة للرئيسية' : 'Return to Dashboard'}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="bg-white dark:bg-[#121214] p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-emerald-400 flex items-center justify-center">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-zinc-900 dark:text-zinc-50">
              {language === 'ar' ? 'سجلات النظام التقنية والتشخيص' : 'Technical System Diagnostics & Logs'}
            </h1>
            <p className="text-xs text-zinc-500">
              {language === 'ar'
                ? 'حالة قاعدة البيانات، طابور المعالجة، وسجلات المصادقة التقنية (System Admin فقط).'
                : 'Database latency, worker queue health, runtime diagnostics, and auth logs.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{language === 'ar' ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Health Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-emerald-500" />
                  <span>PostgreSQL Health</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px]">
                  {data.dbHealth?.pingLatencyMs} ms
                </span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1 font-mono">
                <div>Users: {data.dbHealth?.counts?.users_count}</div>
                <div>Members: {data.dbHealth?.counts?.members_count}</div>
                <div>User Scopes: {data.dbHealth?.counts?.user_scopes_count}</div>
                <div>Overrides: {data.dbHealth?.counts?.overrides_count}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-sky-500" />
                  <span>Media Worker Queue</span>
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1 font-mono">
                {Array.isArray(data.workerHealth?.queueBreakdown) && data.workerHealth.queueBreakdown.length > 0 ? (
                  data.workerHealth.queueBreakdown.map((q: any) => (
                    <div key={q.status}>
                      {q.status}: {q.count}
                    </div>
                  ))
                ) : (
                  <div>Queue empty (0 pending jobs)</div>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <Server className="w-4 h-4 text-purple-500" />
                  <span>Runtime Environment</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">{data.runtime?.env}</span>
              </div>
              <div className="text-xs text-zinc-600 dark:text-zinc-400 space-y-1 font-mono">
                <div>Node: {data.runtime?.nodeVersion}</div>
                <div>Memory RSS: {data.runtime?.memoryMb} MB</div>
                <div>Uptime: {data.runtime?.uptimeSeconds}s</div>
              </div>
            </div>
          </div>

          {/* Gemini API Key Status & Config (Admin Only) */}
          <div className="bg-white dark:bg-[#121214] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs">
                <div className="w-8 h-8 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-zinc-900 dark:text-zinc-100">
                    إعدادات مفتاح Gemini API (قراءة كشوف التمام)
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <KeyRound className="w-3.5 h-3.5 text-violet-500" />
                    {hasServerGeminiKey && !userGeminiApiKey ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        مفتاح Gemini شغال على السيرفر
                      </span>
                    ) : userGeminiApiKey.trim() ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        شغال بمفتاح Gemini المحفوظ على هذا الجهاز
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        مطلوب مفتاح Gemini API
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowApiKeyInput((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-xs font-semibold hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors cursor-pointer"
              >
                {showApiKeyInput ? 'إخفاء المفتاح' : 'إضافة / تغيير المفتاح'}
              </button>
            </div>

            {(showApiKeyInput || (!hasServerGeminiKey && !userGeminiApiKey.trim())) && (
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={userGeminiApiKey}
                    onChange={(e) => handleSaveUserApiKey(e.target.value)}
                    placeholder="الصق مفتاح Gemini API هنا (AIza...)"
                    className="flex-1 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-violet-500"
                    dir="ltr"
                  />
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors text-center shrink-0"
                  >
                    الحصول على مفتاح Gemini
                  </a>
                </div>
                <p className="text-[11px] text-zinc-500">
                  المفتاح بيتحفظ محلياً في المتصفح وبيُستخدم لقراءة صور التمام عبر Gemini Vision.
                </p>
              </div>
            )}
          </div>

          {/* Auth & Security Events */}
          <div className="bg-white dark:bg-[#121214] rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>{language === 'ar' ? 'أحداث المصادقة وتغييرات الصلاحيات' : 'Auth & Security Events'}</span>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {(data.authAndSystemEvents || []).map((ev: any) => (
                <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                        {ev.action_type}
                      </span>
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {language === 'ar' ? ev.title_ar : ev.title_en}
                      </span>
                    </div>
                    <div className="text-zinc-500 mt-0.5">
                      {ev.actor_email || ev.actor_name} — {language === 'ar' ? ev.description_ar : ev.description_en}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-400 flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3" />
                    {ev.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
