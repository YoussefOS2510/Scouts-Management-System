'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import { INITIAL_UNITS } from '@/lib/data';
import {
  Video,
  FileText,
  BookOpen,
  Lock,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Info,
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShieldAlert,
  Clock,
  Link2,
  Image as ImageIcon,
  Layers,
  ListOrdered,
  Wrench,
  RefreshCw,
  Download,
  Upload,
  FileUp,
} from 'lucide-react';
import { downloadScoutipediaTemplate } from '@/lib/scoutipedia-template';

type ContentTab = 'video' | 'pdf' | 'guide';
type DifficultyLevel = 'easy' | 'medium' | 'hard';

interface ScoutipediaCategory {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar?: string | null;
  description_en?: string | null;
  sort_order?: number;
}

interface GuideStepForm {
  id: string;
  step_order: number;
  title: string;
  description: string;
}

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 transition-colors';

const LABEL_CLASS = 'block text-sm font-medium text-neutral-800 dark:text-neutral-200 mb-1.5';

function isValidUrlOrPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return trimmed.length > 1;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidDurationFormat(value: string): boolean {
  return /^\d{1,3}:[0-5]\d$/.test(value.trim());
}

function createEmptyStep(order: number): GuideStepForm {
  return {
    id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    step_order: order,
    title: '',
    description: '',
  };
}

