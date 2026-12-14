'use client';

import React, { useState, useEffect } from 'react';
import { Member } from '../lib/types';
import { useAuth } from '../lib/AuthContext';
import { useLanguage } from '../lib/LanguageContext';
import { INITIAL_UNITS } from '../lib/data';
import { X, Save, RefreshCw, AlertCircle, UserCheck } from 'lucide-react';

interface EditScoutModalProps {
  member: Member | null;
  onClose: () => void;
  onSaved?: (updatedName: string) => void;
}

export function EditScoutModal({ member, onClose, onSaved }: EditScoutModalProps) {
  const { updateMember, patrols } = useAuth();
  const { language } = useLanguage();

  const [fullNameAr, setFullNameAr] = useState('');
  const [fullNameEn, setFullNameEn] = useState('');
  const [unitId, setUnitId] = useState<number>(1);
  const [patrolId, setPatrolId] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [schoolOrCollege, setSchoolOrCollege] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [fatherPhone, setFatherPhone] = useState('');
  const [motherPhone, setMotherPhone] = useState('');
  const [addressAr, setAddressAr] = useState('');
  const [fatherOfConfession, setFatherOfConfession] = useState('');
  const [sundaySchoolClass, setSundaySchoolClass] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (member) {
      setFullNameAr(member.full_name_ar || '');
      setFullNameEn(member.full_name_en || '');
      setUnitId(member.unit_id || 1);
      setPatrolId(member.patrol_id ? String(member.patrol_id) : '');
      setDateOfBirth(member.date_of_birth ? String(member.date_of_birth).slice(0, 10) : '');
      setAcademicYear(member.academic_year || '');
      setSchoolOrCollege(member.school_or_college || '');
      setMemberPhone(member.member_phone || '');
      setFatherPhone(member.father_phone || '');
      setMotherPhone(member.mother_phone || '');
      setAddressAr(member.address_ar || '');
      setFatherOfConfession(member.father_of_confession || '');
      setSundaySchoolClass(member.sunday_school_class || '');
      setNotes(member.notes || '');
      setErrorMsg(null);
    }
  }, [member]);

  if (!member) return null;

  const unitPatrols = patrols.filter((p) => p.unit_id === unitId);

  const handleUnitChange = (newUnitId: number) => {
    setUnitId(newUnitId);
    setPatrolId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullNameAr.trim()) {
      setErrorMsg(language === 'ar' ? 'الاسم بالعربي مطلوب' : 'Arabic name is required');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    const result = await updateMember(member.id, {
      full_name_ar: fullNameAr.trim(),
      full_name_en: fullNameEn.trim() || undefined,
      unit_id: unitId,
      patrol_id: patrolId ? Number(patrolId) : null,
      date_of_birth: dateOfBirth.trim() || undefined,
      academic_year: academicYear.trim() || undefined,
      school_or_college: schoolOrCollege.trim() || undefined,
      member_phone: memberPhone.trim() || undefined,
      father_phone: fatherPhone.trim() || undefined,
      mother_phone: motherPhone.trim() || undefined,
      address_ar: addressAr.trim() || undefined,
      father_of_confession: fatherOfConfession.trim() || undefined,
      sunday_school_class: sundaySchoolClass.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    setIsSaving(false);

    if (!result.success) {
      setErrorMsg(result.error || (language === 'ar' ? 'حصلت مشكلة في الحفظ' : 'Failed to save changes'));
      return;
    }

    onSaved?.(fullNameAr.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[88dvh] sm:max-h-[92dvh] flex flex-col animate-scaleUp">
        <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {language === 'ar' ? 'تعديل بيانات الكشاف' : 'Edit Scout Details'}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[240px] sm:max-w-sm">
                {member.full_name_ar} • <span className="font-mono">{member.member_code}</span>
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

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 pb-modal-safe sm:pb-5 space-y-3.5 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch] flex-1 min-h-0">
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
                value={fullNameAr}
                onChange={(e) => setFullNameAr(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الاسم بالإنجليزي' : 'English Name'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={fullNameEn}
                onChange={(e) => setFullNameEn(e.target.value)}
                placeholder="English full name"
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الفريق' : 'Unit'}
              </label>
              <select
                value={unitId}
                onChange={(e) => handleUnitChange(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {INITIAL_UNITS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {language === 'ar' ? u.name_ar : u.name_en}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'الطليعة / السداسي' : 'Patrol / Six'}
              </label>
              <select
                value={patrolId}
                onChange={(e) => setPatrolId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">{language === 'ar' ? 'بدون طليعة' : 'Unassigned'}</option>
                {unitPatrols.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {language === 'ar' ? p.name_ar : p.name_en}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'السنة الدراسية' : 'Academic Year'}
              </label>
              <input
                type="text"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'المدرسة / الكلية' : 'School / College'}
              </label>
              <input
                type="text"
                value={schoolOrCollege}
                onChange={(e) => setSchoolOrCollege(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'تاريخ الميلاد' : 'Date of Birth'}
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'تليفون الكشاف' : 'Scout Phone'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'تليفون الأب' : 'Father Phone'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={fatherPhone}
                onChange={(e) => setFatherPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'تليفون الأم' : 'Mother Phone'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={motherPhone}
                onChange={(e) => setMotherPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {language === 'ar' ? 'فصل مدارس الأحد' : 'Sunday School Class'}
              </label>
              <input
                type="text"
                value={sundaySchoolClass}
                onChange={(e) => setSundaySchoolClass(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'العنوان' : 'Address'}
            </label>
            <input
              type="text"
              value={addressAr}
              onChange={(e) => setAddressAr(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              {language === 'ar' ? 'ملاحظات' : 'Notes'}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{language === 'ar' ? 'حفظ التعديلات' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
