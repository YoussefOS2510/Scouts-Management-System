'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import {
  Lock,
  ArrowRight,
  AlertCircle,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';

export default function LoginPage() {
  const { login, logout, currentUser, currentRole, currentUnit } = useAuth();
  const { language } = useLanguage();
  const router = useRouter();

  // Leader Form State
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLeaderLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) {
      setError(language === 'ar' ? 'اكتب اسم المستخدم أو الإيميل' : 'Please enter your username or email');
      return;
    }
    if (!password.trim()) {
      setError(language === 'ar' ? 'اكتب كلمة السر' : 'Please enter your password');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    const result = await login(identifier, password);
    setIsSubmitting(false);
    if (result.success) {
      router.push('/');
    } else {
      setError(
        result.error ||
          (language === 'ar'
            ? 'اسم المستخدم أو كلمة السر غلط.'
            : 'Invalid username or password. Please check your credentials.')
      );
    }
  };

  const handleLogoutCurrent = () => {
    logout();
    setIdentifier('');
    setPassword('');
    setError(null);
  };

  return (
    <div className="max-w-md w-full mx-auto py-6 sm:py-8 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="text-center space-y-2.5">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white p-1.5 shadow-sm border border-neutral-200 dark:border-neutral-800 mx-auto">
          <img
            src="/smsr-logo.jpg"
            alt="SMSR Logo"
            className="w-full h-full object-contain rounded-xl"
          />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900 dark:text-neutral-100">
            SMSR
          </h1>
          <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
            {language === 'ar' ? 'كشافة السيدة العذراء بالرحاب' : 'St. Mary Scouts Rehab'}
          </p>
        </div>
      </div>

      {/* If Already Logged In */}
      {currentUser ? (
        <div className="bg-white dark:bg-[#111827] p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800/80 space-y-4 shadow-sm">
          <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E293B] border border-neutral-200/80 dark:border-neutral-700/60">
            <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
              {currentUser.full_name?.slice(0, 2) || 'SC'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-neutral-900 dark:text-neutral-100 text-sm truncate">{currentUser.full_name}</span>
                <span className="px-2 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/60 text-[10px] font-medium font-mono shrink-0">
                  {language === 'ar' ? 'نشط' : 'Signed In'}
                </span>
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5 truncate">{currentUser.email}</div>
              <div className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5 truncate">
                {currentRole?.description ? currentRole.description.split(' - ')[0] : 'Leader'} &bull;{' '}
                {currentUnit ? (language === 'ar' ? currentUnit.name_ar : currentUnit.name_en) : (language === 'ar' ? 'عام' : 'Global')}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => router.push('/')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
            >
              <span>{language === 'ar' ? 'الصفحة الرئيسية' : 'Dashboard'}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={handleLogoutCurrent}
              className="py-2.5 px-4 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'خروج' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800/80 overflow-hidden shadow-sm">
          <div className="p-5 sm:p-6 space-y-4">
            {error && (
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLeaderLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  {language === 'ar' ? 'اسم المستخدم أو الإيميل' : 'Username or Email'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      setError(null);
                    }}
                    placeholder={language === 'ar' ? 'admin' : 'admin'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0B0F17] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                  <User className="w-4 h-4 text-neutral-400 absolute end-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  {language === 'ar' ? 'كلمة السر' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#0B0F17] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  />
                  <Lock className="w-4 h-4 text-neutral-400 absolute end-3 top-3 pointer-events-none" />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{isSubmitting ? (language === 'ar' ? 'جاري الدخول...' : 'Signing in...') : (language === 'ar' ? 'دخول' : 'Sign In')}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
