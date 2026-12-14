'use client';

import React, { useState, useEffect } from 'react';
import { User } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useLanguage } from '../lib/LanguageContext';
import { X, Save, RefreshCw, AlertCircle, UserCheck } from 'lucide-react';

interface EditLeaderProfileModalProps {
  leader: User | null;
  onClose: () => void;
  onSaved?: (updatedName: string) => void;
}

export function EditLeaderProfileModal({ leader, onClose, onSaved }: EditLeaderProfileModalProps) {
  const { updateLeaderProfile } = useAuth();
  const { language } = useLanguage();

  const [fullName, setFullName] = useState('');
  const [fullNameEn, setFullNameEn] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [universityFaculty, setUniversityFaculty] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [fatherOfConfession, setFatherOfConfession] = useState('');
  const [churchServices, setChurchServices] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!leader) return;
    setFullName(leader.full_name || '');
    setFullNameEn(leader.full_name_en || '');
    setEmail(leader.email || '');
    setPhone(leader.phone || '');
    setUniversityFaculty(leader.university_faculty || '');
    setAcademicYear(leader.academic_year || '');
    setDateOfBirth(leader.date_of_birth || '');
    setAddress(leader.address || '');
    setFatherOfConfession(leader.father_of_confession || '');
    setChurchServices(leader.church_services || '');
    setErrorMsg(null);
  }, [leader]);

  useEffect(() => {
    if (!leader) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [leader, onClose]);

  if (!leader) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      setErrorMsg(language === 'ar' ? 'الاسم والإيميل مطلوبين' : 'Name and email are required');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    const result = await updateLeaderProfile(leader.id, {
      full_name: fullName.trim(),
      full_name_en: fullNameEn.trim() || null,
      email: email.trim().toLowerCase(),
      phone: phone.trim() || null,
      university_faculty: universityFaculty.trim() || null,
      academic_year: academicYear.trim() || null,
      date_of_birth: dateOfBirth.trim() || null,
      address: address.trim() || null,
      father_of_confession: fatherOfConfession.trim() || null,
      church_services: churchServices.trim() || null,
    });
    setIsSaving(false);

    if (!result.success) {
      setErrorMsg(result.error || (language === 'ar' ? 'حصلت مشكلة في الحفظ' : 'Failed to save changes'));
      return;
    }

    onSaved?.(fullName.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-xl w-full max-h-[88dvh] sm:max-h-[92dvh] flex flex-col animate-scaleUp pb-modal-safe sm:pb-0">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {language === 'ar' ? 'تعديل بيانات القائد' : 'Edit Leader Profile'}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[240px] sm:max-w-sm">
                {leader.full_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الاسم بالعربي *' : 'Arabic Name *'}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                dir="auto"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الاسم بالإنجليزي (اختياري)' : 'English Name (Optional)'}
              </label>
              <input
                type="text"
                value={fullNameEn}
                onChange={(e) => setFullNameEn(e.target.value)}
                placeholder={language === 'ar' ? 'اكتب الاسم بالإنجليزي...' : 'Enter English name...'}
                dir="ltr"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الإيميل *' : 'Email *'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'رقم الموبايل' : 'Mobile Phone'}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                dir="ltr"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الجامعة / الكلية' : 'University / Faculty'}
              </label>
              <input
                type="text"
                value={universityFaculty}
                onChange={(e) => setUniversityFaculty(e.target.value)}
                dir="auto"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'السنة الدراسية' : 'Academic Year'}
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                dir="auto"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'تاريخ الميلاد' : 'Date of Birth'}
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'أب الاعتراف' : 'Father of Confession'}
              </label>
              <input
                type="text"
                value={fatherOfConfession}
                onChange={(e) => setFatherOfConfession(e.target.value)}
                dir="auto"
                className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'العنوان' : 'Address'}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              dir="auto"
              className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'الخدمات في الكنيسة' : 'Church Services'}
            </label>
            <textarea
              rows={2}
              value={churchServices}
              onChange={(e) => setChurchServices(e.target.value)}
              dir="auto"
              className="w-full text-xs rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{language === 'ar' ? (isSaving ? 'بيتحفظ...' : 'حفظ التعديلات') : (isSaving ? 'Saving...' : 'Save Changes')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
