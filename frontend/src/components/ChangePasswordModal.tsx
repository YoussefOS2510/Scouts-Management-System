'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../lib/AuthContext';
import { useLanguage } from '../lib/LanguageContext';
import { checkPasswordRules } from '../lib/password-rules';
import {
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  LogOut,
  X,
} from 'lucide-react';

interface ChangePasswordModalProps {
  isOpen: boolean;
  isForced?: boolean;
  onClose?: () => void;
  onSaved?: () => void;
}

export function ChangePasswordModal({
  isOpen,
  isForced = false,
  onClose,
  onSaved,
}: ChangePasswordModalProps) {
  const { changePassword, logout, currentUser } = useAuth();
  const { language } = useLanguage();
  const router = useRouter();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const rules = checkPasswordRules(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isForced && !currentPassword) {
      setErrorMsg(language === 'ar' ? 'اكتب كلمة السر الحالية' : 'Please enter your current password');
      return;
    }
    if (!rules.isValid) {
      setErrorMsg(
        language === 'ar'
          ? 'كلمة السر الجديدة لازم تستوفي كل شروط الأمان'
          : 'New password must meet all security requirements'
      );
      return;
    }
    if (!passwordsMatch) {
      setErrorMsg(
        language === 'ar' ? 'كلمتين السر مش متطابقين' : 'Passwords do not match'
      );
      return;
    }

    setIsSaving(true);
    const res = await changePassword(isForced ? undefined : currentPassword, newPassword);
    setIsSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || (language === 'ar' ? 'حصلت مشكلة في تغيير كلمة السر' : 'Failed to update password'));
      return;
    }

    setSuccessMsg(
      language === 'ar' ? 'تم حفظ كلمة السر الجديدة بنجاح!' : 'Your new password has been saved!'
    );
    setTimeout(() => {
      onSaved?.();
      onClose?.();
    }, 600);
  };

  const ruleItems = [
    {
      ok: rules.minLength,
      ar: '8 حروف على الأقل',
      en: 'At least 8 characters',
    },
    {
      ok: rules.hasUpper,
      ar: 'حرف إنجليزي كبير واحد على الأقل (A-Z)',
      en: 'At least 1 uppercase letter (A-Z)',
    },
    {
      ok: rules.hasLower,
      ar: 'حرف إنجليزي صغير واحد على الأقل (a-z)',
      en: 'At least 1 lowercase letter (a-z)',
    },
    {
      ok: rules.hasNumber,
      ar: 'رقم واحد على الأقل (0-9)',
      en: 'At least 1 number (0-9)',
    },
    {
      ok: rules.hasSpecial,
      ar: 'رمز خاص واحد على الأقل (@ # $ ! % ...)',
      en: 'At least 1 special character (@ # $ ! % ...)',
    },
    {
      ok: rules.notDefault,
      ar: 'مختلفة عن كلمة السر الافتراضية',
      en: 'Different from the default password',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-md w-full max-h-[88dvh] sm:max-h-[92dvh] flex flex-col animate-scaleUp pb-modal-safe sm:pb-0">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {isForced
                  ? language === 'ar'
                    ? 'تعيين كلمة سر آمنة لحسابك'
                    : 'Set Your Secure Password'
                  : language === 'ar'
                  ? 'تغيير كلمة السر'
                  : 'Change Password'}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[230px]">
                {currentUser?.full_name || currentUser?.email}
              </p>
            </div>
          </div>

          {!isForced && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {isForced && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs leading-relaxed">
              {language === 'ar'
                ? 'عشان أمان حسابك، لازم تغيّر كلمة السر الافتراضية وتعمل كلمة سر قوية خاصة بيك قبل ما تكمل استخدام النظام.'
                : 'For your account security, please replace the default password with a strong personal password before continuing.'}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {!isForced && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'كلمة السر الحالية *' : 'Current Password *'}
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  required
                  dir="ltr"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 pe-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute end-2.5 top-2.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'كلمة السر الجديدة *' : 'New Password *'}
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 pe-9 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute end-2.5 top-2.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'تأكيد كلمة السر الجديدة *' : 'Confirm New Password *'}
            </label>
            <input
              type={showNew ? 'text' : 'password'}
              required
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            {confirmPassword.length > 0 && !passwordsMatch && (
              <p className="text-[11px] text-rose-500 mt-1">
                {language === 'ar' ? 'كلمتين السر مش متطابقين' : 'Passwords do not match'}
              </p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800 space-y-1.5">
            <div className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400 mb-1">
              {language === 'ar' ? 'شروط كلمة السر الآمنة:' : 'Strong Password Requirements:'}
            </div>
            {ruleItems.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-2 text-[11px] ${
                  item.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 shrink-0 opacity-60" />
                )}
                <span>{language === 'ar' ? item.ar : item.en}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            {isForced ? (
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push('/login');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{language === 'ar' ? 'خروج' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            )}

            <button
              type="submit"
              disabled={isSaving || !rules.isValid || !passwordsMatch}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
              <span>{language === 'ar' ? 'حفظ كلمة السر' : 'Save Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