export default function ScoutipediaUploadPage() {
  const { language } = useLanguage();
  const { currentUser, isSuperAdmin, isScout, can, isAuthReady, isLoadingPermissions, accessibleUnits, currentRole, userRoles } = useAuth();
  const isAr = language === 'ar';

  const isUnitLeader =
    !isScout &&
    Boolean(currentUser) &&
    (isSuperAdmin ||
      can('scoutipedia.upload') ||
      can('media.upload') ||
      currentRole?.name === 'section_leader' ||
      currentRole?.name === 'assistant_leader' ||
      currentRole?.name === 'group_leader' ||
      (userRoles && userRoles.some((ur) => ur.unit_id !== null)));

  const canUpload = isUnitLeader;

  // Content Audience State — supports multiple unit selections
  const [targetAudience, setTargetAudience] = useState<'all' | 'specific'>('all');
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([accessibleUnits[0]?.id || 5]);

  // Tabs
  const [activeTab, setActiveTab] = useState<ContentTab>('video');

  // Categories fetched from /api/scoutipedia
  const [categories, setCategories] = useState<ScoutipediaCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  // Global submission state & double-submit guard
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitLockRef = useRef<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Video form state
  const [videoTitle, setVideoTitle] = useState('');
  const [videoDescription, setVideoDescription] = useState('');
  const [videoCategoryId, setVideoCategoryId] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState('');
  const [videoThumbnailUrl, setVideoThumbnailUrl] = useState('');
  const [isUploadingVideoFile, setIsUploadingVideoFile] = useState<boolean>(false);
  const [uploadedVideoFileName, setUploadedVideoFileName] = useState<string | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // PDF form state
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfDescription, setPdfDescription] = useState('');
  const [pdfCategoryId, setPdfCategoryId] = useState('');
  const [pdfFileUrl, setPdfFileUrl] = useState('');
  const [pdfFileSizeBytes, setPdfFileSizeBytes] = useState('');
  const [pdfPageCount, setPdfPageCount] = useState('');
  const [isUploadingFile, setIsUploadingFile] = useState<boolean>(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);

  // Guide form state
  const [guideTitle, setGuideTitle] = useState('');
  const [guideDescription, setGuideDescription] = useState('');
  const [guideCategoryId, setGuideCategoryId] = useState('');
  const [guideDifficulty, setGuideDifficulty] = useState<DifficultyLevel>('easy');
  const [materialInput, setMaterialInput] = useState('');
  const [materials, setMaterials] = useState<string[]>([]);
  const [guideSafetyNote, setGuideSafetyNote] = useState('');
  const [steps, setSteps] = useState<GuideStepForm[]>([createEmptyStep(1)]);

  // Uploader notifications state
  const [uploaderNotifications, setUploaderNotifications] = useState<any[]>([]);

  const fetchCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    setCategoriesError(null);
    try {
      const res = await fetch('/api/scoutipedia', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || (isAr ? 'تعذر تحميل التصنيفات' : 'Failed to load categories'));
      }
      const list: ScoutipediaCategory[] = Array.isArray(data?.categories)
        ? data.categories
        : Array.isArray(data?.data?.categories)
        ? data.data.categories
        : Array.isArray(data)
        ? data
        : [];
      setCategories(list);
    } catch (err: any) {
      setCategoriesError(
        err?.message || (isAr ? 'حدث خطأ أثناء تحميل التصنيفات.' : 'An error occurred while loading categories.')
      );
    } finally {
      setIsLoadingCategories(false);
    }
  }, [isAr]);

  const fetchNotifications = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const res = await fetch(`/api/notifications?user_id=${encodeURIComponent(currentUser.id)}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.notifications)) {
          setUploaderNotifications(data.notifications);
        }
      }
    } catch {
      // non-critical
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (isAuthReady && canUpload) {
      fetchCategories();
      fetchNotifications();
    }
  }, [isAuthReady, canUpload, fetchCategories, fetchNotifications]);

  const handleDismissNotification = async (notifId: string) => {
    setUploaderNotifications((prev) => prev.filter((n) => n.id !== notifId));
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_read', id: notifId }),
      });
    } catch {
      // non-critical
    }
  };

  const clearFeedback = () => {
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  const handleTabChange = (tab: ContentTab) => {
    if (isSubmitting) return;
    setActiveTab(tab);
    clearFeedback();
  };

  const handlePdfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingFile(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/scoutipedia/upload-file', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || (isAr ? 'فشل رفع الملف' : 'File upload failed'));
      }
      setPdfFileUrl(data.file_url);
      setUploadedFileName(data.file_name);
      setPdfFileSizeBytes(String(data.file_size_bytes || ''));
      if (!pdfTitle.trim()) {
        const cleanName = (data.file_name || '')
          .replace(/\.[^/.]+$/, '')
          .replace(/[_\-]+/g, ' ');
        setPdfTitle(cleanName);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || (isAr ? 'تعذر رفع الملف' : 'Could not upload file'));
    } finally {
      setIsUploadingFile(false);
      if (pdfFileInputRef.current) pdfFileInputRef.current.value = '';
    }
  };

  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingVideoFile(true);
    setErrorMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/scoutipedia/upload-file', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || (isAr ? 'فشل رفع الفيديو' : 'Video upload failed'));
      }
      setVideoUrl(data.file_url);
      setUploadedVideoFileName(data.file_name);
      if (!videoTitle.trim()) {
        const cleanName = (data.file_name || '')
          .replace(/\.[^/.]+$/, '')
          .replace(/[_\-]+/g, ' ');
        setVideoTitle(cleanName);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || (isAr ? 'تعذر رفع الفيديو' : 'Could not upload video'));
    } finally {
      setIsUploadingVideoFile(false);
      if (videoFileInputRef.current) videoFileInputRef.current.value = '';
    }
  };

  // Materials handlers
  const handleAddMaterial = () => {
    const trimmed = materialInput.trim();
    if (!trimmed) return;
    setMaterials((prev) => [...prev, trimmed]);
    setMaterialInput('');
  };

  const handleRemoveMaterial = (index: number) => {
    setMaterials((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Steps handlers
  const handleAddStep = () => {
    setSteps((prev) => {
      const maxOrder = prev.reduce((max, s) => Math.max(max, Number(s.step_order) || 0), 0);
      return [...prev, createEmptyStep(Math.max(maxOrder + 1, prev.length + 1))];
    });
  };

  const handleRemoveStep = (id: string) => {
    setSteps((prev) => {
      if (prev.length <= 1) return prev;
      return prev
        .filter((step) => step.id !== id)
        .map((step, index) => ({ ...step, step_order: index + 1 }));
    });
  };

  const handleStepChange = (id: string, field: 'step_order' | 'title' | 'description', value: string) => {
    setSteps((prev) =>
      prev.map((step) => {
        if (step.id !== id) return step;
        if (field === 'step_order') {
          const parsed = parseInt(value, 10);
          return { ...step, step_order: Number.isNaN(parsed) || parsed < 1 ? 1 : parsed };
        }
        return { ...step, [field]: value };
      })
    );
  };

  // Submit Video
  const handleVideoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    clearFeedback();

    const title = videoTitle.trim();
    const url = videoUrl.trim();
    const duration = videoDuration.trim();
    const thumbnail = videoThumbnailUrl.trim();

    if (!title) {
      setErrorMessage(isAr ? 'يرجى إدخال عنوان الفيديو.' : 'Please enter the video title.');
      return;
    }
    if (!url || !isValidUrlOrPath(url)) {
      setErrorMessage(
        isAr
          ? 'يرجى إدخال رابط فيديو صحيح (مثل رابط يوتيوب أو رابط خارجي يبدأ بـ https://).'
          : 'Please enter a valid video URL (e.g., YouTube or external link starting with https://).'
      );
      return;
    }
    if (duration && !isValidDurationFormat(duration)) {
      setErrorMessage(
        isAr
          ? 'صيغة المدة غير صحيحة. يرجى استخدام الصيغة MM:SS مثل 05:30.'
          : 'Invalid duration format. Please use MM:SS format (e.g., 05:30).'
      );
      return;
    }
    if (thumbnail && !isValidUrlOrPath(thumbnail)) {
      setErrorMessage(
        isAr
          ? 'يرجى إدخال رابط صورة مصغرة صحيح أو تركه فارغاً.'
          : 'Please enter a valid thumbnail URL or leave it empty.'
      );
      return;
    }

    if (targetAudience === 'specific' && selectedUnitIds.length === 0) {
      setErrorMessage(isAr ? 'يرجى تحديد وحدة كشفية واحدة على الأقل.' : 'Please select at least one scout unit.');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/scoutipedia/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: 'video',
          title,
          description: videoDescription.trim() || null,
          category_id: videoCategoryId || null,
          target_audience: targetAudience,
          unit_id: targetAudience === 'specific' ? selectedUnitIds[0] : null,
          unit_ids: targetAudience === 'specific' ? selectedUnitIds : [],
          video_url: url,
          duration: duration || null,
          thumbnail_url: thumbnail || null,
          created_by: currentUser?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || (isAr ? 'فشل رفع الفيديو.' : 'Failed to submit video.'));
      }

      setSuccessMessage(
        isAr
          ? 'تم رفع المحتوى بنجاح! سيتم مراجعته قبل النشر.'
          : 'Content uploaded successfully! It will be reviewed before publishing.'
      );
      setVideoTitle('');
      setVideoDescription('');
      setVideoCategoryId('');
      setVideoUrl('');
      setVideoDuration('');
      setVideoThumbnailUrl('');
    } catch (err: any) {
      setErrorMessage(
        err?.message || (isAr ? 'حدث خطأ أثناء رفع المحتوى. حاول مرة أخرى.' : 'An error occurred while uploading.')
      );
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  // Submit PDF
  const handlePdfSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    clearFeedback();

    const title = pdfTitle.trim();
    const fileUrl = pdfFileUrl.trim();
    const sizeStr = pdfFileSizeBytes.trim();
    const pagesStr = pdfPageCount.trim();

    if (!title) {
      setErrorMessage(isAr ? 'يرجى إدخال عنوان ملف الـ PDF.' : 'Please enter the PDF title.');
      return;
    }
    if (!fileUrl || !isValidUrlOrPath(fileUrl)) {
      setErrorMessage(
        isAr
          ? 'يرجى إدخال رابط صحيح لملف PDF المستضاف.'
          : 'Please enter a valid URL for the hosted PDF file.'
      );
      return;
    }

    let parsedSize: number | null = null;
    if (sizeStr !== '') {
      const n = Number(sizeStr);
      if (!Number.isInteger(n) || n < 0) {
        setErrorMessage(
          isAr ? 'حجم الملف بالبايت يجب أن يكون رقماً صحيحاً موجباً.' : 'File size in bytes must be a non-negative integer.'
        );
        return;
      }
      parsedSize = n;
    }

    let parsedPages: number | null = null;
    if (pagesStr !== '') {
      const n = Number(pagesStr);
      if (!Number.isInteger(n) || n < 1) {
        setErrorMessage(
          isAr ? 'عدد الصفحات يجب أن يكون رقماً صحيحاً أكبر من صفر.' : 'Page count must be a positive integer.'
        );
        return;
      }
      parsedPages = n;
    }

    if (targetAudience === 'specific' && selectedUnitIds.length === 0) {
      setErrorMessage(isAr ? 'يرجى تحديد وحدة كشفية واحدة على الأقل.' : 'Please select at least one scout unit.');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/scoutipedia/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content_type: 'pdf',
          title,
          description: pdfDescription.trim() || null,
          category_id: pdfCategoryId || null,
          target_audience: targetAudience,
          unit_id: targetAudience === 'specific' ? selectedUnitIds[0] : null,
          unit_ids: targetAudience === 'specific' ? selectedUnitIds : [],
          file_url: fileUrl,
          file_size_bytes: parsedSize,
          page_count: parsedPages,
          created_by: currentUser?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || (isAr ? 'فشل رفع ملف PDF.' : 'Failed to submit PDF.'));
      }

      setSuccessMessage(
        isAr
          ? 'تم رفع المحتوى بنجاح! سيتم مراجعته قبل النشر.'
          : 'Content uploaded successfully! It will be reviewed before publishing.'
      );
      setPdfTitle('');
      setPdfDescription('');
      setPdfCategoryId('');
      setPdfFileUrl('');
      setPdfFileSizeBytes('');
      setPdfPageCount('');
    } catch (err: any) {
      setErrorMessage(
        err?.message || (isAr ? 'حدث خطأ أثناء رفع المحتوى. حاول مرة أخرى.' : 'An error occurred while uploading.')
      );
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  // Submit Guide
  const handleGuideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    clearFeedback();

    const title = guideTitle.trim();
    if (!title) {
      setErrorMessage(isAr ? 'يرجى إدخال عنوان الدليل التعليمي.' : 'Please enter the guide title.');
      return;
    }

    if (steps.length === 0) {
      setErrorMessage(isAr ? 'يرجى إضافة خطوة واحدة على الأقل.' : 'Please add at least one step.');
      return;
    }

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      if (!step.title.trim() || !step.description.trim()) {
        setErrorMessage(
          isAr
            ? `يرجى استكمال عنوان ووصف الخطوة رقم ${i + 1}.`
            : `Please fill in both title and description for Step ${i + 1}.`
        );
        return;
      }
    }

    const pendingMaterial = materialInput.trim();
    const finalMaterials = pendingMaterial ? [...materials, pendingMaterial] : materials;

    const normalizedSteps = [...steps]
      .sort((a, b) => a.step_order - b.step_order)
      .map((step, idx) => ({
        step_order: Number(step.step_order) > 0 ? Number(step.step_order) : idx + 1,
        title: step.title.trim(),
        description: step.description.trim(),
      }));

    if (targetAudience === 'specific' && selectedUnitIds.length === 0) {
      setErrorMessage(isAr ? 'يرجى تحديد وحدة كشفية واحدة على الأقل.' : 'Please select at least one scout unit.');
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/scoutipedia/guides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: guideDescription.trim() || null,
          category_id: guideCategoryId || null,
          target_audience: targetAudience,
          unit_id: targetAudience === 'specific' ? selectedUnitIds[0] : null,
          unit_ids: targetAudience === 'specific' ? selectedUnitIds : [],
          difficulty: guideDifficulty,
          materials: finalMaterials,
          safety_note: guideSafetyNote.trim() || null,
          steps: normalizedSteps,
          created_by: currentUser?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.success === false) {
        throw new Error(data?.error || (isAr ? 'فشل رفع الدليل التعليمي.' : 'Failed to submit guide.'));
      }

      setSuccessMessage(
        isAr
          ? 'تم رفع المحتوى بنجاح! سيتم مراجعته قبل النشر.'
          : 'Content uploaded successfully! It will be reviewed before publishing.'
      );
      setGuideTitle('');
      setGuideDescription('');
      setGuideCategoryId('');
      setGuideDifficulty('easy');
      setMaterialInput('');
      setMaterials([]);
      setGuideSafetyNote('');
      setSteps([createEmptyStep(1)]);
    } catch (err: any) {
      setErrorMessage(
        err?.message || (isAr ? 'حدث خطأ أثناء رفع المحتوى. حاول مرة أخرى.' : 'An error occurred while uploading.')
      );
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  // Loading state while auth & permissions resolve
  if (!isAuthReady || isLoadingPermissions) {
    return (
      <div className="max-w-3xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-neutral-500 dark:text-neutral-400">
        <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
        <p className="text-sm">
          {isAr ? 'جارٍ التحقق من الصلاحيات...' : 'Checking permissions...'}
        </p>
      </div>
    );
  }

  // Access denied gate
  if (!canUpload) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <Lock className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'غير مصرح لك بالوصول' : 'Access Denied'}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {isAr
                ? 'رفع وإضافة محتوى تعليمي إلى الكشافوبيديا متاح فقط للقادة ومسؤولي الإعلام المصرح لهم بصلاحية رفع الوسائط.'
                : 'Uploading educational content to Scoutipedia is restricted to leaders and media officers with media upload permissions.'}
            </p>
          </div>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              href="/scoutipedia"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium transition-colors"
            >
              {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span>{isAr ? 'العودة إلى الكشافوبيديا' : 'Back to Scoutipedia'}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: ContentTab; labelAr: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'video', labelAr: 'فيديو تعليمي', labelEn: 'Educational Video', icon: Video },
    { id: 'pdf', labelAr: 'ملف PDF / عروض تقديمية (PPT)', labelEn: 'PDF / Presentations (PPT)', icon: FileText },
    { id: 'guide', labelAr: 'دليل إرشادي', labelEn: 'Educational Guide', icon: BookOpen },
  ];

  const renderAudienceSelector = () => {
    const availableUnits = INITIAL_UNITS.filter((u) => !u.is_leadership);

    const toggleUnit = (uId: number) => {
      setSelectedUnitIds((prev) =>
        prev.includes(uId) ? prev.filter((id) => id !== uId) : [...prev, uId]
      );
    };

    const selectAllUnits = () => {
      setSelectedUnitIds(availableUnits.map((u) => u.id));
    };

    const clearUnits = () => {
      setSelectedUnitIds([]);
    };

    return (
      <div className="md:col-span-2 space-y-3 pt-3 pb-2 border-t border-neutral-200/80 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <label className={LABEL_CLASS}>
            {isAr ? 'نطاق إتاحة المحتوى (الجمهور المستهدف)' : 'Content Audience'}{' '}
            <span className="text-rose-500">*</span>
          </label>
          {targetAudience === 'specific' && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={selectAllUnits}
                disabled={isSubmitting}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
              >
                {isAr ? 'تحديد كل الوحدات' : 'Select All'}
              </button>
              <span className="text-neutral-300 dark:text-neutral-700">|</span>
              <button
                type="button"
                onClick={clearUnits}
                disabled={isSubmitting}
                className="text-neutral-500 hover:underline font-medium cursor-pointer"
              >
                {isAr ? 'إلغاء التحديد' : 'Clear'}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="radio"
              name={`audience_choice_${activeTab}`}
              value="all"
              checked={targetAudience === 'all'}
              onChange={() => setTargetAudience('all')}
              disabled={isSubmitting}
              className="w-4 h-4 text-blue-600 accent-blue-600 cursor-pointer"
            />
            <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
              {isAr ? 'جميع الوحدات الكشفية (عام للفوج)' : 'All Scout Units (Group-wide)'}
            </span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="radio"
              name={`audience_choice_${activeTab}`}
              value="specific"
              checked={targetAudience === 'specific'}
              onChange={() => {
                setTargetAudience('specific');
                if (selectedUnitIds.length === 0 && availableUnits.length > 0) {
                  setSelectedUnitIds([availableUnits[0].id]);
                }
              }}
              disabled={isSubmitting}
              className="w-4 h-4 text-blue-600 accent-blue-600 cursor-pointer"
            />
            <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
              {isAr ? 'وحدات كشفية محددة (اختيار وحدة أو أكثر)' : 'Specific Scout Units (Select one or multiple)'}
            </span>
          </label>
        </div>

        {targetAudience === 'specific' && (
          <div className="mt-3 p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 space-y-2.5">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isAr
                ? 'اختر الوحدات المصرح لها باستعراض وتحميل هذا المحتوى (يمكن تحديد أكثر من وحدة):'
                : 'Select the units authorized to view and download this content (multiple units supported):'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {availableUnits.map((u) => {
                const isChecked = selectedUnitIds.includes(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleUnit(u.id)}
                    disabled={isSubmitting}
                    className={`flex items-center gap-2 p-2 rounded-lg border text-xs font-medium text-start transition-all cursor-pointer ${
                      isChecked
                        ? 'border-blue-500 bg-blue-50/80 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-600 shadow-xs'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      readOnly
                      className="w-3.5 h-3.5 rounded text-blue-600 accent-blue-600 pointer-events-none"
                    />
                    <span className="truncate">{isAr ? u.name_ar : u.name_en}</span>
                  </button>
                );
              })}
            </div>
            {selectedUnitIds.length === 0 && (
              <p className="text-xs text-rose-500 font-medium pt-1">
                {isAr ? '⚠️ يرجى تحديد وحدة واحدة على الأقل.' : '⚠️ Please select at least one unit.'}
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCategorySelect = (
    value: string,
    onChange: (val: string) => void,
    id: string
  ) => (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {isAr ? 'التصنيف' : 'Category'}
      </label>
      <div className="flex items-center gap-2">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={isLoadingCategories || isSubmitting}
          className={INPUT_CLASS}
        >
          <option value="">
            {isLoadingCategories
              ? isAr
                ? 'جارٍ تحميل التصنيفات...'
                : 'Loading categories...'
              : categories.length === 0
              ? isAr
                ? 'لا توجد تصنيفات متاحة'
                : 'No categories available'
              : isAr
              ? '-- اختر التصنيف --'
              : '-- Select Category --'}
          </option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.icon ? `${cat.icon} ` : ''}
              {isAr ? cat.name_ar : cat.name_en}
            </option>
          ))}
        </select>
        {categoriesError && (
          <button
            type="button"
            onClick={fetchCategories}
            title={isAr ? 'إعادة تحميل التصنيفات' : 'Retry loading categories'}
            className="shrink-0 p-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>
      {categoriesError && (
        <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{categoriesError}</p>
      )}
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      {/* Page Header */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center text-blue-700 dark:text-blue-400">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'إضافة محتوى إلى الكشافوبيديا' : 'Submit Scoutipedia Content'}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                {isAr
                  ? 'شارك فيديوهات تعليمية، ملفات PDF، أو أدلة عملية خطوة بخطوة مع أفراد المجموعة.'
                  : 'Share educational videos, PDF manuals, or step-by-step scouting guides.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <button
            type="button"
            onClick={() => downloadScoutipediaTemplate(isAr)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs cursor-pointer"
            title={isAr ? 'تحميل قالب المنهج الكشفي المعتمد للكشافوبيديا' : 'Download official Scoutipedia educational template'}
          >
            <Download className="w-4 h-4" />
            <span>{isAr ? 'تحميل قالب الكشافوبيديا' : 'Download Template'}</span>
          </button>

          <Link
            href="/scoutipedia"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-200 transition-colors"
          >
            {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            <span>{isAr ? 'العودة إلى المكتبة' : 'Back to Library'}</span>
          </Link>
        </div>
      </div>

      {/* Uploader Submission Notifications & Review Notes */}
      {uploaderNotifications.length > 0 && (
        <div className="space-y-3">
          {uploaderNotifications.map((notif) => {
            const isApproved = notif.type === 'approved';
            const isRejected = notif.type === 'rejected';
            return (
              <div
                key={notif.id}
                className={`p-4 rounded-2xl border-2 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isApproved
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : isRejected
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                    : 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                      isApproved
                        ? 'bg-emerald-600 text-white'
                        : isRejected
                        ? 'bg-rose-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {isApproved ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isRejected ? (
                      <AlertCircle className="w-4 h-4" />
                    ) : (
                      <Info className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isApproved
                            ? 'bg-emerald-600 text-white'
                            : isRejected
                            ? 'bg-rose-600 text-white'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {isApproved
                          ? isAr
                            ? 'معتمد ومنشور ✅'
                            : 'Approved ✅'
                          : isRejected
                          ? isAr
                            ? 'مرفوض مع ملاحظات ❌'
                            : 'Rejected with Notes ❌'
                          : isAr
                          ? 'إشعار'
                          : 'Notice'}
                      </span>
                      <h4
                        className={`text-xs sm:text-sm font-bold ${
                          isApproved
                            ? 'text-emerald-950 dark:text-emerald-200'
                            : isRejected
                            ? 'text-rose-950 dark:text-rose-200'
                            : 'text-blue-950 dark:text-blue-200'
                        }`}
                      >
                        {isAr ? notif.title_ar : notif.title_en}
                      </h4>
                    </div>
                    <p
                      className={`text-xs ${
                        isApproved
                          ? 'text-emerald-900/90 dark:text-emerald-300/90'
                          : isRejected
                          ? 'text-rose-900/90 dark:text-rose-300/90'
                          : 'text-blue-900/90 dark:text-blue-300/90'
                      }`}
                    >
                      {isAr ? notif.message_ar : notif.message_en}
                    </p>
                    {notif.rejection_notes && (
                      <div className="mt-1.5 p-2.5 rounded-xl bg-white/80 dark:bg-black/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-900 dark:text-rose-200">
                        <span className="font-bold block mb-0.5">
                          {isAr ? '📝 أسباب الرفض وملاحظات التعديل:' : '📝 Rejection Notes & Requested Edits:'}
                        </span>
                        <p className="whitespace-pre-wrap">{notif.rejection_notes}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleDismissNotification(notif.id)}
                    className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    {isAr ? 'تأكيد القراءة وإخفاء' : 'Dismiss'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Approval Notice */}
      <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
          {isAr
            ? 'المحتوى المرفوع يحتاج موافقة الإدارة قبل النشر'
            : 'Uploaded content requires admin approval before publishing'}
        </p>
      </div>

      {/* Success / Error Alerts */}
      {successMessage && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
            {successMessage}
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 p-4 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="text-sm font-medium text-rose-900 dark:text-rose-200">
            {errorMessage}
          </div>
        </div>
      )}

      {/* Pill-Style Content Type Tabs */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-2 inline-flex flex-wrap gap-1.5 w-full sm:w-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              disabled={isSubmitting}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{isAr ? tab.labelAr : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* VIDEO FORM */}
      {activeTab === 'video' && (
        <form onSubmit={handleVideoSubmit} noValidate className="space-y-6">
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <Video className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'بيانات الفيديو التعليمي' : 'Educational Video Details'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label htmlFor="video-title" className={LABEL_CLASS}>
                  {isAr ? 'عنوان الفيديو' : 'Video Title'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  id="video-title"
                  type="text"
                  required
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'مثال: شرح عقدة الوتد وتطبيقاتها' : 'e.g. Clove Hitch Knot Tutorial'}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="video-description" className={LABEL_CLASS}>
                  {isAr ? 'الوصف' : 'Description'}
                </label>
                <textarea
                  id="video-description"
                  rows={3}
                  value={videoDescription}
                  onChange={(e) => setVideoDescription(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'نبذة مختصرة عن محتوى الفيديو...' : 'Brief summary of the video content...'}
                  className={INPUT_CLASS}
                />
              </div>

              <div>{renderCategorySelect(videoCategoryId, setVideoCategoryId, 'video-category')}</div>

              <div>
                <label htmlFor="video-duration" className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{isAr ? 'المدة (اختياري - MM:SS)' : 'Duration (optional - MM:SS)'}</span>
                  </span>
                </label>
                <input
                  id="video-duration"
                  type="text"
                  dir="ltr"
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="05:30"
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <label className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-neutral-400" />
                    <span>
                      {isAr ? 'مصدر الفيديو التعليمي' : 'Educational Video Source'}{' '}
                      <span className="text-rose-500">*</span>
                    </span>
                  </span>
                </label>

                {/* Direct Video File Upload Button */}
                <div className="p-3.5 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      {isAr ? 'رفع ملف فيديو من جهازك مباشرة' : 'Upload video file directly from device'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {isAr ? 'صيغ مدعومة: MP4, WebM, MOV حتى 100 ميجابايت' : 'Supported: MP4, WebM, MOV up to 100MB'}
                    </p>
                  </div>

                  <input
                    ref={videoFileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={handleVideoFileUpload}
                    className="hidden"
                    disabled={isUploadingVideoFile || isSubmitting}
                  />

                  <button
                    type="button"
                    onClick={() => videoFileInputRef.current?.click()}
                    disabled={isUploadingVideoFile || isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    {isUploadingVideoFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{isAr ? 'جارٍ رفع الفيديو...' : 'Uploading...'}</span>
                      </>
                    ) : (
                      <>
                        <FileUp className="w-3.5 h-3.5" />
                        <span>{isAr ? 'اختيار ملف فيديو' : 'Choose Video File'}</span>
                      </>
                    )}
                  </button>
                </div>

                {uploadedVideoFileName && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-2 truncate">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold truncate">{uploadedVideoFileName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedVideoFileName(null);
                        setVideoUrl('');
                      }}
                      className="text-neutral-400 hover:text-rose-500 font-bold px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}

                <div className="pt-1">
                  <label htmlFor="video-url" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'أو أدخل رابط يوتيوب / رابط خارجي:' : 'Or enter YouTube / external link:'}
                  </label>
                  <input
                    id="video-url"
                    type="url"
                    dir="ltr"
                    required
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    disabled={isSubmitting}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="video-thumbnail" className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{isAr ? 'رابط الصورة المصغرة (اختياري)' : 'Thumbnail URL (optional)'}</span>
                  </span>
                </label>
                <input
                  id="video-thumbnail"
                  type="url"
                  dir="ltr"
                  value={videoThumbnailUrl}
                  onChange={(e) => setVideoThumbnailUrl(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Content Audience — Video */}
            {renderAudienceSelector()}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isAr ? 'جارٍ الرفع...' : 'Submitting...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>{isAr ? 'إرسال الفيديو للمراجعة' : 'Submit Video'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* PDF FORM */}
      {activeTab === 'pdf' && (
        <form onSubmit={handlePdfSubmit} noValidate className="space-y-6">
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'بيانات ملف الـ PDF' : 'PDF Document Details'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label htmlFor="pdf-title" className={LABEL_CLASS}>
                  {isAr ? 'عنوان الملف' : 'PDF Title'} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="pdf-title"
                  type="text"
                  required
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'مثال: كتيب الإسعافات الأولية الكشفي' : 'e.g. Scout First Aid Handbook'}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="pdf-description" className={LABEL_CLASS}>
                  {isAr ? 'الوصف' : 'Description'}
                </label>
                <textarea
                  id="pdf-description"
                  rows={3}
                  value={pdfDescription}
                  onChange={(e) => setPdfDescription(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'ملخص لمحتوى الملف والمستوى المناسب له...' : 'Summary of the PDF contents...'}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                {renderCategorySelect(pdfCategoryId, setPdfCategoryId, 'pdf-category')}
              </div>

              <div className="md:col-span-2 space-y-2">
                <label className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-neutral-400" />
                    <span>
                      {isAr ? 'ملف المحتوى (PDF / عروض PPT / مستندات Word)' : 'Content Document (PDF / PPT / Word)'}{' '}
                      <span className="text-rose-500">*</span>
                    </span>
                  </span>
                </label>

                {/* Direct File Upload Button */}
                <div className="p-3.5 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      {isAr ? 'رفع ملف مباشرة من جهازك (بدون الحاجة لروابط خارجية)' : 'Upload document directly from device (no link needed)'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {isAr ? 'صيغ مدعومة: PDF, PPT, PPTX, DOC, DOCX حتى 100 ميجابايت' : 'Supported: PDF, PPT, PPTX, DOC, DOCX up to 100MB'}
                    </p>
                  </div>

                  <input
                    ref={pdfFileInputRef}
                    type="file"
                    accept=".pdf,.ppt,.pptx,.doc,.docx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handlePdfFileUpload}
                    className="hidden"
                    disabled={isUploadingFile || isSubmitting}
                  />

                  <button
                    type="button"
                    onClick={() => pdfFileInputRef.current?.click()}
                    disabled={isUploadingFile || isSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    {isUploadingFile ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{isAr ? 'جارٍ رفع الملف...' : 'Uploading...'}</span>
                      </>
                    ) : (
                      <>
                        <FileUp className="w-3.5 h-3.5" />
                        <span>{isAr ? 'رفع ملف من جهازك' : 'Upload From Device'}</span>
                      </>
                    )}
                  </button>
                </div>

                {uploadedFileName && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
                    <div className="flex items-center gap-2 truncate">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold truncate">{uploadedFileName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadedFileName(null);
                        setPdfFileUrl('');
                        setPdfFileSizeBytes('');
                      }}
                      className="text-neutral-400 hover:text-rose-500 font-bold px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}

                <div className="pt-1">
                  <label htmlFor="pdf-url" className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'أو أدخل رابط الملف المستضاف مباشرة:' : 'Or enter hosted file URL directly:'}
                  </label>
                  <input
                    id="pdf-url"
                    type="url"
                    dir="ltr"
                    required
                    value={pdfFileUrl}
                    onChange={(e) => setPdfFileUrl(e.target.value)}
                    disabled={isSubmitting}
                    placeholder="https://.../manual.pdf"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="pdf-pages" className={LABEL_CLASS}>
                  {isAr ? 'عدد الصفحات (اختياري)' : 'Page Count (optional)'}
                </label>
                <input
                  id="pdf-pages"
                  type="number"
                  min={1}
                  step={1}
                  dir="ltr"
                  value={pdfPageCount}
                  onChange={(e) => setPdfPageCount(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="24"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Content Audience — PDF & Presentations */}
            {renderAudienceSelector()}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isAr ? 'جارٍ الرفع...' : 'Submitting...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>{isAr ? 'إرسال الملف للمراجعة' : 'Submit PDF'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* GUIDE FORM */}
      {activeTab === 'guide' && (
        <form onSubmit={handleGuideSubmit} noValidate className="space-y-6">
          {/* Basic Guide Info Card */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'المعلومات الأساسية للدليل التعليمي' : 'Guide Overview'}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label htmlFor="guide-title" className={LABEL_CLASS}>
                  {isAr ? 'عنوان الدليل' : 'Guide Title'} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="guide-title"
                  type="text"
                  required
                  value={guideTitle}
                  onChange={(e) => setGuideTitle(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'مثال: إشعال النار بطريقة الهرم' : 'e.g. Building a Teepee Campfire'}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="guide-description" className={LABEL_CLASS}>
                  {isAr ? 'المقدمة / الوصف' : 'Description / Introduction'}
                </label>
                <textarea
                  id="guide-description"
                  rows={3}
                  value={guideDescription}
                  onChange={(e) => setGuideDescription(e.target.value)}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'مقدمة عن الهدف من الدليل ومتى يُستخدم...' : 'Introduction to the skill and when to use it...'}
                  className={INPUT_CLASS}
                />
              </div>

              <div>{renderCategorySelect(guideCategoryId, setGuideCategoryId, 'guide-category')}</div>

              <div>
                <label htmlFor="guide-difficulty" className={LABEL_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-neutral-400" />
                    <span>{isAr ? 'مستوى الصعوبة' : 'Difficulty'}</span>
                  </span>
                </label>
                <select
                  id="guide-difficulty"
                  value={guideDifficulty}
                  onChange={(e) => setGuideDifficulty(e.target.value as DifficultyLevel)}
                  disabled={isSubmitting}
                  className={INPUT_CLASS}
                >
                  <option value="easy">{isAr ? 'سهل (Easy)' : 'Easy'}</option>
                  <option value="medium">{isAr ? 'متوسط (Medium)' : 'Medium'}</option>
                  <option value="hard">{isAr ? 'متقدم / صعب (Hard)' : 'Hard'}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Materials & Safety Note Card */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <Wrench className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'الأدوات المطلوبة وملاحظات السلامة' : 'Materials & Safety'}
              </h2>
            </div>

            {/* Materials Dynamic List */}
            <div className="space-y-3">
              <label htmlFor="material-input" className={LABEL_CLASS}>
                {isAr ? 'الأدوات والمواد المطلوبة' : 'Required Materials'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="material-input"
                  type="text"
                  value={materialInput}
                  onChange={(e) => setMaterialInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMaterial();
                    }
                  }}
                  disabled={isSubmitting}
                  placeholder={isAr ? 'أضف أداة أو مادة (مثال: حبل طول 2 متر)' : 'Add an item (e.g. 2m Rope)'}
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={handleAddMaterial}
                  disabled={isSubmitting || !materialInput.trim()}
                  className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 disabled:opacity-50 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'إضافة' : 'Add'}</span>
                </button>
              </div>

              {materials.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {materials.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 text-sm text-neutral-800 dark:text-neutral-200"
                    >
                      <span className="truncate">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveMaterial(idx)}
                        disabled={isSubmitting}
                        aria-label={isAr ? 'حذف المادة' : 'Remove material'}
                        className="shrink-0 p-1 rounded-lg text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Safety Note */}
            <div>
              <label htmlFor="guide-safety" className={LABEL_CLASS}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                  <span>{isAr ? 'ملاحظة السلامة (اختياري)' : 'Safety Note (optional)'}</span>
                </span>
              </label>
              <textarea
                id="guide-safety"
                rows={2}
                value={guideSafetyNote}
                onChange={(e) => setGuideSafetyNote(e.target.value)}
                disabled={isSubmitting}
                placeholder={
                  isAr
                    ? 'أي تحذيرات أو احتياطات أمان مهمة أثناء التطبيق...'
                    : 'Important safety precautions to follow...'
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Steps Card */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <ListOrdered className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'خطوات التنفيذ' : 'Step-by-Step Instructions'}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleAddStep}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'إضافة خطوة' : 'Add Step'}</span>
              </button>
            </div>

            <div className="space-y-4">
              {steps.map((step, idx) => (
                <div
                  key={step.id}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-bold">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                        {isAr ? `الخطوة ${idx + 1}` : `Step ${idx + 1}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveStep(step.id)}
                      disabled={isSubmitting || steps.length <= 1}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'حذف الخطوة' : 'Remove Step'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div className="sm:col-span-1">
                      <label htmlFor={`step-order-${step.id}`} className={LABEL_CLASS}>
                        {isAr ? 'رقم الترتيب' : 'Order'}
                      </label>
                      <input
                        id={`step-order-${step.id}`}
                        type="number"
                        min={1}
                        step={1}
                        dir="ltr"
                        value={step.step_order}
                        onChange={(e) => handleStepChange(step.id, 'step_order', e.target.value)}
                        disabled={isSubmitting}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label htmlFor={`step-title-${step.id}`} className={LABEL_CLASS}>
                        {isAr ? 'عنوان الخطوة' : 'Step Title'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id={`step-title-${step.id}`}
                        type="text"
                        required
                        value={step.title}
                        onChange={(e) => handleStepChange(step.id, 'title', e.target.value)}
                        disabled={isSubmitting}
                        placeholder={isAr ? 'مثال: تجهيز الأعواد الجافة' : 'e.g. Gather dry kindling'}
                        className={INPUT_CLASS}
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label htmlFor={`step-desc-${step.id}`} className={LABEL_CLASS}>
                        {isAr ? 'وصف الخطوة' : 'Step Description'} <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        id={`step-desc-${step.id}`}
                        rows={3}
                        required
                        value={step.description}
                        onChange={(e) => handleStepChange(step.id, 'description', e.target.value)}
                        disabled={isSubmitting}
                        placeholder={isAr ? 'اشرح تفاصيل تنفيذ هذه الخطوة بوضوح...' : 'Explain how to perform this step clearly...'}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Content Audience — Educational Guide */}
            {renderAudienceSelector()}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleAddStep}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-sm font-medium transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'إضافة خطوة أخرى' : 'Add Another Step'}</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{isAr ? 'جارٍ الرفع...' : 'Submitting...'}</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>{isAr ? 'إرسال الدليل للمراجعة' : 'Submit Guide'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
