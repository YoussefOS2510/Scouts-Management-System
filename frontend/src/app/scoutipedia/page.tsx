'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import { useLanguage } from '@/lib/LanguageContext';
import {
  BookOpen,
  Compass,
  Play,
  FileText,
  Map as MapIcon,
  ChevronLeft,
  ChevronRight,
  Upload,
  AlertCircle,
  RefreshCw,
  Clock,
  Sparkles,
  FileCheck2,
  Layers,
  Settings,
  Download,
  Bell,
  Calendar,
  CheckCircle2,
} from 'lucide-react';
import { downloadScoutipediaTemplate } from '@/lib/scoutipedia-template';

interface ScoutipediaCategory {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar?: string | null;
  description_en?: string | null;
  sort_order?: number;
}

interface ScoutipediaContentItem {
  id: string;
  content_type: 'video' | 'pdf';
  title: string;
  description?: string | null;
  category_id?: string | null;
  video_url?: string | null;
  duration?: string | null;
  thumbnail_url?: string | null;
  file_url?: string | null;
  file_size_bytes?: number | string | null;
  page_count?: number | null;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
}

interface ScoutipediaGuideItem {
  id: string;
  title: string;
  description?: string | null;
  category_id?: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  materials?: string[] | null;
  safety_note?: string | null;
  status: 'draft' | 'published' | 'archived';
  created_at: string;
}

interface ScoutipediaStats {
  videos: number;
  pdfs: number;
  guides: number;
  categories: number;
}

interface ScoutipediaApiResponse {
  success?: boolean;
  error?: string;
  stats?: {
    videos?: number;
    pdfs?: number;
    guides?: number;
    categories?: number;
    videosCount?: number;
    pdfsCount?: number;
    guidesCount?: number;
    categoriesCount?: number;
    video_count?: number;
    pdf_count?: number;
    guide_count?: number;
    category_count?: number;
    totalVideos?: number;
    totalPdfs?: number;
    totalGuides?: number;
    totalCategories?: number;
  };
  categories?: ScoutipediaCategory[];
  recentVideos?: ScoutipediaContentItem[];
  recentPdfs?: ScoutipediaContentItem[];
  recentGuides?: ScoutipediaGuideItem[];
  videos?: ScoutipediaContentItem[];
  pdfs?: ScoutipediaContentItem[];
  guides?: ScoutipediaGuideItem[];
  content?: ScoutipediaContentItem[];
}

function formatFileSize(bytes?: number | string | null, isArabic = false): string | null {
  if (bytes === null || bytes === undefined) return null;
  const num = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!Number.isFinite(num) || num <= 0) return null;

  if (num < 1024) {
    return `${num} ${isArabic ? 'بايت' : 'B'}`;
  }
  const kb = num / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} ${isArabic ? 'ك.ب' : 'KB'}`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(1)} ${isArabic ? 'م.ب' : 'MB'}`;
}

