'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Search,
  ListChecks,
  RefreshCw,
  X,
} from 'lucide-react';
import { useLanguage } from '@/lib/LanguageContext';
import { useAuth } from '@/lib/AuthContext';
import type {
  ScoutipediaCategory,
  ScoutipediaGuide,
  ScoutipediaDifficulty,
} from '@/lib/types';

const PAGE_SIZE = 10;

interface DifficultyBadgeConfig {
  label: string;
  className: string;
}

function getDifficultyBadge(
  difficulty: ScoutipediaDifficulty | string,
  language: 'ar' | 'en'
): DifficultyBadgeConfig {
  switch (difficulty) {
    case 'medium':
      return {
        label: language === 'ar' ? 'متوسط' : 'Medium',
        className:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
      };
    case 'hard':
      return {
        label: language === 'ar' ? 'متقدم' : 'Hard',
        className:
          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
      };
    case 'easy':
    default:
      return {
        label: language === 'ar' ? 'سهل' : 'Easy',
        className:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
      };
  }
}

export default function ScoutipediaGuidesPage() {
  const { language } = useLanguage();
  const { currentUser, isAuthReady } = useAuth();
  const isAr = language === 'ar';

  const [categories, setCategories] = useState<ScoutipediaCategory[]>([]);
  const [guides, setGuides] = useState<ScoutipediaGuide[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Debounce search query and reset pagination
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch Scoutipedia categories
  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/scoutipedia', { signal: controller.signal, cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.categories)) {
          const sorted = [...data.categories].sort(
            (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
          );
          setCategories(sorted);
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Failed to load Scoutipedia categories:', err);
        }
      });

    return () => controller.abort();
  }, []);

  // Fetch guides with search, category, and pagination params
  const fetchGuides = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', String(PAGE_SIZE));
        if (debouncedSearch) {
          params.set('search', debouncedSearch);
        }
        if (selectedCategory !== 'all') {
          params.set('category', selectedCategory);
        }

        const res = await fetch(`/api/scoutipedia/guides?${params.toString()}`, {
          signal,
          cache: 'no-store',
        });

        const data = await res.json();

        if (!res.ok || !data?.success) {
          throw new Error(
            data?.error ||
              (isAr
                ? 'تعذر تحميل الأدلة التعليمية'
                : 'Failed to load educational guides')
          );
        }

        const list: ScoutipediaGuide[] = Array.isArray(data.guides)
          ? data.guides
          : Array.isArray(data.items)
          ? data.items
          : Array.isArray(data.data)
          ? data.data
          : [];

        const total = Number(data.pagination?.total ?? data.total ?? list.length);
        const computedTotalPages = Number(
          data.pagination?.totalPages ??
            data.totalPages ??
            Math.max(1, Math.ceil(total / PAGE_SIZE))
        );

        setGuides(list);
        setTotalCount(total);
        setTotalPages(Math.max(1, computedTotalPages));
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setError(
          err?.message ||
            (isAr
              ? 'حدث خطأ أثناء تحميل الأدلة التعليمية'
              : 'An error occurred while loading educational guides')
        );
        setGuides([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [page, debouncedSearch, selectedCategory, isAr]
  );

  useEffect(() => {
    if (!isAuthReady || !currentUser) return;
    const controller = new AbortController();
    fetchGuides(controller.signal);
    return () => controller.abort();
  }, [isAuthReady, currentUser, fetchGuides]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, ScoutipediaCategory>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const handleCategoryChange = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setPage(1);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedCategory('all');
    setPage(1);
  };

  const toggleGuide = (guideId: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [guideId]: !prev[guideId],
    }));
  };

  const hasActiveFilters = Boolean(debouncedSearch) || selectedCategory !== 'all';

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16 animate-fadeIn">
      {/* Page Header */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              <Link
                href="/scoutipedia"
                className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
              >
                {isAr ? 'موسوعة الكشافة (Scoutipedia)' : 'Scoutipedia'}
              </Link>
              <span>/</span>
              <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
                {isAr ? 'الأدلة التعليمية' : 'Educational Guides'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'الأدلة التعليمية الكشفية' : 'Scout Educational Guides'}
                </h1>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  {isAr
                    ? 'شروحات عملية خطوة بخطوة للمهارات الكشفية، الأدوات المطلوبة، وإرشادات السلامة'
                    : 'Step-by-step practical scouting skills, required materials, and safety notes'}
                </p>
              </div>
            </div>
          </div>

          {!isLoading && !error && totalCount > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700/70 text-xs font-semibold text-neutral-700 dark:text-neutral-200 self-start sm:self-center shrink-0">
              <ListChecks className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>
                {totalCount}{' '}
                {isAr ? (totalCount === 1 ? 'دليل' : 'أدلة') : totalCount === 1 ? 'Guide' : 'Guides'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث في الأدلة التعليمية (العنوان، الوصف، الأدوات)...'
                  : 'Search educational guides (title, description, materials)...'
              }
              aria-label={isAr ? 'البحث في الأدلة التعليمية' : 'Search educational guides'}
              className="w-full ps-10 pe-9 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label={isAr ? 'مسح البحث' : 'Clear search'}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 p-0.5 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Dropdown fallback for narrow screens / quick select */}
          <div className="sm:w-56">
            <select
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              aria-label={isAr ? 'تصفية حسب التصنيف' : 'Filter by category'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-colors"
            >
              <option value="all">{isAr ? 'كل التصنيفات' : 'All Categories'}</option>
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
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                selectedCategory === 'all'
                  ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                  : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              <span>{isAr ? 'الكل' : 'All'}</span>
            </button>

            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span aria-hidden="true">{cat.icon}</span>
                  <span>{isAr ? cat.name_ar : cat.name_en}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-4" aria-busy="true">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-xs animate-pulse space-y-3"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-neutral-200 dark:bg-neutral-800 shrink-0" />
                  <div className="space-y-2 flex-1 max-w-md">
                    <div className="h-4 bg-neutral-200 dark:bg-neutral-800 rounded w-3/4" />
                    <div className="h-3 bg-neutral-100 dark:bg-neutral-800/70 rounded w-1/2" />
                  </div>
                </div>
                <div className="w-20 h-6 rounded-full bg-neutral-200 dark:bg-neutral-800 shrink-0" />
              </div>
              <div className="h-3 bg-neutral-100 dark:bg-neutral-800/70 rounded w-full" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-rose-200 dark:border-rose-800/70 p-8 text-center shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'تعذر تحميل الأدلة التعليمية' : 'Unable to Load Educational Guides'}
            </h2>
            <p className="text-sm text-neutral-500 dark:text-neutral-400">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchGuides()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{isAr ? 'إعادة المحاولة' : 'Try Again'}</span>
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && guides.length === 0 && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 p-10 sm:p-12 text-center shadow-xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400 mx-auto flex items-center justify-center">
            <BookOpen className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
              {isAr
                ? 'لا توجد أدلة تعليمية منشورة حتى الآن'
                : 'No educational guides published yet'}
            </h2>
            {hasActiveFilters && (
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                {isAr
                  ? 'لم يتم العثور على نتائج مطابقة لبحثك أو التصنيف المختار.'
                  : 'No guides matched your current search or selected category.'}
              </p>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs sm:text-sm font-semibold transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{isAr ? 'إعادة تعيين الفلاتر' : 'Reset Filters'}</span>
            </button>
          )}
        </div>
      )}

      {/* Guides Accordion List */}
      {!isLoading && !error && guides.length > 0 && (
        <div className="space-y-4">
          {guides.map((guide) => {
            const isExpanded = Boolean(expandedIds[guide.id]);
            const category = guide.category_id ? categoryMap.get(guide.category_id) : undefined;
            const categoryEmoji = guide.category_icon || category?.icon || '📘';
            const categoryLabel = isAr
              ? guide.category_name_ar || category?.name_ar
              : guide.category_name_en || category?.name_en;

            const difficultyBadge = getDifficultyBadge(guide.difficulty, language);
            const steps = Array.isArray(guide.steps)
              ? [...guide.steps].sort((a, b) => (a.step_order ?? 0) - (b.step_order ?? 0))
              : [];
            const materials = Array.isArray(guide.materials)
              ? guide.materials.filter((m) => typeof m === 'string' && m.trim().length > 0)
              : [];

            return (
              <article
                key={guide.id}
                className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-xs overflow-hidden transition-colors hover:border-sky-300/80 dark:hover:border-sky-700/70"
              >
                {/* Collapsed Header / Toggle Trigger */}
                <button
                  type="button"
                  onClick={() => toggleGuide(guide.id)}
                  aria-expanded={isExpanded}
                  aria-controls={`guide-content-${guide.id}`}
                  className="w-full text-start p-5 sm:p-6 flex items-start justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/60"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div
                      className="w-11 h-11 rounded-xl bg-neutral-100 dark:bg-neutral-800/90 border border-neutral-200/80 dark:border-neutral-700/80 flex items-center justify-center text-2xl shrink-0"
                      aria-hidden="true"
                    >
                      {categoryEmoji}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
                          {guide.title}
                        </h2>

                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${difficultyBadge.className}`}
                        >
                          {difficultyBadge.label}
                        </span>

                        {categoryLabel && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border border-neutral-200/80 dark:border-neutral-700/80">
                            {categoryLabel}
                          </span>
                        )}
                      </div>

                      {/* Truncated description when collapsed */}
                      {!isExpanded && guide.description && (
                        <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                          {guide.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-neutral-500 dark:text-neutral-400 pt-0.5">
                        <span className="inline-flex items-center gap-1.5">
                          <ListChecks className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span className="tabular-nums">
                            {steps.length}{' '}
                            {isAr
                              ? steps.length === 1
                                ? 'خطوة'
                                : steps.length >= 2 && steps.length <= 10
                                ? 'خطوات'
                                : 'خطوة'
                              : steps.length === 1
                              ? 'step'
                              : 'steps'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <span
                    className="w-9 h-9 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700/80 flex items-center justify-center text-neutral-600 dark:text-neutral-300 shrink-0 mt-0.5 transition-transform duration-200"
                    aria-hidden="true"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5" />
                    ) : (
                      <ChevronDown className="w-5 h-5" />
                    )}
                  </span>
                </button>

                {/* Smoothly Transitioned Expanded Body */}
                <div
                  id={`guide-content-${guide.id}`}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-5 pb-6 pt-2 sm:px-6 border-t border-neutral-100 dark:border-neutral-800 space-y-5">
                      {/* Full Description / Intro */}
                      {guide.description && (
                        <p className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line pt-2">
                          {guide.description}
                        </p>
                      )}

                      {/* Safety Note */}
                      {guide.safety_note && guide.safety_note.trim().length > 0 && (
                        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
                          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <div className="space-y-1 min-w-0">
                            <div className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                              <span aria-hidden="true">⚠️</span>
                              <span>{isAr ? 'ملاحظة سلامة' : 'Safety Note'}</span>
                            </div>
                            <p className="text-sm text-amber-800 dark:text-amber-300/90 leading-relaxed whitespace-pre-line">
                              {guide.safety_note}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Materials List */}
                      {materials.length > 0 && (
                        <div className="bg-neutral-50 dark:bg-neutral-900 rounded-xl p-4 border border-neutral-200/70 dark:border-neutral-800 space-y-2.5">
                          <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                            {isAr ? 'الأدوات والمواد المطلوبة' : 'Required Materials'}
                          </h3>
                          <ul className="list-disc list-inside space-y-1.5 text-sm text-neutral-700 dark:text-neutral-300">
                            {materials.map((material, idx) => (
                              <li key={idx} className="leading-relaxed">
                                {material}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Numbered Steps */}
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                          <ListChecks className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span>{isAr ? 'خطوات التنفيذ' : 'Steps'}</span>
                        </h3>

                        {steps.length === 0 ? (
                          <p className="text-sm text-neutral-500 dark:text-neutral-400">
                            {isAr
                              ? 'لا توجد خطوات مضافة لهذا الدليل بعد.'
                              : 'No steps added to this guide yet.'}
                          </p>
                        ) : (
                          <ol className="space-y-3">
                            {steps.map((step, index) => (
                              <li
                                key={step.id ?? `${guide.id}-step-${index}`}
                                className="flex items-start gap-3.5 p-3.5 sm:p-4 rounded-xl bg-neutral-50/70 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800"
                              >
                                <span className="bg-blue-600 text-white w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 tabular-nums shadow-xs">
                                  {index + 1}
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <h4 className="font-bold text-sm sm:text-base text-neutral-900 dark:text-neutral-100">
                                    {step.title}
                                  </h4>
                                  <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                                    {step.description}
                                  </p>
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </div>
                    </div>
                  </div>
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
          className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 px-4 py-3 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3"
        >
          <div className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 tabular-nums">
            {isAr
              ? `صفحة ${page} من ${totalPages} (إجمالي ${totalCount})`
              : `Page ${page} of ${totalPages} (${totalCount} total)`}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              {isAr ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
              <span>{isAr ? 'السابق' : 'Previous'}</span>
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(
                  (p) =>
                    p === 1 ||
                    p === totalPages ||
                    Math.abs(p - page) <= 1
                )
                .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) {
                    acc.push('ellipsis');
                  }
                  acc.push(p);
                  return acc;
                }, [])
                .map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 text-xs text-neutral-400"
                    >
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-current={page === item ? 'page' : undefined}
                      className={`w-8 h-8 rounded-xl text-xs sm:text-sm font-semibold tabular-nums transition-colors ${
                        page === item
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-neutral-50 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
            </div>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-xs sm:text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <span>{isAr ? 'التالي' : 'Next'}</span>
              {isAr ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
