'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../../../lib/LanguageContext';
import { useAuth } from '../../../lib/AuthContext';
import dynamic from 'next/dynamic';
const TeamAttendanceAnalytics = dynamic(
  () => import('../../../components/TeamAttendanceAnalytics').then((m) => m.TeamAttendanceAnalytics),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4 animate-pulse">
        <div className="h-16 rounded-xl bg-neutral-200 dark:bg-neutral-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-neutral-200 dark:bg-neutral-800" />
          ))}
        </div>
      </div>
    ),
  }
);
import {
  BarChart3,
  TrendingUp,
  Users,
  CalendarCheck,
  Package,
  ShieldAlert,
  Award,
  AlertTriangle,
  ArrowUpRight,
  Layers,
  Info,
  RefreshCw,
} from 'lucide-react';

export default function AnalyticsDashboardPage() {
  const { language, t } = useLanguage();
  const { isSuperAdmin, can, currentUnit, accessibleUnits, isLoadingPermissions } = useAuth();
  const [adminTab, setAdminTab] = useState<'executive' | 'team_attendance'>('executive');

  const canViewTeamAnalytics =
    isSuperAdmin ||
    can('admin.analytics') ||
    can('attendance.analytics') ||
    can('attendance.take');

  const canViewExecutiveAnalytics = isSuperAdmin || can('admin.analytics');
  const effectiveUnitId = currentUnit?.id || (accessibleUnits.length > 0 ? accessibleUnits[0].id : 5);

  // Live Database Analytics State (declared before any early return)
  const [unitPerformance, setUnitPerformance] = useState<any[]>([]);
  const [categoryUtilization, setCategoryUtilization] = useState<any[]>([]);
  const [executiveTotals, setExecutiveTotals] = useState<{
    totalMembers: number;
    totalUsers: number;
    totalRegistered: number;
    overallAttendanceRate: number;
    totalAttendanceRecords: number;
    warehouseHealth: { totalQty: number; readyQty: number; repairQty: number; healthPercent: number };
    rosterSubmission: { unitsWithSessions: number; totalUnits: number; percent: number };
  }>({
    totalMembers: 0,
    totalUsers: 0,
    totalRegistered: 0,
    overallAttendanceRate: 0,
    totalAttendanceRecords: 0,
    warehouseHealth: { totalQty: 0, readyQty: 0, repairQty: 0, healthPercent: 0 },
    rosterSubmission: { unitsWithSessions: 0, totalUnits: 0, percent: 0 },
  });
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState<boolean>(true);

  React.useEffect(() => {
    if (isLoadingPermissions || !canViewExecutiveAnalytics) {
      setIsLoadingAnalytics(false);
      return;
    }
    setIsLoadingAnalytics(true);
    fetch('/api/analytics?type=executive')
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          if (Array.isArray(data.unitPerformance)) setUnitPerformance(data.unitPerformance);
          if (Array.isArray(data.categoryUtilization)) setCategoryUtilization(data.categoryUtilization);
          setExecutiveTotals({
            totalMembers: data.totalMembers || 0,
            totalUsers: data.totalUsers || 0,
            totalRegistered: data.totalRegistered || 0,
            overallAttendanceRate: Number(data.overallAttendanceRate || 0),
            totalAttendanceRecords: Number(data.totalAttendanceRecords || 0),
            warehouseHealth: data.warehouseHealth || {
              totalQty: 0,
              readyQty: 0,
              repairQty: 0,
              healthPercent: 0,
            },
            rosterSubmission: data.rosterSubmission || {
              unitsWithSessions: 0,
              totalUnits: 0,
              percent: 0,
            },
          });
        }
      })
      .catch((err) => console.error('Failed to fetch executive analytics:', err))
      .finally(() => setIsLoadingAnalytics(false));
  }, [isLoadingPermissions, canViewExecutiveAnalytics]);

  // Permission Guard
  if (isLoadingPermissions) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4 animate-fadeIn">
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 mx-auto flex items-center justify-center border border-neutral-200 dark:border-neutral-700 shadow-xs">
          <RefreshCw className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
        </div>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-medium">
          {language === 'ar' ? 'جاري التحقق من الصلاحيات...' : 'Verifying leader permissions...'}
        </p>
      </div>
    );
  }

  if (!canViewTeamAnalytics) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <div className="w-12 h-12 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 mx-auto flex items-center justify-center border border-rose-200 dark:border-rose-800/60">
          <ShieldAlert className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          {language === 'ar' ? 'وصول مقيّد: لوحة التحليلات' : 'Restricted Access: Analytics Dashboard'}
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {language === 'ar'
            ? 'هذه الشاشة تتطلب صلاحية الاطلاع على التحليلات التنفيذية أو قيادة مرحلة كشفية.'
            : 'This dashboard requires permissions to inspect executive telemetry or manage a scout unit.'}
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 rounded-md bg-emerald-800 hover:bg-emerald-900 text-white font-medium text-xs transition-colors dark:bg-emerald-700 dark:hover:bg-emerald-600"
        >
          {language === 'ar' ? 'العودة إلى لوحة التحكم' : 'Return to Dashboard'}
        </Link>
      </div>
    );
  }

  // If the user is a team leader (not Super Admin and without full executive analytics), directly render their Team Attendance Analytics!
  if (!canViewExecutiveAnalytics) {
    return <TeamAttendanceAnalytics initialUnitId={effectiveUnitId} />;
  }

  if (isLoadingAnalytics) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-9 w-72 rounded-lg bg-neutral-200 dark:bg-neutral-800" />
        <div className="h-28 rounded-xl bg-neutral-200 dark:bg-neutral-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-80 rounded-2xl bg-neutral-200 dark:bg-neutral-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Segmented Tab Switcher */}
      <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-md w-fit border border-zinc-200 dark:border-zinc-700">
        <button
          onClick={() => setAdminTab('executive')}
          className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            adminTab === 'executive'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>{language === 'ar' ? 'التحليلات التنفيذية للفوج' : 'Executive Overview'}</span>
        </button>
        <button
          onClick={() => setAdminTab('team_attendance')}
          className={`px-3 py-1.5 rounded text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
            adminTab === 'team_attendance'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <CalendarCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>{language === 'ar' ? 'تحليلات حضور الفرق والطلائع' : 'Team Attendance Analytics'}</span>
        </button>
      </div>

      {adminTab === 'team_attendance' ? (
        <TeamAttendanceAnalytics initialUnitId={effectiveUnitId} />
      ) : (
        <>
          {/* Header Command Bar */}
          <div className="bg-white dark:bg-[#111827] px-5 py-4 rounded-xl border border-neutral-200 dark:border-neutral-800/80 flex items-center justify-between gap-4">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
              {t('analytics_title')}
            </h1>

            <Link
              href="/admin/audit-logs"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200/70 dark:bg-[#1E293B] dark:hover:bg-neutral-700/80 text-neutral-800 dark:text-neutral-200 font-semibold text-xs border border-neutral-200 dark:border-neutral-700 transition-colors shrink-0"
            >
              <span>{language === 'ar' ? 'سجل القادة' : 'Audit Logs'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          </div>

          {/* 4-Column Metric Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{language === 'ar' ? 'متوسط الحضور' : 'Overall Attendance'}</span>
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" strokeWidth={2} />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                {executiveTotals.overallAttendanceRate}%
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {language === 'ar'
                  ? `${executiveTotals.totalAttendanceRecords} سجل`
                  : `${executiveTotals.totalAttendanceRecords} records`}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{language === 'ar' ? 'إجمالي الفوج' : 'Total Strength'}</span>
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Users className="w-4 h-4" strokeWidth={2} />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                {executiveTotals.totalRegistered}
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {language === 'ar'
                  ? `${executiveTotals.totalMembers} كشاف • ${executiveTotals.totalUsers} قائد`
                  : `${executiveTotals.totalMembers} scouts • ${executiveTotals.totalUsers} leaders`}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{language === 'ar' ? 'جاهزية العهدة' : 'Warehouse Health'}</span>
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Package className="w-4 h-4" strokeWidth={2} />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                {executiveTotals.warehouseHealth.healthPercent}%
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {language === 'ar'
                  ? `${executiveTotals.warehouseHealth.readyQty} جاهز / ${executiveTotals.warehouseHealth.repairQty} صيانة`
                  : `${executiveTotals.warehouseHealth.readyQty} ready / ${executiveTotals.warehouseHealth.repairQty} repair`}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{language === 'ar' ? 'نشاط الوحدات' : 'Unit Activity'}</span>
                <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <CalendarCheck className="w-4 h-4" strokeWidth={2} />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                {executiveTotals.rosterSubmission.percent}%
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                {language === 'ar'
                  ? `${executiveTotals.rosterSubmission.unitsWithSessions} / ${executiveTotals.rosterSubmission.totalUnits} وحدات`
                  : `${executiveTotals.rosterSubmission.unitsWithSessions} / ${executiveTotals.rosterSubmission.totalUnits} units`}
              </div>
            </div>
          </div>

          {/* Main Grid: Unit Attendance Benchmarks & Inventory Utilization */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Attendance Rates by Unit (Span 2) */}
            <div className="lg:col-span-2 bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200/80 dark:border-neutral-800/80">
                <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-sky-500" strokeWidth={2} />
                  <span>{language === 'ar' ? 'الحضور حسب الوحدة' : 'Unit Attendance'}</span>
                </h2>
                <span className="text-xs font-mono text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-[#1E293B] px-2.5 py-1 rounded-full border border-neutral-200 dark:border-neutral-700/60">
                  {new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
                    month: 'long',
                    year: 'numeric',
                  }).format(new Date())}
                </span>
              </div>

              {/* Perfectly Centered Unit Rows */}
              <div className="space-y-2">
                {unitPerformance.map((u) => {
                  const isTop = u.status === 'top';
                  const isWarning = u.status === 'warning';

                  return (
                    <div
                      key={u.unitId}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors text-xs"
                    >
                      {/* Left: Unit Name, Count, and Badge */}
                      <div className="w-44 sm:w-56 shrink-0 flex items-center gap-2">
                        <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                          {language === 'ar' ? u.name_ar : u.name_en}
                        </span>
                        <span className="text-neutral-500 dark:text-neutral-400 font-mono tabular-nums text-[11px] shrink-0">
                          ({u.scouts})
                        </span>
                        {isTop && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium shrink-0">
                            <Award className="w-3 h-3" />
                            <span>{language === 'ar' ? 'متميز' : 'Top'}</span>
                          </span>
                        )}
                        {isWarning && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium shrink-0">
                            <AlertTriangle className="w-3 h-3" />
                            <span>{language === 'ar' ? 'متابعة' : 'Review'}</span>
                          </span>
                        )}
                      </div>

                      {/* Center: Horizontally Centered Progress Bar */}
                      <div className="flex-1 h-2 bg-neutral-100 dark:bg-[#1E293B] rounded-full overflow-hidden flex items-center">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isTop ? 'bg-emerald-600' : isWarning ? 'bg-rose-600' : 'bg-sky-600'
                          }`}
                          style={{ width: `${u.rate}%` }}
                        />
                      </div>

                      {/* Right: Percentage Value Centered with the Bar */}
                      <div className="w-14 text-end font-mono tabular-nums font-semibold text-neutral-900 dark:text-neutral-100 shrink-0 text-xs">
                        {u.rate}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Warehouse Inventory Pressure */}
            <div className="bg-white dark:bg-[#111827] p-5 rounded-xl border border-neutral-200 dark:border-neutral-800/80 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="pb-3 border-b border-neutral-200/80 dark:border-neutral-800/80">
                  <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-500" strokeWidth={2} />
                    <span>{language === 'ar' ? 'استهلاك العهدة' : 'Equipment Utilization'}</span>
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {categoryUtilization.map((cat, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-neutral-50 dark:bg-[#1E293B] flex items-center gap-3 text-xs"
                    >
                      <div className="w-36 sm:w-40 shrink-0 font-medium text-neutral-900 dark:text-neutral-100 truncate">
                        {cat.category}
                      </div>

                      <div className="flex-1 h-2 bg-neutral-200 dark:bg-[#0B0F17] rounded-full overflow-hidden flex items-center">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            cat.percent > 70 ? 'bg-rose-600' : cat.percent > 40 ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${cat.percent}%` }}
                        />
                      </div>

                      <div className="w-24 text-end font-mono tabular-nums text-neutral-600 dark:text-neutral-300 text-[11px] shrink-0">
                        {cat.booked}/{cat.total} ({cat.percent}%)
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {categoryUtilization.some((c) => c.percent >= 70) && (
                <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E293B] border border-neutral-200 dark:border-neutral-700/60 space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
                  <div className="font-medium text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-sky-500" />
                    <span>{language === 'ar' ? 'تنبيه ضغط العهدة' : 'High Utilization Alert'}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {categoryUtilization
                      .filter((c) => c.percent >= 70)
                      .map((c) => `${c.category} (${c.percent}%)`)
                      .join(' • ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