function formatDate(dateStr?: string, isArabic = false): string {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(isArabic ? 'ar-EG' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export default function ScoutipediaPage() {
  const { can, isSuperAdmin, isScout, currentUser, currentRole, userRoles } = useAuth();
  const { language } = useLanguage();
  const isAr = language === 'ar';

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<ScoutipediaCategory[]>([]);
  const [recentVideos, setRecentVideos] = useState<ScoutipediaContentItem[]>([]);
  const [recentPdfs, setRecentPdfs] = useState<ScoutipediaContentItem[]>([]);
  const [recentGuides, setRecentGuides] = useState<ScoutipediaGuideItem[]>([]);
  const [stats, setStats] = useState<ScoutipediaStats>({
    videos: 0,
    pdfs: 0,
    guides: 0,
    categories: 0,
  });

  const [rotationInfo, setRotationInfo] = useState<{
    current_reviewer_user_id: string | null;
    next_reviewer_user_id: string | null;
    current_week_number: number;
    rotation: any[];
  } | null>(null);

  // Uploader Submissions Notifications State
  const [userNotifications, setUserNotifications] = useState<any[]>([]);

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

  const isCurrentDutyReviewer = Boolean(
    currentUser &&
    rotationInfo &&
    (currentUser.id === rotationInfo.current_reviewer_user_id ||
     (currentUser.email === 'admin@scouts.org' && rotationInfo.current_reviewer_user_id === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007') ||
     (currentUser.email && rotationInfo.rotation.some((r) => r.is_current_week && (r.user_id === currentUser.id || r.user_email === currentUser.email))))
  );

  const isNextWeekDutyReviewer = Boolean(
    currentUser &&
    rotationInfo &&
    !isCurrentDutyReviewer &&
    (currentUser.id === rotationInfo.next_reviewer_user_id ||
     (currentUser.email === 'admin@scouts.org' && rotationInfo.next_reviewer_user_id === 'eddc77ff-69dc-452b-a5e1-0359ef7a8007') ||
     (currentUser.email && rotationInfo.rotation.some((r) => r.is_next_week && (r.user_id === currentUser.id || r.user_email === currentUser.email))))
  );

  const fetchScoutipediaData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Fetch overview and rotation in parallel — both individually wrapped
      let overviewData: ScoutipediaApiResponse | null = null;

      try {
        const overviewRes = await fetch('/api/scoutipedia', { cache: 'no-store' });
        if (overviewRes.ok) {
          overviewData = await overviewRes.json();
        }
      } catch {
        // Network error fetching overview — will use inline fallback below
      }

      // Rotation fetch (best-effort, never blocks the page)
      try {
        const rotRes = await fetch('/api/scoutipedia/rotation', { cache: 'no-store' });
        if (rotRes && rotRes.ok) {
          const rData = await rotRes.json();
          if (rData.success) {
            setRotationInfo({
              current_reviewer_user_id: rData.current_reviewer_user_id || null,
              next_reviewer_user_id: rData.next_reviewer_user_id || null,
              current_week_number: rData.current_week_number || 1,
              rotation: rData.rotation || [],
            });
          }
        }
      } catch {
        // Rotation fetch failed — not critical
      }

      // Notifications fetch for current user
      if (currentUser?.id) {
        try {
          const notifRes = await fetch(`/api/notifications?user_id=${encodeURIComponent(currentUser.id)}`, { cache: 'no-store' });
          if (notifRes.ok) {
            const notifData = await notifRes.json();
            if (notifData.success && Array.isArray(notifData.notifications)) {
              setUserNotifications(notifData.notifications);
            }
          }
        } catch {
          // Non-critical
        }
      }

      // If the overview fetch failed or returned an error, use hardcoded fallback categories
      if (!overviewData || overviewData.success === false) {
        const fallbackCategories: ScoutipediaCategory[] = [
          { id: 'fire', name_ar: 'إشعال النار', name_en: 'Fire Starting', icon: '🔥', description_ar: 'طرق مختلفة لإشعال النار في البرية', description_en: 'Different methods for starting fires in the wilderness', sort_order: 1 },
          { id: 'knots', name_ar: 'العقد والأربطة', name_en: 'Knots and Lashings', icon: '🪢', description_ar: 'تعلم أنواع العقد المختلفة واستخداماتها', description_en: 'Learn different types of knots and their uses', sort_order: 2 },
          { id: 'navigation', name_ar: 'الملاحة والتوجيه', name_en: 'Navigation and Orientation', icon: '🧭', description_ar: 'قراءة الخرائط واستخدام البوصلة', description_en: 'Map reading and compass usage', sort_order: 3 },
          { id: 'firstaid', name_ar: 'الإسعافات الأولية', name_en: 'First Aid', icon: '🏥', description_ar: 'مهارات الإسعافات الأولية الأساسية', description_en: 'Essential first aid skills', sort_order: 4 },
          { id: 'camping', name_ar: 'المعسكرات', name_en: 'Camping', icon: '⛺', description_ar: 'نصب الخيام وتجهيز المعسكر', description_en: 'Tent pitching and campsite preparation', sort_order: 5 },
          { id: 'signals', name_ar: 'الإشارات والأعلام', name_en: 'Signals and Flags', icon: '🏴', description_ar: 'لغة الإشارات الكشفية وأنظمة الأعلام', description_en: 'Scout signaling and flag systems', sort_order: 6 },
          { id: 'cooking', name_ar: 'الطهي في الخلاء', name_en: 'Outdoor Cooking', icon: '🍳', description_ar: 'وصفات وطرق الطهي في البرية', description_en: 'Recipes and cooking methods in the wilderness', sort_order: 7 },
          { id: 'sea', name_ar: 'المهارات البحرية', name_en: 'Maritime Skills', icon: '⚓', description_ar: 'مهارات خاصة بالكشافة البحرية', description_en: 'Skills specific to sea scouts', sort_order: 8 },
        ];
        setCategories(fallbackCategories);
        setRecentVideos([]);
        setRecentPdfs([]);
        setRecentGuides([]);
        setStats({ videos: 0, pdfs: 0, guides: 0, categories: fallbackCategories.length });
        setIsLoading(false);
        return;
      }

      const data = overviewData;

      const rawCategories = Array.isArray(data.categories) ? data.categories : [];
      const sortedCategories = [...rawCategories].sort(
        (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
      );

      const rawStats = data.stats || {};
      const statsVideos = Number(
        rawStats.videos ??
          rawStats.videosCount ??
          rawStats.video_count ??
          rawStats.totalVideos ??
          0
      ) || 0;
      const statsPdfs = Number(
        rawStats.pdfs ??
          rawStats.pdfsCount ??
          rawStats.pdf_count ??
          rawStats.totalPdfs ??
          0
      ) || 0;
      const statsGuides = Number(
        rawStats.guides ??
          rawStats.guidesCount ??
          rawStats.guide_count ??
          rawStats.totalGuides ??
          0
      ) || 0;
      const statsCategories = Number(
        rawStats.categories ??
          rawStats.categoriesCount ??
          rawStats.category_count ??
          rawStats.totalCategories ??
          sortedCategories.length
      ) || 0;

      // Fetch recent published videos, PDFs, and guides in parallel when available
      const [videosResult, pdfsResult, guidesResult] = await Promise.allSettled([
        statsVideos > 0
          ? fetch('/api/scoutipedia/content?type=video&limit=3&status=published', { cache: 'no-store' }).then((r) => r.json())
          : Promise.resolve(null),
        statsPdfs > 0
          ? fetch('/api/scoutipedia/content?type=pdf&limit=4&status=published', { cache: 'no-store' }).then((r) => r.json())
          : Promise.resolve(null),
        statsGuides > 0
          ? fetch('/api/scoutipedia/guides?limit=3&status=published', { cache: 'no-store' }).then((r) => r.json())
          : Promise.resolve(null),
      ]);

      const contentList = Array.isArray(data.content) ? data.content : [];

      const fetchedVideos: ScoutipediaContentItem[] =
        videosResult.status === 'fulfilled' && videosResult.value?.success && Array.isArray(videosResult.value.content)
          ? videosResult.value.content
          : Array.isArray(data.recentVideos)
            ? data.recentVideos
            : Array.isArray(data.videos)
              ? data.videos
              : contentList.filter((item) => item.content_type === 'video');

      const fetchedPdfs: ScoutipediaContentItem[] =
        pdfsResult.status === 'fulfilled' && pdfsResult.value?.success && Array.isArray(pdfsResult.value.content)
          ? pdfsResult.value.content
          : Array.isArray(data.recentPdfs)
            ? data.recentPdfs
            : Array.isArray(data.pdfs)
              ? data.pdfs
              : contentList.filter((item) => item.content_type === 'pdf');

      const fetchedGuides: ScoutipediaGuideItem[] =
        guidesResult.status === 'fulfilled' && guidesResult.value?.success && Array.isArray(guidesResult.value.guides)
          ? guidesResult.value.guides
          : Array.isArray(data.recentGuides)
            ? data.recentGuides
            : Array.isArray(data.guides)
              ? data.guides
              : [];

      const publishedVideos = fetchedVideos.filter((v) => !v.status || v.status === 'published');
      const publishedPdfs = fetchedPdfs.filter((p) => !p.status || p.status === 'published');
      const publishedGuides = fetchedGuides.filter((g) => !g.status || g.status === 'published');

      setCategories(sortedCategories);
      setRecentVideos(publishedVideos.slice(0, 3));
      setRecentPdfs(publishedPdfs.slice(0, 4));
      setRecentGuides(publishedGuides.slice(0, 3));
      setStats({
        videos: statsVideos,
        pdfs: statsPdfs,
        guides: statsGuides,
        categories: statsCategories,
      });
    } catch (err: unknown) {
      // Even if something unexpected throws, show fallback instead of error
      console.error('[Scoutipedia] Unexpected error loading data:', err);
      const fallbackCategories: ScoutipediaCategory[] = [
        { id: 'fire', name_ar: 'إشعال النار', name_en: 'Fire Starting', icon: '🔥', description_ar: 'طرق مختلفة لإشعال النار في البرية', description_en: 'Different methods for starting fires in the wilderness', sort_order: 1 },
        { id: 'knots', name_ar: 'العقد والأربطة', name_en: 'Knots and Lashings', icon: '🪢', description_ar: 'تعلم أنواع العقد المختلفة واستخداماتها', description_en: 'Learn different types of knots and their uses', sort_order: 2 },
        { id: 'navigation', name_ar: 'الملاحة والتوجيه', name_en: 'Navigation and Orientation', icon: '🧭', description_ar: 'قراءة الخرائط واستخدام البوصلة', description_en: 'Map reading and compass usage', sort_order: 3 },
        { id: 'firstaid', name_ar: 'الإسعافات الأولية', name_en: 'First Aid', icon: '🏥', description_ar: 'مهارات الإسعافات الأولية الأساسية', description_en: 'Essential first aid skills', sort_order: 4 },
        { id: 'camping', name_ar: 'المعسكرات', name_en: 'Camping', icon: '⛺', description_ar: 'نصب الخيام وتجهيز المعسكر', description_en: 'Tent pitching and campsite preparation', sort_order: 5 },
        { id: 'signals', name_ar: 'الإشارات والأعلام', name_en: 'Signals and Flags', icon: '🏴', description_ar: 'لغة الإشارات الكشفية وأنظمة الأعلام', description_en: 'Scout signaling and flag systems', sort_order: 6 },
        { id: 'cooking', name_ar: 'الطهي في الخلاء', name_en: 'Outdoor Cooking', icon: '🍳', description_ar: 'وصفات وطرق الطهي في البرية', description_en: 'Recipes and cooking methods in the wilderness', sort_order: 7 },
        { id: 'sea', name_ar: 'المهارات البحرية', name_en: 'Maritime Skills', icon: '⚓', description_ar: 'مهارات خاصة بالكشافة البحرية', description_en: 'Skills specific to sea scouts', sort_order: 8 },
      ];
      setCategories(fallbackCategories);
      setRecentVideos([]);
      setRecentPdfs([]);
      setRecentGuides([]);
      setStats({ videos: 0, pdfs: 0, guides: 0, categories: fallbackCategories.length });
    } finally {
      setIsLoading(false);
    }
  }, [isAr]);

  useEffect(() => {
    fetchScoutipediaData();
  }, [fetchScoutipediaData]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, ScoutipediaCategory>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const hasAnyContent =
    recentVideos.length > 0 ||
    recentPdfs.length > 0 ||
    recentGuides.length > 0 ||
    stats.videos > 0 ||
    stats.pdfs > 0 ||
    stats.guides > 0;

  const DirectionalChevron = isAr ? ChevronLeft : ChevronRight;

  const statCards = [
    {
      key: 'videos',
      emoji: '📹',
      label: isAr ? 'الفيديوهات التعليمية' : 'Educational Videos',
      count: stats.videos,
      href: '/scoutipedia/videos',
    },
    {
      key: 'pdfs',
      emoji: '📄',
      label: isAr ? 'ملفات PDF والكتيبات' : 'PDFs & Manuals',
      count: stats.pdfs,
      href: '/scoutipedia/pdfs',
    },
    {
      key: 'guides',
      emoji: '📚',
      label: isAr ? 'الأدلة الإرشادية' : 'Field Guides',
      count: stats.guides,
      href: '/scoutipedia/guides',
    },
    {
      key: 'categories',
      emoji: '🏕️',
      label: isAr ? 'المجالات الكشفية' : 'Scout Categories',
      count: stats.categories,
      href: '#categories',
    },
  ];

  const getDifficultyBadge = (difficulty: ScoutipediaGuideItem['difficulty']) => {
    if (difficulty === 'easy') {
      return {
        label: isAr ? 'مبتدئ' : 'Easy',
        classes:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
      };
    }
    if (difficulty === 'medium') {
      return {
        label: isAr ? 'متوسط' : 'Medium',
        classes:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
      };
    }
    return {
      label: isAr ? 'متقدم' : 'Hard',
      classes:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    };
  };

  const handleDismissNotification = async (notifId: string) => {
    setUserNotifications((prev) => prev.filter((n) => n.id !== notifId));
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_read', id: notifId }),
      });
    } catch {
      // Non-critical
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* Uploader Submission Alerts (Approved / Rejected with Notes) */}
      {userNotifications.length > 0 && (
        <div className="space-y-3 animate-fadeIn">
          {userNotifications.map((notif) => {
            const isApproved = notif.type === 'approved';
            const isRejected = notif.type === 'rejected';
            return (
              <div
                key={notif.id}
                className={`p-4 sm:p-5 rounded-2xl border-2 shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isApproved
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                    : isRejected
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                    : 'bg-blue-50 dark:bg-blue-950/30 border-blue-300 dark:border-blue-800'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                      isApproved
                        ? 'bg-emerald-600 text-white'
                        : isRejected
                        ? 'bg-rose-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {isApproved ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : isRejected ? (
                      <AlertCircle className="w-5 h-5" />
                    ) : (
                      <Bell className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          isApproved
                            ? 'bg-emerald-600 text-white'
                            : isRejected
                            ? 'bg-rose-600 text-white'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {isApproved
                          ? isAr
                            ? 'مادة معتمدة ومنشورة ✅'
                            : 'Approved & Published ✅'
                          : isRejected
                          ? isAr
                            ? 'مادة مرفوضة مع ملاحظات ❌'
                            : 'Rejected with Notes ❌'
                          : isAr
                          ? 'تنبيه'
                          : 'Notice'}
                      </span>
                      <h3
                        className={`text-sm font-bold ${
                          isApproved
                            ? 'text-emerald-950 dark:text-emerald-200'
                            : isRejected
                            ? 'text-rose-950 dark:text-rose-200'
                            : 'text-blue-950 dark:text-blue-200'
                        }`}
                      >
                        {isAr ? notif.title_ar : notif.title_en}
                      </h3>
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
                      <div className="mt-2 p-2.5 rounded-xl bg-white/70 dark:bg-black/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-900 dark:text-rose-200">
                        <span className="font-bold block mb-0.5">
                          {isAr ? '📝 ملاحظات المراجع وسبب الرفض:' : '📝 Reviewer Notes & Reason:'}
                        </span>
                        <p className="whitespace-pre-wrap">{notif.rejection_notes}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  {isRejected && (
                    <Link
                      href="/scoutipedia/upload"
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      {isAr ? 'إعادة التقديم والرفع' : 'Re-upload / Edit'}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDismissNotification(notif.id)}
                    className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    {isAr ? 'إخفاء التنبيه' : 'Dismiss'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* Reviewer Rotation Reminders */}
      {isCurrentDutyReviewer && (
        <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border-2 border-amber-500/40 dark:border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Bell className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block px-2 py-0.5 rounded-full bg-amber-500 text-white text-[11px] font-bold">
                  {isAr ? 'مناوبة نشطة الآن' : 'Active On-Duty'}
                </span>
                <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  {isAr ? 'تنبيه مناوبة المراجعة والاعتماد لهذا الأسبوع' : 'Reviewer Duty Reminder — This Week'}
                </h2>
              </div>
              <p className="text-xs text-amber-900/80 dark:text-amber-300/80 mt-1">
                {isAr
                  ? `أنت المسؤول المكلف بمناوبة مراجعة واعتماد أو رفض مواد الكشافوبيديا لهذا الأسبوع (الأسبوع رقم ${rotationInfo?.current_week_number}). يرجى فحص الطلبات المعلقة.`
                  : `You are on active reviewer duty this week (Week ${rotationInfo?.current_week_number}) to approve or deny incoming Scoutipedia materials.`}
              </p>
            </div>
          </div>
          <Link
            href="/scoutipedia/admin"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0"
          >
            <span>{isAr ? 'الانتقال لجدول المراجعة والاعتماد' : 'Review Pending Materials'}</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 rotate-180" />
          </Link>
        </div>
      )}

      {isNextWeekDutyReviewer && (
        <div className="p-4 sm:p-5 rounded-2xl bg-blue-500/10 border border-blue-500/30 dark:border-blue-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fadeIn">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block px-2 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                  {isAr ? 'المناوبة القادمة' : 'Upcoming Duty'}
                </span>
                <h2 className="text-sm font-bold text-blue-950 dark:text-blue-200">
                  {isAr ? 'تذكير بالمناوبة الأسبوعية القادمة' : 'Upcoming Review Duty Reminder'}
                </h2>
              </div>
              <p className="text-xs text-blue-900/80 dark:text-blue-300/80 mt-1">
                {isAr
                  ? 'أنت الحساب المكلف بمناوبة مراجعة واعتماد مواد الموسوعة الكشفية الأسبوع القادم. يرجى الاستعداد لمراجعة الملفات والأدلة.'
                  : 'You are scheduled for the Scoutipedia content review rotation starting next week. Please be ready to review submissions.'}
              </p>
            </div>
          </div>
          <Link
            href="/scoutipedia/admin"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <span>{isAr ? 'عرض جدول المناوبة' : 'View Rotation Schedule'}</span>
            <ChevronLeft className="w-4 h-4 rtl:rotate-0 rotate-180" />
          </Link>
        </div>
      )}

      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-blue-50 dark:bg-[#1a365d] p-6 sm:p-8 lg:p-10 shadow-sm">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-xl bg-white/80 dark:bg-white/10 backdrop-blur-sm border border-blue-200/70 dark:border-white/15 px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#1a365d] dark:text-blue-100">
              <Compass className="w-4 h-4 text-blue-600 dark:text-sky-300" />
              <span>{isAr ? 'كن مستعد ✦' : 'Be Prepared ✦'}</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1a365d] dark:bg-sky-500/20 text-white dark:text-sky-300 border border-transparent dark:border-sky-400/30 shadow-sm">
                <BookOpen className="w-6 h-6" />
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#1a365d] dark:text-white">
                {isAr ? 'الموسوعة الكشفية — Scoutipedia' : 'Scoutipedia — Scout Encyclopedia'}
              </h1>
            </div>

            <p className="text-sm sm:text-base leading-relaxed text-slate-700 dark:text-blue-100/90">
              {isAr
                ? 'الأرشيف التعليمي المتكامل للفرق الكشفية: فيديوهات تدريبية، كتيبات PDF، وأدلة عملية مصنفة لبناء المهارات الكشفية والبحرية.'
                : 'Your comprehensive educational archive for scout units: training videos, PDF manuals, and step-by-step field guides organized to build scouting and maritime skills.'}
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <Link
              href={recentVideos.length > 0 ? '#latest-videos' : '/scoutipedia/videos'}
              className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-blue-100/80 dark:hover:bg-white/20 border border-blue-200 dark:border-white/15 px-4 py-2.5 text-sm font-semibold text-[#1a365d] dark:text-white transition-colors shadow-sm"
            >
              <Play className="w-4 h-4 text-blue-600 dark:text-sky-300" />
              <span>{isAr ? 'الفيديوهات' : 'Videos'}</span>
            </Link>

            <Link
              href={recentPdfs.length > 0 ? '#latest-pdfs' : '/scoutipedia/pdfs'}
              className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-blue-100/80 dark:hover:bg-white/20 border border-blue-200 dark:border-white/15 px-4 py-2.5 text-sm font-semibold text-[#1a365d] dark:text-white transition-colors shadow-sm"
            >
              <FileText className="w-4 h-4 text-blue-600 dark:text-sky-300" />
              <span>{isAr ? 'ملفات PDF' : 'PDFs'}</span>
            </Link>

            <Link
              href={recentGuides.length > 0 ? '#latest-guides' : '/scoutipedia/guides'}
              className="inline-flex items-center gap-2 rounded-xl bg-white dark:bg-white/10 hover:bg-blue-100/80 dark:hover:bg-white/20 border border-blue-200 dark:border-white/15 px-4 py-2.5 text-sm font-semibold text-[#1a365d] dark:text-white transition-colors shadow-sm"
            >
              <MapIcon className="w-4 h-4 text-blue-600 dark:text-sky-300" />
              <span>{isAr ? 'الأدلة' : 'Guides'}</span>
            </Link>

            {canUpload && (
              <>
                <Link
                  href="/scoutipedia/upload"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-sm cursor-pointer"
                  title={isAr ? 'رفع ملفات وعروض ومقاطع وأدلة للوحدات' : 'Upload PDFs, PPTs, videos, or guides for scout units'}
                >
                  <Upload className="w-4 h-4" />
                  <span>{isAr ? 'رفع مادة تعليمية (قادة الفرق)' : 'Upload Material (Unit Leaders)'}</span>
                </Link>

                <button
                  type="button"
                  onClick={() => downloadScoutipediaTemplate(isAr)}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-sm cursor-pointer"
                  title={isAr ? 'تحميل قالب المنهج الكشفي المعتمد للكشافوبيديا' : 'Download official Scoutipedia educational template'}
                >
                  <Download className="w-4 h-4" />
                  <span>{isAr ? 'تحميل قالب الكشافوبيديا' : 'Download Template'}</span>
                </button>
              </>
            )}

            {isSuperAdmin && (
              <Link
                href="/scoutipedia/admin"
                className="inline-flex items-center gap-2 rounded-xl bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-sm"
              >
                <Settings className="w-4 h-4" />
                <span>{isAr ? 'لوحة الإدارة' : 'Admin Dashboard'}</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Error State */}
      {!isLoading && error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#111827] p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'تعذر تحميل الموسوعة الكشفية' : 'Unable to load Scoutipedia'}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchScoutipediaData}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1a365d] hover:bg-[#142a4a] dark:bg-sky-600 dark:hover:bg-sky-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isAr ? 'إعادة المحاولة' : 'Try Again'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-8 animate-pulse" aria-busy="true" aria-label="Loading Scoutipedia">
          {/* Stats Bar Skeleton */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="h-9 w-9 rounded-xl bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-7 w-12 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
                </div>
                <div className="h-4 w-28 rounded bg-neutral-200 dark:bg-neutral-800" />
              </div>
            ))}
          </div>

          {/* Categories Skeleton */}
          <div className="space-y-4">
            <div className="h-6 w-44 rounded bg-neutral-200 dark:bg-neutral-800" />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 space-y-3"
                >
                  <div className="h-10 w-10 rounded-xl bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-4 w-24 rounded bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-3 w-full rounded bg-neutral-200 dark:bg-neutral-800" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Loaded Content */}
      {!isLoading && !error && (
        <>
          {/* Stats Bar */}
          <section aria-label={isAr ? 'إحصائيات الموسوعة' : 'Encyclopedia Statistics'}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {statCards.map((stat) => (
                <Link
                  key={stat.key}
                  href={stat.href}
                  className="group rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-sky-700/70 transition-all"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-xl"
                      aria-hidden="true"
                    >
                      {stat.emoji}
                    </span>
                    <span className="text-2xl sm:text-3xl font-bold tabular-nums text-neutral-900 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors">
                      {stat.count}
                    </span>
                  </div>
                  <p className="mt-3 text-xs sm:text-sm font-medium text-neutral-600 dark:text-neutral-400">
                    {stat.label}
                  </p>
                </Link>
              ))}
            </div>
          </section>

          {/* Categories Grid */}
          <section id="categories" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'التصنيفات الكشفية' : 'Scout Categories'}
                </h2>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {isAr
                    ? 'اختر المجال لاستكشاف الفيديوهات والمحتوى التدريبي'
                    : 'Choose a category to explore training videos and materials'}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-300 tabular-nums">
                <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                {categories.length}
              </span>
            </div>

            {categories.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {categories.map((cat) => {
                  const name = isAr ? cat.name_ar : cat.name_en;
                  const description = isAr ? cat.description_ar : cat.description_en;

                  return (
                    <Link
                      key={cat.id}
                      href={`/scoutipedia/videos?category=${encodeURIComponent(cat.id)}`}
                      className="group flex flex-col justify-between rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-sky-700/70 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 dark:bg-sky-950/50 border border-blue-100 dark:border-sky-900/50 text-2xl group-hover:scale-105 transition-transform"
                            aria-hidden="true"
                          >
                            {cat.icon}
                          </span>
                          <DirectionalChevron className="w-4 h-4 text-neutral-400 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors" />
                        </div>

                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors">
                            {name}
                          </h3>
                          {description && (
                            <p className="mt-1 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                              {description}
                            </p>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
                {isAr
                  ? 'لم يتم إضافة تصنيفات بعد في قاعدة البيانات.'
                  : 'No categories available in the database yet.'}
              </div>
            )}
          </section>

          {/* Latest Videos Section (only if content exists) */}
          {recentVideos.length > 0 && (
            <section id="latest-videos" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-sky-950/60 text-blue-600 dark:text-sky-400 border border-blue-100 dark:border-sky-900/50">
                    <Play className="w-4 h-4" />
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'أحدث الفيديوهات' : 'Latest Videos'}
                  </h2>
                </div>
                <Link
                  href="/scoutipedia/videos"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline"
                >
                  <span>{isAr ? 'عرض الكل' : 'View All'}</span>
                  <DirectionalChevron className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {recentVideos.slice(0, 3).map((video) => {
                  const category = video.category_id ? categoryMap.get(video.category_id) : undefined;
                  const formattedDate = formatDate(video.created_at, isAr);

                  return (
                    <Link
                      key={video.id}
                      href={`/scoutipedia/videos?id=${encodeURIComponent(video.id)}`}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-sky-700/70 transition-all"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                        {video.thumbnail_url ? (
                          <img
                            src={video.thumbnail_url}
                            alt={video.title}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1a365d] to-slate-900">
                            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm group-hover:scale-110 transition-transform">
                              <Play className="w-5 h-5 fill-current" />
                            </div>
                          </div>
                        )}

                        {video.duration && (
                          <span className="absolute bottom-2.5 end-2.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-xs font-medium text-white tabular-nums backdrop-blur-sm">
                            <Clock className="w-3 h-3" />
                            {video.duration}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 space-y-3">
                        <div className="space-y-1.5">
                          {category && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 dark:bg-sky-950/50 border border-blue-100 dark:border-sky-900/50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-sky-300">
                              <span>{category.icon}</span>
                              <span>{isAr ? category.name_ar : category.name_en}</span>
                            </span>
                          )}
                          <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors line-clamp-2">
                            {video.title}
                          </h3>
                          {video.description && (
                            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2">
                              {video.description}
                            </p>
                          )}
                        </div>

                        {formattedDate && (
                          <p className="text-xs text-neutral-400 dark:text-neutral-500">
                            {formattedDate}
                          </p>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Latest PDFs Section (only if content exists) */}
          {recentPdfs.length > 0 && (
            <section id="latest-pdfs" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-sky-950/60 text-blue-600 dark:text-sky-400 border border-blue-100 dark:border-sky-900/50">
                    <FileText className="w-4 h-4" />
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'أحدث ملفات PDF' : 'Latest PDFs'}
                  </h2>
                </div>
                <Link
                  href="/scoutipedia/pdfs"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline"
                >
                  <span>{isAr ? 'عرض الكل' : 'View All'}</span>
                  <DirectionalChevron className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {recentPdfs.slice(0, 4).map((pdf) => {
                  const category = pdf.category_id ? categoryMap.get(pdf.category_id) : undefined;
                  const sizeLabel = formatFileSize(pdf.file_size_bytes, isAr);

                  return (
                    <Link
                      key={pdf.id}
                      href={`/scoutipedia/pdfs?id=${encodeURIComponent(pdf.id)}`}
                      className="group flex flex-col justify-between rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-sky-700/70 transition-all space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50">
                            <FileCheck2 className="w-5 h-5" />
                          </div>
                          {category && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                              <span>{category.icon}</span>
                              <span>{isAr ? category.name_ar : category.name_en}</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors line-clamp-2">
                            {pdf.title}
                          </h3>
                          {pdf.description && (
                            <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                              {pdf.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800/80 text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                        <span>
                          {pdf.page_count
                            ? isAr
                              ? `${pdf.page_count} صفحة`
                              : `${pdf.page_count} pages`
                            : 'PDF'}
                        </span>
                        {sizeLabel && <span>{sizeLabel}</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Latest Guides Section (only if guides exist) */}
          {recentGuides.length > 0 && (
            <section id="latest-guides" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-sky-950/60 text-blue-600 dark:text-sky-400 border border-blue-100 dark:border-sky-900/50">
                    <MapIcon className="w-4 h-4" />
                  </span>
                  <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'أحدث الأدلة الإرشادية' : 'Latest Guides'}
                  </h2>
                </div>
                <Link
                  href="/scoutipedia/guides"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline"
                >
                  <span>{isAr ? 'عرض الكل' : 'View All'}</span>
                  <DirectionalChevron className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {recentGuides.slice(0, 3).map((guide) => {
                  const category = guide.category_id ? categoryMap.get(guide.category_id) : undefined;
                  const diff = getDifficultyBadge(guide.difficulty);

                  return (
                    <Link
                      key={guide.id}
                      href={`/scoutipedia/guides?id=${encodeURIComponent(guide.id)}`}
                      className="group flex flex-col justify-between rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 shadow-sm hover:shadow-md hover:border-blue-300 dark:hover:border-sky-700/70 transition-all space-y-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          {category ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 dark:bg-sky-950/50 border border-blue-100 dark:border-sky-900/50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-sky-300">
                              <span>{category.icon}</span>
                              <span>{isAr ? category.name_ar : category.name_en}</span>
                            </span>
                          ) : (
                            <span />
                          )}
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-semibold ${diff.classes}`}
                          >
                            {diff.label}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors line-clamp-2">
                            {guide.title}
                          </h3>
                          {guide.description && (
                            <p className="mt-1.5 text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2">
                              {guide.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800/80 text-xs text-neutral-500 dark:text-neutral-400">
                        <span>{formatDate(guide.created_at, isAr)}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-sky-400">
                          {isAr ? 'قراءة الدليل' : 'Read Guide'}
                          <DirectionalChevron className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Empty State (when no content at all) */}
          {!hasAnyContent && (
            <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-8 sm:p-12 text-center shadow-sm">
              <div className="mx-auto flex max-w-md flex-col items-center space-y-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 dark:bg-sky-950/60 border border-blue-100 dark:border-sky-900/50 text-blue-600 dark:text-sky-400">
                  <Sparkles className="w-8 h-8" />
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-lg sm:text-xl font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'لا يوجد محتوى منشور حتى الآن' : 'No published content yet'}
                  </h2>
                  <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {isAr
                      ? 'سيظهر هنا أحدث الفيديوهات التعليمية وملفات PDF والأدلة الإرشادية فور نشرها من القادة.'
                      : 'Educational videos, PDF manuals, and field guides will appear here once published by unit leaders.'}
                  </p>
                </div>

                {canUpload && (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <Link
                      href="/scoutipedia/upload"
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{isAr ? 'رفع مادة تعليمية (قادة الفرق)' : 'Upload Material (Unit Leaders)'}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => downloadScoutipediaTemplate(isAr)}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تحميل قالب الكشافوبيديا' : 'Download Template'}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
