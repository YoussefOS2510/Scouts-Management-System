'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useLanguage } from '../lib/LanguageContext';
import { useAuth } from '../lib/AuthContext';
import { INITIAL_UNITS } from '../lib/data';
import {
  Search,
  Plus,
  Folder,
  CalendarCheck,
  BarChart3,
  Users,
  Package,
  UploadCloud,
  ShieldCheck,
  History,
  Settings,
  Globe,
  Sun,
  Moon,
  LogOut,
  ChevronDown,
  Menu,
  X,
  CheckCircle2,
  ExternalLink,
  Sliders,
  FolderOpen,
  UserPlus,
  FileSpreadsheet,
  Compass,
  Sparkles,
  UserCheck,
  KeyRound,
  Scissors,
  Terminal,
} from 'lucide-react';
import { EditLeaderProfileModal } from './EditLeaderProfileModal';
import { ChangePasswordModal } from './ChangePasswordModal';

export function GoogleWorkspaceLayout({
  children,
  initialTheme = 'light',
}: {
  children: React.ReactNode;
  initialTheme?: 'light' | 'dark';
}) {
  const { language, toggleLanguage, t } = useLanguage();
  const {
    currentUser,
    currentMember,
    currentRole,
    currentUnit,
    isSuperAdmin,
    isScout,
    can,
    logout,
    accessibleUnits,
    members,
    isAuthReady,
  } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const [isMobileNewMenuOpen, setIsMobileNewMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEditSelfProfileOpen, setIsEditSelfProfileOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(initialTheme === 'dark');

  // One-time migration from localStorage if cookie is not yet set
  useEffect(() => {
    try {
      const hasCookie = document.cookie.split('; ').some((c) => c.startsWith('scouts_theme='));
      if (!hasCookie) {
        const savedTheme = localStorage.getItem('scouts_theme');
        if (savedTheme === 'light' || savedTheme === 'dark') {
          const dark = savedTheme === 'dark';
          setIsDarkMode(dark);
          document.documentElement.classList.toggle('dark', dark);
          document.cookie = `scouts_theme=${savedTheme}; path=/; max-age=31536000; SameSite=Lax`;
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Protect all routes: if user is not authenticated, redirect to /login
  useEffect(() => {
    if (isAuthReady && !currentUser && pathname !== '/login') {
      router.replace('/login');
    }
  }, [isAuthReady, currentUser, pathname, router]);

  const searchRef = useRef<HTMLDivElement>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
      if (newMenuRef.current && !newMenuRef.current.contains(event.target as Node)) {
        setIsNewMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDarkMode = () => {
    const nextMode = !isDarkMode;
    const nextTheme = nextMode ? 'dark' : 'light';
    setIsDarkMode(nextMode);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', nextMode);
      document.cookie = `scouts_theme=${nextTheme}; path=/; max-age=31536000; SameSite=Lax`;
      try {
        localStorage.setItem('scouts_theme', nextTheme);
      } catch {
        // ignore
      }
    }
  };

  // Permission checks for dynamic navigation
  const canAccessAttendance = !isScout && (isSuperAdmin || can('attendance.take') || can('attendance.edit_history') || can('attendance.export'));
  const canAccessAnalytics = !isScout && (isSuperAdmin || can('admin.analytics') || can('attendance.analytics'));
  const canAccessMembers = !isScout && (isSuperAdmin || can('members.view') || can('members.create_edit'));
  const canAccessInventory = !isScout && (isSuperAdmin || can('inventory.view') || can('inventory.book') || can('inventory.manage') || can('inventory.approve'));
  const canAccessHandicrafts = !isScout && (isSuperAdmin || can('handicrafts.view') || can('handicrafts.book') || can('handicrafts.manage') || can('handicrafts.approve'));
  const canAccessMedia = !isScout && (isSuperAdmin || can('media.upload') || can('media.view_all'));

  const canNewAttendance = !isScout && (isSuperAdmin || can('attendance.take'));
  const canNewMemberOrLeader = !isScout && (isSuperAdmin || can('members.create_edit') || can('users.manage_roles'));
  const canNewGear = !isScout && (isSuperAdmin || can('inventory.book'));
  const canNewHandicrafts = !isScout && (isSuperAdmin || can('handicrafts.book'));
  const canNewMedia = !isScout && (isSuperAdmin || can('media.upload'));
  const hasAnyNewAction = canNewAttendance || canNewMemberOrLeader || canNewGear || canNewHandicrafts || canNewMedia;

  // Clean scoped navigation items: leader console never includes 'Youth' portal in primary nav
  const navItems = isScout
    ? [
        {
          href: '/scout',
          label: language === 'ar' ? 'مساحتي' : 'Scout Space',
          icon: Compass,
          badge: currentMember?.member_code,
          colorClass: 'text-teal-600 dark:text-teal-400',
        },
        {
          href: '/media',
          label: language === 'ar' ? 'الصور والفيديوهات' : 'Media Archive',
          icon: UploadCloud,
          colorClass: 'text-purple-600 dark:text-purple-400',
        },
      ]
    : [
        {
          href: '/',
          label: language === 'ar' ? 'الفرق الكشفية' : 'Scout Units',
          icon: Folder,
          badge: isSuperAdmin ? '12' : String(accessibleUnits.length || 0),
          colorClass: 'text-sky-600 dark:text-sky-400',
        },
        ...(canAccessAnalytics
          ? [
              {
                href: '/admin/analytics',
                label: language === 'ar' ? 'إحصائيات الحضور' : 'Analytics',
                icon: BarChart3,
                colorClass: 'text-indigo-600 dark:text-indigo-400',
              },
            ]
          : []),
        ...(canAccessMembers
          ? [
              {
                href: '/members',
                label: language === 'ar' ? 'الأعضاء' : 'Members Directory',
                icon: Users,
                colorClass: 'text-emerald-600 dark:text-emerald-400',
              },
            ]
          : []),
        ...(canAccessInventory
          ? [
              {
                href: '/inventory',
                label: language === 'ar' ? 'العهدة' : 'Gear & Inventory',
                icon: Package,
                colorClass: 'text-amber-600 dark:text-amber-400',
              },
            ]
          : []),
        ...(canAccessHandicrafts
          ? [
              {
                href: '/handicrafts',
                label: language === 'ar' ? 'أشغال يدوية' : 'Handicrafts',
                icon: Scissors,
                colorClass: 'text-pink-600 dark:text-pink-400',
              },
            ]
          : []),
        ...(canAccessMedia
          ? [
              {
                href: '/media',
                label: language === 'ar' ? 'الصور والفيديوهات' : 'Media Library',
                icon: UploadCloud,
                colorClass: 'text-purple-600 dark:text-purple-400',
              },
            ]
          : []),
      ];

  if (!isScout && (isSuperAdmin || can('users.manage_roles'))) {
    navItems.push({
      href: '/admin/permissions',
      label: language === 'ar' ? 'الصلاحيات' : 'Permissions',
      icon: ShieldCheck,
      colorClass: 'text-rose-600 dark:text-rose-400',
    });
  }

  if (!isScout && (isSuperAdmin || can('admin.audit_logs'))) {
    navItems.push({
      href: '/admin/audit-logs',
      label: language === 'ar' ? 'سجل العمليات' : 'Audit Logs',
      icon: History,
      colorClass: 'text-amber-600 dark:text-amber-400',
    });
  }

  if (!isScout && (isSuperAdmin || can('admin.system_logs'))) {
    navItems.push({
      href: '/admin/system-logs',
      label: language === 'ar' ? 'سجلات النظام' : 'System Logs',
      icon: Terminal,
      colorClass: 'text-zinc-600 dark:text-zinc-400',
    });
  }

  // Core mobile bottom navigation items
  const bottomBarItems = isScout
    ? [
        {
          href: '/scout',
          label: language === 'ar' ? 'مساحتي' : 'My Space',
          icon: Compass,
        },
        {
          href: '/media',
          label: language === 'ar' ? 'الصور' : 'Media',
          icon: UploadCloud,
        },
      ]
    : [
        {
          href: '/',
          label: language === 'ar' ? 'الفرق' : 'Units',
          icon: Folder,
        },
        ...(canAccessAttendance
          ? [
              {
                href: '/events',
                label: language === 'ar' ? 'الأنشطة' : 'Events',
                icon: CalendarCheck,
              },
            ]
          : []),
        ...(canAccessMembers
          ? [
              {
                href: '/members',
                label: language === 'ar' ? 'الأعضاء' : 'Members',
                icon: Users,
              },
            ]
          : []),
        ...(canAccessInventory
          ? [
              {
                href: '/inventory',
                label: language === 'ar' ? 'العهدة' : 'Gear',
                icon: Package,
              },
            ]
          : []),
      ];

  // Quick instant search filtering across units, members, and inventory
  const searchResults = searchQuery.trim().length > 1 ? {
    units: INITIAL_UNITS.filter(u => 
      u.name_ar.includes(searchQuery) || 
      u.name_en.toLowerCase().includes(searchQuery.toLowerCase()) || 
      u.code.toLowerCase().includes(searchQuery.toLowerCase())
    ).slice(0, 3),
    members: members.filter(m => 
      m.full_name_ar.includes(searchQuery) || 
      (m.full_name_en && m.full_name_en.toLowerCase().includes(searchQuery.toLowerCase())) || 
      m.member_code.toLowerCase().includes(searchQuery.toLowerCase())
    ).slice(0, 3),
    equipment: [] as any[],
  } : null;

  // 1. Loading state while verifying auth session
  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFD] dark:bg-[#0B0F17] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shadow-md border border-neutral-200 dark:border-neutral-800">
            <img src="/smsr-logo.jpg" alt="SMSR Logo" className="w-full h-full object-contain rounded-xl" />
          </div>
          <div className="animate-spin rounded-full h-6 w-6 border-2 border-sky-600 border-t-transparent"></div>
        </div>
      </div>
    );
  }

  // 2. Standalone clean layout for the /login page
  if (pathname === '/login') {
    return (
      <div className="min-h-screen flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
        {children}
      </div>
    );
  }

  // 3. If unauthenticated on a protected page, show loading while redirecting to /login
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFD] dark:bg-[#0B0F17] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shadow-md border border-neutral-200 dark:border-neutral-800">
            <img src="/smsr-logo.jpg" alt="SMSR Logo" className="w-full h-full object-contain rounded-xl" />
          </div>
          <div className="animate-spin rounded-full h-6 w-6 border-2 border-sky-600 border-t-transparent"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col text-[#0F172A] dark:text-[#F1F5F9] font-sans antialiased print:min-h-0 print:block print:bg-white print:text-black">
      {/* 1. TOP APP BAR (SaaS Standard Header) */}
      <header className="h-16 shrink-0 bg-gradient-to-b from-white via-white to-sky-50/60 dark:from-[#111827]/95 dark:via-[#111827]/95 dark:to-[#111827]/95 backdrop-blur-md shadow-[0_1px_2px_rgba(15,23,42,0.05)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 z-40 border-b border-sky-200/70 dark:border-neutral-800/60 sticky top-0 print:hidden">
        <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-sky-600 via-emerald-500 to-amber-500" />
        {isMobileSearchOpen ? (
          /* Mobile Search Bar Overlay (Active) */
          <div className="flex-1 flex items-center gap-2 px-1">
            <Search className="w-4 h-4 text-sky-500 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === 'ar' ? 'ابحث عن كشاف أو فريق...' : 'Search scouts & units...'}
              className="flex-1 bg-neutral-100 dark:bg-[#0B0F17] rounded-xl px-3 py-2 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
              dir="auto"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label={language === 'ar' ? 'مسح البحث' : 'Clear search'}
                className="p-1 rounded-md text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => {
                setIsMobileSearchOpen(false);
                setSearchQuery('');
              }}
              className="p-2 rounded-xl text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-semibold shrink-0 cursor-pointer"
            >
              {language === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        ) : (
          <>
            {/* Leading: Hamburger + Brand / Logo */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                aria-label={language === 'ar' ? 'القائمة الرئيسية' : 'Main Menu'}
                className="hidden md:flex p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
                title={language === 'ar' ? 'القائمة الرئيسية' : 'Main Menu'}
              >
                <Menu className="w-5 h-5" />
              </button>
              
              <button
                onClick={() => setIsMobileSidebarOpen(true)}
                aria-label={language === 'ar' ? 'القائمة' : 'Menu'}
                className="md:hidden p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 transition-colors cursor-pointer"
                title={language === 'ar' ? 'القائمة' : 'Menu'}
              >
                <Menu className="w-5 h-5" />
              </button>

              <Link href="/" className="flex items-center gap-2 sm:gap-3 group cursor-pointer select-none min-w-0">
                {/* SMSR Official Logo */}
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-white p-0.5 border border-neutral-200 dark:border-neutral-700/80 shadow-xs group-hover:scale-105 transition-transform shrink-0 flex items-center justify-center">
                  <img
                    src="/smsr-logo.jpg"
                    alt="SMSR Logo"
                    className="w-full h-full object-contain rounded-lg"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-base font-extrabold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5 leading-tight tracking-tight">
                    <span>SMSR</span>
                    <span className="text-[10px] font-mono font-medium px-1.5 py-0.2 rounded-md bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-500/20">
                      {isScout ? 'Scout' : 'Leader'}
                    </span>
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-neutral-500 dark:text-neutral-400 font-medium leading-tight truncate max-w-[100px] xs:max-w-[140px] sm:max-w-none">
                    {language === 'ar' ? 'كشافة الرحاب' : 'St. Mary Scouts'}
                  </div>
                </div>
              </Link>
            </div>

            {/* Center: Central Search Bar (Desktop) */}
            <div ref={searchRef} className="flex-1 max-w-2xl relative mx-2 hidden sm:block">
              <div className={`flex items-center gap-3 bg-sky-50/75 dark:bg-[#0B0F17] hover:bg-sky-100/70 dark:hover:bg-[#161F30] rounded-xl h-10 px-3.5 transition-all border ${
                isSearchFocused
                  ? 'border-sky-500/60 ring-1 ring-sky-500/40 bg-white dark:bg-[#111827]'
                  : 'border-sky-200/70 dark:border-neutral-800/80'
              }`}>
                <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  placeholder={language === 'ar' ? 'ابحث عن كشاف أو فريق...' : 'Search scouts & units...'}
                  className="w-full bg-transparent border-none text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-0"
                  dir="auto"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    aria-label={language === 'ar' ? 'مسح البحث' : 'Clear search'}
                    className="p-1 rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Instant Search Results Dropdown (Desktop) */}
              {isSearchFocused && searchResults && (
                <div className="absolute top-12 start-0 end-0 bg-white dark:bg-[#111827] rounded-xl shadow-2xl border border-neutral-200 dark:border-neutral-800/90 p-3 z-50 space-y-3 mt-1 max-h-96 overflow-y-auto">
                  {searchResults.units.length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-400 px-2 py-1">
                        {language === 'ar' ? 'الفرق الكشفية' : 'Units'}
                      </div>
                      {searchResults.units.map((u) => (
                        <Link
                          key={u.id}
                          href={`/units/${u.id}`}
                          onClick={() => {
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1E293B] text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors"
                        >
                          <Folder className="w-4 h-4 text-sky-500" />
                          <span dir="auto">{language === 'ar' ? u.name_ar : u.name_en}</span>
                          <span className="text-[10px] font-mono text-neutral-400 ms-auto">{u.code}</span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {searchResults.members.length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-400 px-2 py-1">
                        {language === 'ar' ? 'الأعضاء والكشافون' : 'Members'}
                      </div>
                      {searchResults.members.map((m) => (
                        <Link
                          key={m.id}
                          href="/members"
                          onClick={() => {
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1E293B] text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors"
                        >
                          <Users className="w-4 h-4 text-emerald-500" />
                          <span dir="auto">{language === 'ar' ? m.full_name_ar : (m.full_name_en || m.full_name_ar)}</span>
                          <span className="text-[10px] font-mono text-neutral-400 ms-auto">{m.member_code}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Instant Search Results Dropdown (Mobile Overlay) */}
            {isMobileSearchOpen && searchResults && (
              <div className="sm:hidden fixed top-16 inset-x-2 bg-white dark:bg-[#111827] rounded-2xl shadow-2xl border border-neutral-200 dark:border-neutral-800/90 p-3 z-50 space-y-3 max-h-[75vh] overflow-y-auto animate-fadeIn">
                {searchResults.units.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 px-2 py-1">
                      {language === 'ar' ? 'الفرق الكشفية' : 'Units'}
                    </div>
                    {searchResults.units.map((u) => (
                      <Link
                        key={u.id}
                        href={`/units/${u.id}`}
                        onClick={() => {
                          setIsMobileSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1E293B] text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors"
                      >
                        <Folder className="w-4 h-4 text-sky-500" />
                        <span dir="auto">{language === 'ar' ? u.name_ar : u.name_en}</span>
                        <span className="text-[10px] font-mono text-neutral-400 ms-auto">{u.code}</span>
                      </Link>
                    ))}
                  </div>
                )}

                {searchResults.members.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 px-2 py-1">
                      {language === 'ar' ? 'الأعضاء والكشافون' : 'Members'}
                    </div>
                    {searchResults.members.map((m) => (
                      <Link
                        key={m.id}
                        href="/members"
                        onClick={() => {
                          setIsMobileSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-[#1E293B] text-xs font-medium text-neutral-800 dark:text-neutral-200 transition-colors"
                      >
                        <Users className="w-4 h-4 text-emerald-500" />
                        <span dir="auto">{language === 'ar' ? m.full_name_ar : (m.full_name_en || m.full_name_ar)}</span>
                        <span className="text-[10px] font-mono text-neutral-400 ms-auto">{m.member_code}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Trailing: Mobile Search Button, Settings, Theme, Lang, Avatar & Role Switcher */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Mobile Search Icon Trigger */}
              <button
                onClick={() => setIsMobileSearchOpen(true)}
                className="sm:hidden p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 transition-colors cursor-pointer"
                title={language === 'ar' ? 'بحث' : 'Search'}
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Language Switch */}
              <button
                onClick={toggleLanguage}
                className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                title={language === 'ar' ? 'Switch to English' : 'التحويل للعربية'}
              >
                <Globe className="w-4 h-4" />
                <span className="hidden sm:inline font-mono text-xs">{language === 'ar' ? 'EN' : 'عربي'}</span>
              </button>

              {/* Dark Mode */}
              <button
                onClick={toggleDarkMode}
                className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
                title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
              >
                {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Settings Modal Trigger (Desktop/Tablet) */}
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="hidden sm:flex p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors cursor-pointer"
                title={language === 'ar' ? 'الإعدادات' : 'Workspace Settings'}
              >
                <Settings className="w-4 h-4" />
              </button>

              {/* User Profile Avatar with Integrated Role / Persona Switcher */}
              <div ref={userMenuRef} className="relative ms-0.5 sm:ms-1">
                <button
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center gap-1.5 p-1 sm:ps-2 sm:pe-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800/70 transition-colors cursor-pointer border border-transparent hover:border-neutral-200 dark:hover:border-neutral-700/60"
                >
                  <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                    {currentUser?.full_name?.charAt(0) || <Users className="w-4 h-4" />}
                  </div>
                  <div className="hidden lg:block text-start leading-tight">
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate max-w-[120px]" dir="auto">
                      {currentUser ? currentUser.full_name.split(' (')[0] : (language === 'ar' ? 'تسجيل الدخول' : 'Sign in')}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate max-w-[120px]" dir="auto">
                      {currentUser ? (isScout ? (currentMember?.member_code || 'Scout') : (currentRole?.name || 'Leader')) : (language === 'ar' ? 'غير مسجل' : 'Guest')}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-neutral-400 hidden sm:block" />
                </button>

                {/* User Dropdown with Role / Persona Switcher */}
                {isUserMenuOpen && (
                  <div className="absolute end-0 top-12 w-[calc(100vw-1.5rem)] max-w-sm sm:w-80 bg-white dark:bg-[#111827] rounded-2xl shadow-2xl border border-neutral-200 dark:border-neutral-800/90 p-3 z-50 animate-fadeIn space-y-3 max-h-[80vh] overflow-y-auto">
                    {/* User Identity Header */}
                    {currentUser ? (
                      <div className="p-2 rounded-xl bg-neutral-50 dark:bg-[#0B0F17] border border-neutral-200/60 dark:border-neutral-800/60">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-sky-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                            {currentUser.full_name.charAt(0)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate" dir="auto">
                              {currentUser.full_name}
                            </div>
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate font-mono">
                              {currentUser.email}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-500/20 font-mono">
                            {isScout ? (language === 'ar' ? 'حساب كشاف' : 'Scout Persona') : (currentRole?.description ? currentRole.description.split(' - ')[0] : 'Leader')}
                          </span>
                          {isScout && currentMember && (
                            <span className="text-[10px] font-mono text-neutral-400">
                              {currentMember.member_code}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#0B0F17] border border-neutral-200/60 dark:border-neutral-800/60 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                            {language === 'ar' ? 'غير مسجل دخول' : 'Not Signed In'}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {language === 'ar' ? 'اعمل تسجيل دخول' : 'Please sign in'}
                          </div>
                        </div>
                        <Link
                          href="/login"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors"
                        >
                          {language === 'ar' ? 'دخول' : 'Sign in'}
                        </Link>
                      </div>
                    )}

                <div className="border-t border-neutral-200/80 dark:border-neutral-800/80 pt-2 space-y-1">
                    {currentUser && !isScout && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            setIsEditSelfProfileOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors text-start cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'تعديل بياناتي' : 'Edit My Profile'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            setIsChangePasswordOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors text-start cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'تغيير كلمة السر' : 'Change Password'}</span>
                        </button>
                      </>
                    )}

                    <Link
                      href="/login"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-[#1E293B] hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{currentUser ? (language === 'ar' ? 'تغيير الحساب...' : 'Sign in as another user...') : (language === 'ar' ? 'صفحة الدخول' : 'Go to login page')}</span>
                    </Link>

                    {currentUser && (
                      <button
                        onClick={() => {
                          logout();
                          setIsUserMenuOpen(false);
                          router.push('/login');
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors text-start cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{language === 'ar' ? 'خروج' : 'Sign out'}</span>
                      </button>
                    )}
                </div>
              </div>
            )}
          </div>
        </div>
        </>
      )}
      </header>

      {/* 2. BODY WORKSPACE (Collapsible Drawer + Main Canvas) */}
      <div className="flex-1 flex overflow-hidden print:block print:overflow-visible">
        {/* Navigation Drawer (Sidebar) */}
        <aside
          className={`${
            isSidebarOpen ? 'w-64' : 'w-20'
          } hidden md:flex flex-col shrink-0 bg-gradient-to-b from-[#EDF4FC] to-[#E2ECF8] dark:from-[#111827]/95 dark:to-[#0F172A]/95 backdrop-blur-md p-3 transition-all duration-200 border-e border-sky-200/80 dark:border-neutral-800/60 select-none print:hidden`}
        >
          {/* New Action Button (Only visible if the leader has permission for at least one action) */}
          {hasAnyNewAction && (
            <div ref={newMenuRef} className="relative mb-3">
              <button
                onClick={() => setIsNewMenuOpen(!isNewMenuOpen)}
                className={`bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 active:from-sky-700 active:to-blue-700 text-white rounded-xl ${
                  isSidebarOpen ? 'px-4 py-2.5 gap-2.5 w-full justify-start' : 'w-10 h-10 justify-center mx-auto'
                } font-medium flex items-center transition-all cursor-pointer shadow-md shadow-sky-600/20`}
                title={language === 'ar' ? 'جديد' : 'New Action'}
              >
                <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                {isSidebarOpen && (
                  <span className="text-xs font-semibold tracking-wide">
                    {language === 'ar' ? 'جديد' : 'New Action'}
                  </span>
                )}
              </button>

              {/* "New" Dropdown Menu */}
              {isNewMenuOpen && (
                <div className="absolute top-12 start-0 w-60 bg-white dark:bg-[#111827] rounded-xl shadow-2xl border border-neutral-200 dark:border-neutral-800/90 py-1.5 z-50 animate-fadeIn">
                  {canNewAttendance && (
                    <Link
                      href="/events"
                      onClick={() => setIsNewMenuOpen(false)}
                      className="flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <CalendarCheck className="w-4 h-4 text-emerald-500" />
                      <span>{language === 'ar' ? 'الأنشطة والحضور' : 'Events & Attendance'}</span>
                    </Link>
                  )}
                  {canNewMemberOrLeader && (
                    <Link
                      href="/members"
                      onClick={() => setIsNewMenuOpen(false)}
                      className="flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <UserPlus className="w-4 h-4 text-sky-500" />
                      <span>{language === 'ar' ? 'إضافة كشاف أو قائد' : 'New Scout or Leader'}</span>
                    </Link>
                  )}
                  {canNewGear && (
                    <Link
                      href="/inventory"
                      onClick={() => setIsNewMenuOpen(false)}
                      className="flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <Package className="w-4 h-4 text-amber-500" />
                      <span>{language === 'ar' ? 'حجز عهدة' : 'New Gear Reservation'}</span>
                    </Link>
                  )}
                  {canNewHandicrafts && (
                    <Link
                      href="/handicrafts"
                      onClick={() => setIsNewMenuOpen(false)}
                      className="flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors"
                    >
                      <Scissors className="w-4 h-4 text-pink-500" />
                      <span>{language === 'ar' ? 'حجز أشغال يدوية' : 'Handicrafts Request'}</span>
                    </Link>
                  )}
                  {canNewMedia && (
                    <>
                      {(canNewAttendance || canNewMemberOrLeader || canNewGear) && (
                        <div className="my-1 border-t border-neutral-200/80 dark:border-neutral-800/80" />
                      )}
                      <Link
                        href="/media"
                        onClick={() => setIsNewMenuOpen(false)}
                        className="flex items-center gap-3 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors"
                      >
                        <UploadCloud className="w-4 h-4 text-purple-500" />
                        <span>{language === 'ar' ? 'رفع صور وفيديوهات' : 'Upload Media to Drive'}</span>
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Navigation Items (Crisp modern active states) */}
          <nav className="flex-1 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || (item.href === '/' && pathname.startsWith('/units')) || (item.href === '/events' && pathname.startsWith('/attendance'));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold shadow-sm ring-1 ring-sky-200/90 dark:ring-sky-500/25 border-s-[3px] border-sky-600 dark:border-sky-400'
                      : 'text-slate-700 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-white/70 dark:hover:bg-[#1E293B]/60 border-s-[3px] border-transparent'
                  }`}
                  title={!isSidebarOpen ? item.label : undefined}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${item.colorClass}`} />
                  {isSidebarOpen && (
                    <span className="truncate flex-1 text-start">
                      {item.label}
                    </span>
                  )}
                  {isSidebarOpen && item.badge && (
                    <span className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md border ${
                      isActive
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white/80 dark:bg-[#1E293B] text-sky-700 dark:text-neutral-400 border-sky-200/80 dark:border-neutral-800/60'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Slide-over Drawer */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex print:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#EDF4FC] to-[#E2ECF8] dark:from-[#111827] dark:to-[#0F172A] h-full p-4 flex flex-col z-10 shadow-2xl border-e border-sky-200/80 dark:border-neutral-800/80 overflow-y-auto animate-in slide-in-from-start duration-200">
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800/80 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg overflow-hidden bg-white p-0.5 border border-neutral-200 dark:border-neutral-700 shrink-0">
                    <img
                      src="/smsr-logo.jpg"
                      alt="SMSR Logo"
                      className="w-full h-full object-contain rounded"
                    />
                  </div>
                  <div>
                    <div className="font-extrabold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <span>SMSR</span>
                      <span className="text-[9px] font-mono font-medium px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-600 dark:bg-sky-400/15 dark:text-sky-300 border border-sky-500/20">
                        {isScout ? 'Scout' : 'Leader'}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate max-w-[150px]">
                      {language === 'ar' ? 'كشافة السيدة العذراء بالرحاب' : 'St. Mary Scouts Rehab'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Active User Card in Mobile Drawer */}
              {currentUser && (
                <div className="mt-3 p-2.5 rounded-xl bg-neutral-50 dark:bg-[#0B0F17] border border-neutral-200/60 dark:border-neutral-800/60 shrink-0">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {currentUser.full_name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate" dir="auto">
                        {currentUser.full_name}
                      </div>
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate font-mono">
                        {isScout ? (currentMember?.member_code || 'Scout') : (currentRole?.name || 'Leader')}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* "+ New Action" Menu for Mobile */}
              {hasAnyNewAction && (
                <div className="mt-3 shrink-0">
                  <button
                    onClick={() => setIsMobileNewMenuOpen(!isMobileNewMenuOpen)}
                    className="w-full bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 active:from-sky-700 active:to-blue-700 text-white rounded-xl px-3 py-2.5 flex items-center justify-between text-xs font-semibold shadow-md shadow-sky-600/20 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Plus className="w-4 h-4" strokeWidth={2.5} />
                      <span>{language === 'ar' ? 'جديد' : 'New Action'}</span>
                    </div>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMobileNewMenuOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isMobileNewMenuOpen && (
                    <div className="mt-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 space-y-0.5 animate-fadeIn">
                      {canNewAttendance && (
                        <Link
                          href="/events"
                          onClick={() => {
                            setIsMobileNewMenuOpen(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                        >
                          <CalendarCheck className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{language === 'ar' ? 'الأنشطة والحضور' : 'Events & Attendance'}</span>
                        </Link>
                      )}
                      {canNewMemberOrLeader && (
                        <Link
                          href="/members"
                          onClick={() => {
                            setIsMobileNewMenuOpen(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-sky-500" />
                          <span>{language === 'ar' ? 'إضافة كشاف أو قائد' : 'New Scout or Leader'}</span>
                        </Link>
                      )}
                      {canNewGear && (
                        <Link
                          href="/inventory"
                          onClick={() => {
                            setIsMobileNewMenuOpen(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                        >
                          <Package className="w-3.5 h-3.5 text-amber-500" />
                          <span>{language === 'ar' ? 'حجز عهدة' : 'New Gear Reservation'}</span>
                        </Link>
                      )}
                      {canNewHandicrafts && (
                        <Link
                          href="/handicrafts"
                          onClick={() => {
                            setIsMobileNewMenuOpen(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                        >
                          <Scissors className="w-3.5 h-3.5 text-pink-500" />
                          <span>{language === 'ar' ? 'حجز أشغال يدوية' : 'Handicrafts Request'}</span>
                        </Link>
                      )}
                      {canNewMedia && (
                        <Link
                          href="/media"
                          onClick={() => {
                            setIsMobileNewMenuOpen(false);
                            setIsMobileSidebarOpen(false);
                          }}
                          className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-[#1E293B] rounded-lg transition-colors"
                        >
                          <UploadCloud className="w-3.5 h-3.5 text-purple-500" />
                          <span>{language === 'ar' ? 'رفع صور وفيديوهات' : 'Upload Media to Drive'}</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Mobile Drawer Navigation List */}
              <nav className="mt-3 flex-1 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href || (item.href === '/' && pathname.startsWith('/units')) || (item.href === '/events' && pathname.startsWith('/attendance'));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsMobileSidebarOpen(false)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-white dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold shadow-sm ring-1 ring-sky-200/90 dark:ring-sky-500/25 border-s-[3px] border-sky-600 dark:border-sky-400'
                          : 'text-slate-700 dark:text-neutral-300 hover:bg-white/70 dark:hover:bg-[#1E293B] border-s-[3px] border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`w-4 h-4 ${item.colorClass}`} />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md border ${
                          isActive
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white/80 dark:bg-[#1E293B] text-sky-700 dark:text-neutral-400 border-sky-200/80 dark:border-neutral-800/60'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Bottom Quick Tools in Drawer */}
              <div className="pt-3 border-t border-neutral-200/80 dark:border-neutral-800/60 space-y-2 shrink-0">
                {currentUser && !isScout && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileSidebarOpen(false);
                        setIsEditSelfProfileOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>{language === 'ar' ? 'تعديل بياناتي' : 'Edit My Profile'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileSidebarOpen(false);
                        setIsChangePasswordOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{language === 'ar' ? 'تغيير كلمة السر' : 'Change Password'}</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => {
                    setIsMobileSidebarOpen(false);
                    setIsSettingsOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-sky-500" />
                  <span>{language === 'ar' ? 'الإعدادات' : 'Workspace Settings'}</span>
                </button>

                {currentUser && (
                  <button
                    onClick={() => {
                      logout();
                      setIsMobileSidebarOpen(false);
                      router.push('/login');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? 'خروج' : 'Sign out'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. MAIN CANVAS */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-6 lg:p-8 pb-24 md:pb-8 print:p-0 print:m-0 print:bg-white print:overflow-visible">
          <div className="max-w-7xl mx-auto w-full print:max-w-none print:p-0 print:m-0">
            {children}
          </div>
        </main>
      </div>

      {/* 4. MOBILE BOTTOM APP BAR (Native iOS / Android experience) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-t border-neutral-200/80 dark:border-neutral-800/80 z-40 px-1.5 py-1 pb-safe flex items-center justify-around gap-0.5 select-none print:hidden">
        {bottomBarItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href === '/' && pathname.startsWith('/units')) || (item.href === '/events' && pathname.startsWith('/attendance'));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'text-sky-600 dark:text-sky-400 font-bold bg-sky-50 dark:bg-sky-500/15'
                  : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
              </div>
              <span className="text-[10px] mt-1 leading-none truncate max-w-[60px] text-center">
                {item.label}
              </span>
            </Link>
          );
        })}

        {/* Menu Toggle in Bottom Bar */}
        <button
          onClick={() => setIsMobileSidebarOpen(true)}
          className={`flex-1 min-h-[48px] flex flex-col items-center justify-center py-1 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
            isMobileSidebarOpen
              ? 'text-sky-600 dark:text-sky-400 font-bold bg-sky-50 dark:bg-sky-500/15'
              : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
          }`}
          title={language === 'ar' ? 'المزيد' : 'More'}
        >
          <Menu className="w-5 h-5 stroke-2" />
          <span className="text-[10px] mt-1 leading-none">{language === 'ar' ? 'المزيد' : 'More'}</span>
        </button>
      </nav>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111827] rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-neutral-200 dark:border-neutral-800/80 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200/80 dark:border-neutral-800/80 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-500" />
                <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  {language === 'ar' ? 'الإعدادات' : 'Workspace Settings'}
                </h3>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E293B] border border-neutral-200/60 dark:border-neutral-700/50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {language === 'ar' ? 'مزامنة جوجل درايف' : 'Google Drive Sync'}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    {language === 'ar' ? 'جوجل درايف شغال ومتصل' : 'Scout Cloud Storage connected'}
                  </div>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E293B] border border-neutral-200/60 dark:border-neutral-700/50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {language === 'ar' ? 'اللغة' : 'Language'}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    {language === 'ar' ? 'عربي' : 'English (LTR)'}
                  </div>
                </div>
                <button
                  onClick={toggleLanguage}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer"
                >
                  {language === 'ar' ? 'Switch to EN' : 'التحويل للعربية'}
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#1E293B] border border-neutral-200/60 dark:border-neutral-700/50 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    {language === 'ar' ? 'الشكل' : 'Theme Mode'}
                  </div>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400">
                    {isDarkMode ? 'Dark Mode (Linear/Vercel standard)' : 'Light Mode'}
                  </div>
                </div>
                <button
                  onClick={toggleDarkMode}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 transition-colors cursor-pointer"
                >
                  {isDarkMode ? 'Light' : 'Dark'}
                </button>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-2 rounded-xl bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-900 dark:text-neutral-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Own Leader Profile Modal */}
      {isEditSelfProfileOpen && currentUser && !isScout && (
        <EditLeaderProfileModal
          leader={currentUser}
          onClose={() => setIsEditSelfProfileOpen(false)}
        />
      )}

      {/* Forced or Voluntary Leader Change Password Modal */}
      <ChangePasswordModal
        isOpen={Boolean(currentUser && !isScout && currentUser.must_change_password) || isChangePasswordOpen}
        isForced={Boolean(currentUser && !isScout && currentUser.must_change_password)}
        onClose={() => setIsChangePasswordOpen(false)}
      />
    </div>
  );
}
