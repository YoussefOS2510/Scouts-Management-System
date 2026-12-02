'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import { ScoutipediaCategory, ScoutipediaContent } from '@/lib/types';
import {
  Play,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  Video,
  Clock,
  Calendar,
  ExternalLink,
  UploadCloud,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  X,
} from 'lucide-react';

const PAGE_SIZE = 12;

export default function ScoutipediaVideosPage() {
  const { language } = useLanguage();
  const { isSuperAdmin, can } = useAuth();
  const isAr = language === 'ar';

  const canUpload = isSuperAdmin || can('media.upload');

  const [videos, setVideos] = useState<ScoutipediaContent[]>([]);
  const [categories, setCategories] = useState<ScoutipediaCategory[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});

  // Debounce search query and reset to page 1 when search changes
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput) {
          setPage(1);
        }
        return searchInput;
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch Scoutipedia categories for the filter dropdown
  const fetchCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    try {
      const res = await fetch('/api/scoutipedia');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.success === false) {
        throw new Error(data.error || 'Failed to load categories');
      }
      const rawCategories: ScoutipediaCategory[] = Array.isArray(data?.categories)
        ? data.categories
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data)
        ? data
        : [];
      setCategories(rawCategories);
    } catch (err) {
      console.error('Failed to fetch Scoutipedia categories:', err);
    } finally {
      setIsLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Fetch videos from /api/scoutipedia/content?type=video
  const fetchVideos = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          type: 'video',
          page: String(page),
          limit: String(PAGE_SIZE),
        });

        const trimmedSearch = debouncedSearch.trim();
        if (trimmedSearch) {
          params.set('search', trimmedSearch);
        }
        if (selectedCategory !== 'all') {
          params.set('category', selectedCategory);
        }

        const res = await fetch(`/api/scoutipedia/content?${params.toString()}`, {
          signal,
        });
        const data = await res.json().catch(() => null);

        if (!res.ok || (data && data.success === false)) {
          throw new Error(
            data?.error ||
              (isAr ? 'تعذر تحميل مكتبة الفيديوهات' : 'Failed to load video library')
          );
        }

        const items: ScoutipediaContent[] = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.content)
          ? data.content
          : Array.isArray(data?.videos)
          ? data.videos
          : Array.isArray(data?.data)
          ? data.data
          : [];

        const rawTotal =
          typeof data?.total === 'number'
            ? data.total
            : typeof data?.pagination?.total === 'number'
            ? data.pagination.total
            : items.length;

        const rawTotalPages =
          typeof data?.totalPages === 'number'
            ? data.totalPages
            : typeof data?.total_pages === 'number'
            ? data.total_pages
            : typeof data?.pagination?.totalPages === 'number'
            ? data.pagination.totalPages
            : typeof data?.pagination?.total_pages === 'number'
            ? data.pagination.total_pages
            : Math.max(1, Math.ceil(rawTotal / PAGE_SIZE));

        setVideos(items);
        setTotalCount(rawTotal);
        setTotalPages(Math.max(1, rawTotalPages));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setError(
          err?.message ||
            (isAr ? 'حدث خطأ أثناء تحميل الفيديوهات' : 'An error occurred while loading videos')
        );
        setVideos([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [page, debouncedSearch, selectedCategory, isAr]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchVideos(controller.signal);
    return () => controller.abort();
  }, [fetchVideos]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, ScoutipediaCategory>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const getCategoryInfo = (video: ScoutipediaContent) => {
    const fallbackCat = video.category_id ? categoryMap.get(video.category_id) : undefined;
    const icon = video.category_icon || fallbackCat?.icon || '🎬';
    const label = isAr
      ? video.category_name_ar || fallbackCat?.name_ar || video.category_name_en || fallbackCat?.name_en
      : video.category_name_en || fallbackCat?.name_en || video.category_name_ar || fallbackCat?.name_ar;

    if (!label) return null;
    return { icon, label };
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(isAr ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(parsed);
    } catch {
      return dateStr.split('T')[0] || '';
    }
  };

  const handleCategoryChange = (value: string) => {
    setSelectedCategory(value);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setPage(1);
  };

  const hasActiveFilters = Boolean(debouncedSearch.trim()) || selectedCategory !== 'all';

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/scoutipedia"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span>{isAr ? 'العودة إلى الموسوعة الكشفية' : 'Back to Scoutipedia'}</span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#1a365d] to-[#2563eb] text-white flex items-center justify-center shadow-sm shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'مكتبة الفيديوهات الكشفية' : 'Scoutipedia Video Library'}
                </h1>
                {!isLoading && !error && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60 tabular-nums">
                    {totalCount} {isAr ? 'فيديو' : totalCount === 1 ? 'video' : 'videos'}
                  </span>
                )}
              </div>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                {isAr
                  ? 'شاهد الفيديوهات التعليمية والمهارات الكشفية المصورة لجميع المراحل'
                  : 'Watch educational scout videos and practical skill demonstrations'}
              </p>
            </div>
          </div>
        </div>

        {canUpload && (
          <Link
            href="/scoutipedia/upload?type=video"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-sm font-medium transition-colors shadow-sm shrink-0"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{isAr ? 'إضافة فيديو' : 'Upload Video'}</span>
          </Link>
        )}
      </div>

      {/* Search & Category Filter Bar */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search
              className={`w-4 h-4 text-neutral-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isAr ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث في الفيديوهات بالعنوان أو الوصف...'
                  : 'Search videos by title or description...'
              }
              aria-label={isAr ? 'بحث في الفيديوهات' : 'Search videos'}
              className={`w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E293B] text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors ${
                isAr ? 'pr-10 pl-9' : 'pl-10 pr-9'
              }`}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setPage(1);
                }}
                aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 ${
                  isAr ? 'left-2.5' : 'right-2.5'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="relative md:w-72 shrink-0">
            <Filter
              className={`w-4 h-4 text-neutral-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isAr ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              disabled={isLoadingCategories && categories.length === 0}
              aria-label={isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
              className={`w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#1E293B] text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-colors ${
                isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'
              }`}
            >
              <option value="all">
                {isAr ? 'جميع التصنيفات' : 'All Categories'}
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {isAr ? cat.name_ar : cat.name_en}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 transition-colors shrink-0"
            >
              {isAr ? 'إعادة ضبط' : 'Reset'}
            </button>
          )}
        </div>
      </div>

      {/* Content States */}
      {error ? (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-rose-200 dark:border-rose-900/60 p-10 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'تعذر تحميل الفيديوهات' : 'Unable to Load Videos'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchVideos()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-sm font-medium transition-colors shadow-sm"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm animate-pulse"
            >
              <div className="aspect-video bg-slate-200 dark:bg-slate-800 rounded-t-xl" />
              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="h-5 w-4/5 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-full rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
                <div className="pt-2">
                  <div className="h-10 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1a365d] to-[#2563eb] text-white mx-auto flex items-center justify-center shadow-md">
            <Play className="w-7 h-7 fill-white" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'لا توجد فيديوهات منشورة حتى الآن' : 'No published videos yet'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {hasActiveFilters
                ? isAr
                  ? 'لم يتم العثور على فيديوهات تطابق معايير البحث أو التصنيف المحدد.'
                  : 'No videos match your current search query or selected category.'
                : isAr
                ? 'سيتم عرض الفيديوهات التعليمية هنا فور نشرها في الموسوعة.'
                : 'Educational videos will appear here once they are published.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium text-neutral-700 dark:text-neutral-200 transition-colors"
              >
                {isAr ? 'عرض جميع الفيديوهات' : 'Show All Videos'}
              </button>
            )}
            {canUpload && (
              <Link
                href="/scoutipedia/upload?type=video"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-sm font-medium transition-colors shadow-sm"
              >
                <UploadCloud className="w-4 h-4" />
                <span>{isAr ? 'رفع فيديو جديد' : 'Upload Video'}</span>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Video Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.map((video) => {
              const catInfo = getCategoryInfo(video);
              const formattedDate = formatDate(video.created_at);
              const showThumbnail = Boolean(video.thumbnail_url) && !failedThumbnails[video.id];

              return (
                <article
                  key={video.id}
                  className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-blue-500/40 dark:hover:border-blue-500/40 transition-all flex flex-col overflow-hidden group"
                >
                  {/* Thumbnail / Placeholder */}
                  <div className="relative aspect-video bg-gradient-to-br from-[#1a365d] to-[#2563eb] rounded-t-xl overflow-hidden flex items-center justify-center">
                    {showThumbnail ? (
                      <>
                        <img
                          src={video.thumbnail_url}
                          alt={video.title}
                          onError={() =>
                            setFailedThumbnails((prev) => ({ ...prev, [video.id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/25 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
                          <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                            <Play className="w-6 h-6 text-white fill-white" />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="relative w-full h-full flex items-center justify-center">
                        <div className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="w-7 h-7 text-white fill-white" />
                        </div>
                      </div>
                    )}

                    {/* Duration Badge */}
                    {video.duration && (
                      <span
                        className={`absolute bottom-2.5 ${
                          isAr ? 'left-2.5' : 'right-2.5'
                        } px-2 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-sm text-white text-xs font-mono font-medium inline-flex items-center gap-1`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>{video.duration}</span>
                      </span>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      {/* Category & Date Row */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        {catInfo ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-neutral-700 dark:text-neutral-200 border border-slate-200/80 dark:border-slate-700">
                            <span>{catInfo.icon}</span>
                            <span>{catInfo.label}</span>
                          </span>
                        ) : (
                          <span />
                        )}

                        {formattedDate && (
                          <span className="inline-flex items-center gap-1 text-xs text-neutral-500 dark:text-neutral-400">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{formattedDate}</span>
                          </span>
                        )}
                      </div>

                      {/* Title */}
                      <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100 line-clamp-2 leading-snug">
                        {video.title}
                      </h2>

                      {/* Description */}
                      {video.description && (
                        <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                          {video.description}
                        </p>
                      )}
                    </div>

                    {/* Watch Action */}
                    <div className="pt-1">
                      {video.video_url ? (
                        <a
                          href={video.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a365d] hover:bg-[#2563eb] text-white text-sm font-medium transition-colors shadow-sm"
                        >
                          <Play className="w-4 h-4 fill-white" />
                          <span>{isAr ? 'مشاهدة' : 'Watch'}</span>
                          <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                        </a>
                      ) : (
                        <span className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-neutral-500 dark:text-neutral-400 text-sm font-medium border border-slate-200 dark:border-slate-700 cursor-not-allowed">
                          {isAr ? 'لا يتوفر رابط' : 'No link available'}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3 shadow-sm flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-sm font-medium text-neutral-700 dark:text-neutral-200 transition-colors"
              >
                {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                <span>{isAr ? 'السابق' : 'Previous'}</span>
              </button>

              <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300 tabular-nums">
                {isAr ? `صفحة ${page} من ${totalPages}` : `Page ${page} of ${totalPages}`}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-sm font-medium text-neutral-700 dark:text-neutral-200 transition-colors"
              >
                <span>{isAr ? 'التالي' : 'Next'}</span>
                {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
