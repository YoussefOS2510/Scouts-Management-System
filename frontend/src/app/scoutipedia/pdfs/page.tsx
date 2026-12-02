'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import {
  FileText,
  Download,
  Search,
  Filter,
  Upload,
  ChevronLeft,
  ChevronRight,
  Calendar,
  BookOpen,
  HardDrive,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  X,
} from 'lucide-react';

interface ScoutipediaCategory {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar?: string | null;
  description_en?: string | null;
  sort_order?: number;
}

interface ScoutipediaPdfItem {
  id: string;
  content_type: 'pdf' | 'video';
  title: string;
  description?: string | null;
  category_id?: string | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  category_icon?: string | null;
  file_url?: string | null;
  file_size_bytes?: number | string | null;
  page_count?: number | null;
  status?: string;
  created_at: string;
  updated_at?: string;
}

const PAGE_LIMIT = 12;

function formatFileSize(bytes?: number | string | null): string | null {
  if (bytes === null || bytes === undefined || bytes === '') return null;
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return null;

  if (num < 1024) {
    return `${num} B`;
  }
  const kb = num / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb.toFixed(2)} MB`;
  }
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function formatDate(dateStr: string | null | undefined, language: 'ar' | 'en'): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function getPaginationRange(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);

  return pages;
}

export default function ScoutipediaPdfsPage() {
  const { language } = useLanguage();
  const { can } = useAuth();
  const isAr = language === 'ar';
  const canUpload = can('media.upload');

  const [categories, setCategories] = useState<ScoutipediaCategory[]>([]);
  const [pdfs, setPdfs] = useState<ScoutipediaPdfItem[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalItems, setTotalItems] = useState<number>(0);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  // Debounce search query and reset pagination when filter changes
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch Scoutipedia categories on mount
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/scoutipedia', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load categories');
        return res.json();
      })
      .then((data) => {
        const rawCategories = Array.isArray(data?.categories)
          ? data.categories
          : Array.isArray(data?.data)
            ? data.data
            : [];
        setCategories(rawCategories);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Failed to fetch Scoutipedia categories:', err);
        }
      });

    return () => controller.abort();
  }, []);

  // Lookup map from category_id to category object
  const categoryMap = useMemo(() => {
    const map = new Map<string, ScoutipediaCategory>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  // Fetch PDF content whenever filters or page change
  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    const params = new URLSearchParams({
      type: 'pdf',
      page: String(page),
      limit: String(PAGE_LIMIT),
    });
    if (debouncedSearch) {
      params.set('search', debouncedSearch);
    }
    if (selectedCategory !== 'all') {
      params.set('category', selectedCategory);
    }

    fetch(`/api/scoutipedia/content?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || (data && data.success === false)) {
          throw new Error(
            data?.error ||
              (isAr ? 'تعذر تحميل مكتبة ملفات PDF' : 'Failed to load PDF library')
          );
        }
        return data;
      })
      .then((data) => {
        const items: ScoutipediaPdfItem[] = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.content)
            ? data.content
            : Array.isArray(data?.pdfs)
              ? data.pdfs
              : Array.isArray(data?.data)
                ? data.data
                : [];

        const total = Number(data?.pagination?.total ?? data?.total ?? items.length) || 0;
        const limit = Number(data?.pagination?.limit ?? data?.limit ?? PAGE_LIMIT) || PAGE_LIMIT;
        const computedPages = Math.max(
          1,
          Number(
            data?.pagination?.totalPages ??
              data?.pagination?.total_pages ??
              data?.totalPages ??
              data?.total_pages ??
              Math.ceil(total / limit)
          ) || 1
        );

        setPdfs(items);
        setTotalItems(total);
        setTotalPages(computedPages);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(
          err?.message ||
            (isAr ? 'حدث خطأ أثناء تحميل ملفات PDF' : 'An error occurred while loading PDFs')
        );
        setPdfs([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [page, debouncedSearch, selectedCategory, reloadToken, isAr]);

  const handleCategoryChange = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setPage(1);
  }, []);

  const hasActiveFilters = Boolean(searchInput.trim()) || selectedCategory !== 'all';
  const paginationRange = useMemo(() => getPaginationRange(page, totalPages), [page, totalPages]);

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn pb-20 md:pb-8">
      {/* Page Header */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <Link
              href="/scoutipedia"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 transition-colors"
            >
              {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span>{isAr ? 'العودة إلى موسوعة الكشافة' : 'Back to Scoutipedia'}</span>
            </Link>

            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20 flex items-center justify-center shrink-0">
                <FileText className="w-6 h-6 text-red-500" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'مكتبة ملفات PDF' : 'PDF Library'}
                </h1>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                  {isAr
                    ? 'الأدلة والكتيبات والمراجع الكشفية المتاحة للتحميل'
                    : 'Scout manuals, handbooks, and reference documents available for download'}
                </p>
              </div>
            </div>
          </div>

          {canUpload && (
            <Link
              href="/scoutipedia/upload?type=pdf"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>{isAr ? 'رفع ملف PDF' : 'Upload PDF'}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Search and Category Filter Bar */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث عن ملف PDF بالعنوان أو الوصف...'
                  : 'Search PDFs by title or description...'
              }
              aria-label={isAr ? 'البحث في ملفات PDF' : 'Search PDFs'}
              className="w-full ps-10 pe-9 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/70 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500 transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Dropdown */}
          <div className="relative w-full md:w-64 shrink-0">
            <Filter className="w-4 h-4 text-neutral-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              aria-label={isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
              className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900/70 text-sm font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500 transition-colors"
            >
              <option value="all">{isAr ? 'جميع التصنيفات' : 'All Categories'}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {isAr ? cat.name_ar : cat.name_en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Filter Pills */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-neutral-50 dark:bg-neutral-800/80 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <span>{isAr ? 'الكل' : 'All'}</span>
            </button>
            {categories.map((cat) => {
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                    isActive
                      ? 'bg-red-600 text-white border-red-600 shadow-sm'
                      : 'bg-neutral-50 dark:bg-neutral-800/80 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span>{isAr ? cat.name_ar : cat.name_en}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active filter info & count */}
        {!isLoading && !error && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-100 dark:border-neutral-800/80 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="tabular-nums">
              {isAr
                ? `إجمالي الملفات: ${totalItems}`
                : `Total files: ${totalItems}`}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة ضبط الفلاتر' : 'Reset filters'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-4" aria-busy="true" aria-label={isAr ? 'جاري التحميل' : 'Loading'}>
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              key={skeleton}
              className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 animate-pulse"
            >
              <div className="flex items-start gap-4 flex-1">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-red-100/70 dark:bg-red-950/30 shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-5 bg-neutral-200 dark:bg-neutral-800 rounded-lg w-2/3 sm:w-1/2" />
                  <div className="h-4 bg-neutral-100 dark:bg-neutral-800/70 rounded-lg w-full max-w-xl" />
                  <div className="flex gap-3 pt-1">
                    <div className="h-3.5 bg-neutral-100 dark:bg-neutral-800/70 rounded w-20" />
                    <div className="h-3.5 bg-neutral-100 dark:bg-neutral-800/70 rounded w-16" />
                    <div className="h-3.5 bg-neutral-100 dark:bg-neutral-800/70 rounded w-24" />
                  </div>
                </div>
              </div>
              <div className="h-10 w-full md:w-28 bg-neutral-200 dark:bg-neutral-800 rounded-xl shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-red-200 dark:border-red-900/50 p-8 text-center shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-500 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'تعذر تحميل مكتبة ملفات PDF' : 'Unable to load PDF library'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setReloadToken((prev) => prev + 1)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isAr ? 'إعادة المحاولة' : 'Try Again'}</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && pdfs.length === 0 && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 text-center shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200/70 dark:border-red-500/20 mx-auto flex items-center justify-center">
            <FileText className="w-8 h-8 text-red-500" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'لا توجد ملفات PDF متاحة حاليًا' : 'No PDF files available'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              {hasActiveFilters
                ? isAr
                  ? 'لم يتم العثور على ملفات تطابق معايير البحث أو التصنيف المحددة.'
                  : 'No PDF files matched your current search or category filter.'
                : isAr
                  ? 'سيتم عرض الأدلة والكتيبات الكشفية هنا فور إضافتها ونشرها.'
                  : 'Scout manuals and reference PDFs will appear here once published.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors"
              >
                <X className="w-4 h-4" />
                <span>{isAr ? 'مسح الفلاتر' : 'Clear Filters'}</span>
              </button>
            )}
            {canUpload && (
              <Link
                href="/scoutipedia/upload?type=pdf"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>{isAr ? 'رفع ملف PDF جديد' : 'Upload New PDF'}</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* PDF Cards List (Horizontal on desktop, stacked on mobile) */}
      {!isLoading && !error && pdfs.length > 0 && (
        <div className="space-y-4">
          {pdfs.map((pdf) => {
            const matchedCat = pdf.category_id ? categoryMap.get(pdf.category_id) : undefined;
            const categoryIcon = pdf.category_icon || matchedCat?.icon;
            const categoryName = isAr
              ? pdf.category_name_ar || matchedCat?.name_ar
              : pdf.category_name_en || matchedCat?.name_en;
            const formattedSize = formatFileSize(pdf.file_size_bytes);
            const formattedDate = formatDate(pdf.created_at, language);
            const hasDownloadUrl = Boolean(pdf.file_url && pdf.file_url.trim().length > 0);

            return (
              <article
                key={pdf.id}
                className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm hover:shadow-md hover:border-red-300/70 dark:hover:border-red-500/30 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Left / Start: PDF Icon + Info */}
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200/80 dark:border-red-500/20 flex flex-col items-center justify-center shrink-0">
                    <FileText className="w-7 h-7 text-red-500" strokeWidth={1.75} />
                    <span className="text-[10px] font-bold tracking-wider text-red-600 dark:text-red-400 mt-0.5">
                      PDF
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100 leading-snug break-words">
                        {pdf.title}
                      </h2>
                      {categoryName && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 shrink-0">
                          {categoryIcon && <span>{categoryIcon}</span>}
                          <span>{categoryName}</span>
                        </span>
                      )}
                    </div>

                    {pdf.description && (
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                        {pdf.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-neutral-500 dark:text-neutral-400 pt-0.5">
                      {formattedSize && (
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <HardDrive className="w-3.5 h-3.5 text-neutral-400" />
                          <span>{formattedSize}</span>
                        </span>
                      )}

                      {pdf.page_count !== null &&
                        pdf.page_count !== undefined &&
                        Number(pdf.page_count) > 0 && (
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <BookOpen className="w-3.5 h-3.5 text-neutral-400" />
                            <span>
                              {pdf.page_count}{' '}
                              {isAr ? 'صفحة' : Number(pdf.page_count) === 1 ? 'page' : 'pages'}
                            </span>
                          </span>
                        )}

                      {formattedDate && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                          <span>{formattedDate}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right / End: Download Action */}
                <div className="flex items-center justify-end md:shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-neutral-100 dark:border-neutral-800">
                  {hasDownloadUrl ? (
                    <a
                      href={pdf.file_url!}
                      target="_blank"
                      rel="noopener noreferrer"
                      download
                      className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تحميل' : 'Download'}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title={isAr ? 'رابط التحميل غير متوفر' : 'Download URL unavailable'}
                      className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 border border-neutral-200 dark:border-neutral-700 text-sm font-semibold cursor-not-allowed"
                    >
                      <Download className="w-4 h-4" />
                      <span>{isAr ? 'تحميل' : 'Download'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!isLoading && !error && totalPages > 1 && (
        <nav
          aria-label={isAr ? 'التنقل بين الصفحات' : 'Pagination'}
          className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 px-4 py-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3"
        >
          <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
            {isAr
              ? `صفحة ${page} من ${totalPages}`
              : `Page ${page} of ${totalPages}`}
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              aria-label={isAr ? 'الصفحة السابقة' : 'Previous page'}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              <span>{isAr ? 'السابق' : 'Previous'}</span>
            </button>

            <div className="flex items-center gap-1">
              {paginationRange.map((entry, idx) =>
                entry === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="px-2 py-1 text-xs text-neutral-400 dark:text-neutral-500"
                  >
                    ...
                  </span>
                ) : (
                  <button
                    key={entry}
                    type="button"
                    onClick={() => setPage(entry)}
                    aria-current={page === entry ? 'page' : undefined}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      page === entry
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {entry}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              aria-label={isAr ? 'الصفحة التالية' : 'Next page'}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>{isAr ? 'التالي' : 'Next'}</span>
              {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
