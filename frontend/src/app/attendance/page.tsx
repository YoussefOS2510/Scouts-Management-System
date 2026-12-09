'use client';

import React, { useState, useMemo, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useLanguage } from '../../lib/LanguageContext';
import { useAuth } from '../../lib/AuthContext';
import { useToast } from '../../lib/ToastContext';
import { INITIAL_UNITS } from '../../lib/data';
import { getSubdivisionTerms } from '@/lib/scout-terms';
import { AttendanceStatus, AttendanceSession } from '../../lib/types';
import {
  CalendarCheck,
  CheckCircle2,
  XCircle,
  Clock,
  HelpCircle,
  Users,
  Save,
  FileSpreadsheet,
  Check,
  Lock,
  RotateCcw,
  BarChart3,
  Search,
  LayoutGrid,
  List,
  ChevronRight,
  Folder,
  ShieldAlert,
  RefreshCw,
  Plus,
  Calendar,
  CalendarPlus,
  MapPin,
  Tag,
  Trash2,
  Pencil,
  X,
  Sparkles,
  Info,
  ArrowRight,
  ArrowLeft,
  Camera,
  Upload,
  KeyRound,
  Image as ImageIcon,
  ScanLine,
  AlertCircle,
} from 'lucide-react';
import dynamic from 'next/dynamic';
const TeamAttendanceAnalytics = dynamic(
  () => import('../../components/TeamAttendanceAnalytics').then((m) => m.TeamAttendanceAnalytics),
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

interface ScannedTamamImage {
  id: string;
  fileName: string;
  previewUrl: string;
  mimeType: string;
  base64Data: string;
}

interface ScannedScoutResult {
  memberId: string;
  full_name_ar: string;
  patrol_name_ar: string;
  patrol_role?: string;
  status: AttendanceStatus;
  notes: string;
  scannedNameAr?: string;
  confidence: 'high' | 'medium' | 'low';
}

interface TamamScanResponse {
  patrolsDetected: string[];
  results: ScannedScoutResult[];
  unmatchedRows: {
    scannedNameAr: string;
    patrolNameAr?: string;
    status: string;
    notes?: string;
  }[];
  summary: {
    imagesScanned: number;
    totalMatched: number;
    presentCount: number;
    absentCount: number;
    excusedCount: number;
    lateCount: number;
    unmatchedCount?: number;
  };
  modelUsed?: string;
}

/**
 * Resize and compress a photo of a Tamam sheet client-side before sending to Gemini,
 * keeping text crisp (max 1600px) while avoiding oversized request payloads when scanning many patrols.
 */
async function compressImageFile(file: File): Promise<{
  mimeType: string;
  base64Data: string;
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read file ${file.name}`));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new window.Image();
      img.onerror = () => {
        // Fallback: use raw base64 if browser cannot decode image onto canvas
        const idx = dataUrl.indexOf('base64,');
        resolve({
          mimeType: file.type || 'image/jpeg',
          base64Data: idx !== -1 ? dataUrl.slice(idx + 7) : dataUrl,
          previewUrl: dataUrl,
        });
      };
      img.onload = () => {
        const maxDim = 1600;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const idx = dataUrl.indexOf('base64,');
          resolve({
            mimeType: file.type || 'image/jpeg',
            base64Data: idx !== -1 ? dataUrl.slice(idx + 7) : dataUrl,
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.85);
        const idx = compressedUrl.indexOf('base64,');
        resolve({
          mimeType: 'image/jpeg',
          base64Data: idx !== -1 ? compressedUrl.slice(idx + 7) : compressedUrl,
          previewUrl: compressedUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const EVENT_PRESETS = [
  { ar: 'اجتماع كشفي أسبوعي', en: 'Weekly Scout Meeting', type: 'meeting' },
  { ar: 'مخيم تدريبي كشفي', en: 'Scout Training Camp', type: 'camp' },
  { ar: 'رحلة خلوية واستكشاف', en: 'Scout Hike & Exploration', type: 'trip' },
  { ar: 'يوم روحي وخدمة', en: 'Spiritual Day & Service', type: 'service' },
  { ar: 'مسابقة ودوري رياضي', en: 'Sports Tournament & Games', type: 'competition' },
  { ar: 'حفل قبول ووعد كشفي', en: 'Promise & Investiture Ceremony', type: 'celebration' },
];

function AttendancePageContent() {
  const { language, t } = useLanguage();
  const { toast, confirm } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const querySessionId = searchParams.get('sessionId');
  const queryUnitId = searchParams.get('unitId') || searchParams.get('unit');
  const queryScanTamam = searchParams.get('scanTamam');

  const {
    currentUser,
    currentRole,
    isSuperAdmin,
    can,
    logAction,
    accessibleUnits,
    members,
    patrols,
    isLoadingPermissions,
  } = useAuth();

  // Role permissions
  const canViewAllUnits = isSuperAdmin || currentRole?.name === 'group_leader';

  const canAccessAttendance =
    isSuperAdmin ||
    can('attendance.take') ||
    can('attendance.edit_history') ||
    can('attendance.export') ||
    can('attendance.analytics');

  // Tab view: 'roster' (take attendance) or 'analytics' (team attendance analytics)
  const [activeView, setActiveView] = useState<'roster' | 'analytics'>('roster');

  // Roster layout: 'list' (Drive Table Rows) vs 'grid' (Tactile Patrol Cards)
  const [rosterViewMode, setRosterViewMode] = useState<'list' | 'grid'>('list');

  // Unit scoping: prioritize queryUnitId if provided and accessible
  const defaultUnit = queryUnitId
    ? Number(queryUnitId)
    : accessibleUnits.length > 0
    ? accessibleUnits[0].id
    : 5;
  const [selectedUnitId, setSelectedUnitId] = useState<number>(defaultUnit);

  const canTakeAttendance = isSuperAdmin || can('attendance.take', selectedUnitId);

  // Sync unit when queryUnitId changes
  useEffect(() => {
    if (queryUnitId) {
      const parsed = Number(queryUnitId);
      if (!isNaN(parsed) && parsed !== selectedUnitId) {
        setSelectedUnitId(parsed);
      }
    }
  }, [queryUnitId, selectedUnitId]);

  // Sync unit when accessibleUnits switch
  useEffect(() => {
    if (accessibleUnits.length > 0 && !accessibleUnits.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(accessibleUnits[0].id);
    }
  }, [accessibleUnits, selectedUnitId]);

  // Events & Active Session State
  const [events, setEvents] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(querySessionId || null);
  const [isLoadingEvents, setIsLoadingEvents] = useState<boolean>(true);

  // Attendance records state: { [memberId]: { status?: AttendanceStatus, notes: string } }
  const [records, setRecords] = useState<Record<string, { status?: AttendanceStatus; notes: string }>>({});
  const [saveNotification, setSaveNotification] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveSeqRef = useRef<number>(0);

  // Modal States
  const [isNewEventModalOpen, setIsNewEventModalOpen] = useState<boolean>(false);
  const [isEditEventModalOpen, setIsEditEventModalOpen] = useState<boolean>(false);
  const [isDeletingEvent, setIsDeletingEvent] = useState<boolean>(false);

  // AI Tamam Scanner State
  const [isScanModalOpen, setIsScanModalOpen] = useState<boolean>(false);

  // Escape-to-close open modals
  useEffect(() => {
    if (!isNewEventModalOpen && !isEditEventModalOpen && !isScanModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNewEventModalOpen(false);
        setIsEditEventModalOpen(false);
        setIsScanModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewEventModalOpen, isEditEventModalOpen, isScanModalOpen]);
  const [scanImages, setScanImages] = useState<ScannedTamamImage[]>([]);
  const [isScanningTamam, setIsScanningTamam] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [hasServerGeminiKey, setHasServerGeminiKey] = useState<boolean>(false);
  const [userGeminiApiKey, setUserGeminiApiKey] = useState<string>('');
  const [showApiKeyInput, setShowApiKeyInput] = useState<boolean>(false);
  const [includeSubColumnsInNotes, setIncludeSubColumnsInNotes] = useState<boolean>(true);
  const [replaceExistingMarks, setReplaceExistingMarks] = useState<boolean>(true);
  const [scanResponse, setScanResponse] = useState<TamamScanResponse | null>(null);
  const didAutoOpenScanRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const storedKey = localStorage.getItem('scouts_gemini_api_key') || '';
        if (storedKey) setUserGeminiApiKey(storedKey);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isScanModalOpen) return;
    fetch('/api/attendance/scan-tamam')
      .then((r) => r.json())
      .then((data) => {
        if (data?.success) {
          setHasServerGeminiKey(Boolean(data.hasServerApiKey));
        }
      })
      .catch(() => {});
  }, [isScanModalOpen]);

  // New Event Form State
  const [newEventTitle, setNewEventTitle] = useState<string>('اجتماع كشفي أسبوعي');
  const [newEventDate, setNewEventDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [newEventType, setNewEventType] = useState<string>('meeting');
  const [newEventLocation, setNewEventLocation] = useState<string>('');
  const [newEventNotes, setNewEventNotes] = useState<string>('');
  const [isCreatingEvent, setIsCreatingEvent] = useState<boolean>(false);

  // Edit Event Form State
  const [editEventTitle, setEditEventTitle] = useState<string>('');
  const [editEventDate, setEditEventDate] = useState<string>('');
  const [editEventType, setEditEventType] = useState<string>('meeting');
  const [editEventLocation, setEditEventLocation] = useState<string>('');
  const [editEventNotes, setEditEventNotes] = useState<string>('');

  // Fetch events and records whenever selectedUnitId changes
  const loadUnitEvents = (unitId: number, targetSessionId?: string) => {
    setIsLoadingEvents(true);
    const url = targetSessionId
      ? `/api/attendance?unitId=${unitId}&sessionId=${targetSessionId}`
      : `/api/attendance?unitId=${unitId}`;

    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          const sessionsList: AttendanceSession[] = data.sessions || [];
          setEvents(sessionsList);

          // Find active event: prefer targetSessionId if in list, else activeSessionId from response, else newest event
          const activeId =
            (targetSessionId && sessionsList.some((s) => s.id === targetSessionId) ? targetSessionId : null) ||
            data.activeSessionId ||
            sessionsList[0]?.id ||
            null;

          setSelectedSessionId(activeId);

          // If server resolved a specific unitId for this session, sync selectedUnitId
          if (data.unitId && data.unitId !== selectedUnitId) {
            setSelectedUnitId(data.unitId);
          }

          // Populate records for active session
          const map: Record<string, { status?: AttendanceStatus; notes: string }> = {};
          if (Array.isArray(data.records) && activeId) {
            data.records.forEach((rec: any) => {
              if (rec.session_id === activeId || !rec.session_id) {
                map[rec.member_id] = {
                  status: rec.status,
                  notes: rec.notes || '',
                };
              }
            });
          }

          // Check if there is an unsaved draft in localStorage for this session
          try {
            if (activeId && typeof window !== 'undefined') {
              const draftStr = localStorage.getItem(`scouts_att_draft_${activeId}`);
              if (draftStr) {
                const draft = JSON.parse(draftStr);
                if (typeof draft === 'object' && draft !== null) {
                  Object.assign(map, draft);
                }
              }
            }
          } catch {}

          setRecords(map);

          // Sync browser URL so F5 refresh preserves this exact session and unit
          if (activeId && typeof window !== 'undefined') {
            const currentUnit = data.unitId || unitId;
            const newUrl = `/attendance?sessionId=${activeId}&unitId=${currentUnit}`;
            window.history.replaceState(null, '', newUrl);
          }
        }
      })
      .catch((err) => console.error('Failed to fetch events:', err))
      .finally(() => setIsLoadingEvents(false));
  };

  useEffect(() => {
    loadUnitEvents(selectedUnitId, querySessionId || undefined);
  }, [selectedUnitId, querySessionId]);

  // Load records when switching active event session
  const handleSelectEvent = (sessionId: string) => {
    setSelectedSessionId(sessionId);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/attendance?sessionId=${sessionId}&unitId=${selectedUnitId}`);
    }

    fetch(`/api/attendance?unitId=${selectedUnitId}&sessionId=${sessionId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.records)) {
          const map: Record<string, { status?: AttendanceStatus; notes: string }> = {};
          data.records.forEach((rec: any) => {
            map[rec.member_id] = {
              status: rec.status,
              notes: rec.notes || '',
            };
          });

          // Check draft in localStorage
          try {
            if (typeof window !== 'undefined') {
              const draftStr = localStorage.getItem(`scouts_att_draft_${sessionId}`);
              if (draftStr) {
                const draft = JSON.parse(draftStr);
                if (typeof draft === 'object' && draft !== null) {
                  Object.assign(map, draft);
                }
              }
            }
          } catch {}

          setRecords(map);
        }
      })
      .catch((err) => console.error('Failed to load event records:', err));
  };

  // Find active event object
  const activeEvent = useMemo(() => {
    return events.find((e) => e.id === selectedSessionId) || null;
  }, [events, selectedSessionId]);

  // Clear pending auto-save timer when switching session/unit or unmounting
  useEffect(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setAutoSaveStatus('idle');
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [selectedSessionId, selectedUnitId]);

  // Auto-open Tamam AI scanner if navigated with ?scanTamam=1
  useEffect(() => {
    if (queryScanTamam === '1' && activeEvent && canTakeAttendance && !didAutoOpenScanRef.current) {
      didAutoOpenScanRef.current = true;
      setIsScanModalOpen(true);
    }
  }, [queryScanTamam, activeEvent, canTakeAttendance]);

  // Search & Status Filter for Attendance Taking
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unselected' | 'present' | 'absent' | 'excused_late'>('all');

  // Filter scouts for selected unit
  const activeMembers = useMemo(() => {
    return members.filter((m) => m.unit_id === selectedUnitId);
  }, [members, selectedUnitId]);

  // Filtered scouts based on active search and status
  const filteredMembers = useMemo(() => {
    let result = activeMembers;

    // 1. Text search by name, code, academic year, school, or phone
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (m) =>
          m.full_name_ar.toLowerCase().includes(q) ||
          (m.full_name_en && m.full_name_en.toLowerCase().includes(q)) ||
          (m.member_code && m.member_code.toLowerCase().includes(q)) ||
          (m.academic_year && m.academic_year.toLowerCase().includes(q)) ||
          (m.school_or_college && m.school_or_college.toLowerCase().includes(q)) ||
          (m.member_phone && m.member_phone.includes(q)) ||
          (m.father_phone && m.father_phone.includes(q))
      );
    }

    // 2. Status filter
    if (statusFilter !== 'all') {
      result = result.filter((m) => {
        const st = records[m.id]?.status || 'absent';
        if (statusFilter === 'unselected') return false;
        if (statusFilter === 'present') return st === 'present';
        if (statusFilter === 'absent') return st === 'absent';
        if (statusFilter === 'excused_late') return st === 'excused' || st === 'late';
        return true;
      });
    }

    return result;
  }, [activeMembers, searchQuery, statusFilter, records]);

  // Filter patrols for selected unit (ordered identically to Tamam)
  const activePatrols = useMemo(() => {
    return patrols
      .filter((p) => p.unit_id === selectedUnitId)
      .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0) || a.id - b.id);
  }, [patrols, selectedUnitId]);

  // Group scouts by patrol / six / clan (ordered identically to TamamSheet & tamam-pdf)
  const groupedScouts = useMemo(() => {
    const getTamamRolePriority = (m: { patrol_role?: string | null }) => {
      const r = (m.patrol_role ?? '').trim().toUpperCase();
      if (r === 'CP') return 1;
      if (r === 'CG') return 2;
      if (r === '3RD') return 3;
      if (r.length > 0) return 4;
      return 5;
    };

    const groups: { patrolName: string; members: typeof filteredMembers }[] = [];
    const unitTerms = getSubdivisionTerms(selectedUnitId);

    activePatrols.forEach((patrol) => {
      const pMembers = filteredMembers
        .filter((m) => m.patrol_id === patrol.id)
        .sort((a, b) => getTamamRolePriority(a) - getTamamRolePriority(b));
      if (pMembers.length > 0) {
        groups.push({
          patrolName: language === 'ar' ? patrol.name_ar : patrol.name_en,
          members: pMembers,
        });
      }
    });

    const unassigned = filteredMembers
      .filter((m) => !m.patrol_id || !activePatrols.some((p) => p.id === m.patrol_id))
      .sort((a, b) => getTamamRolePriority(a) - getTamamRolePriority(b));
    if (unassigned.length > 0) {
      groups.push({
        patrolName: language === 'ar' ? unitTerms.unassignedAr : unitTerms.unassignedEn,
        members: unassigned,
      });
    }

    return groups;
  }, [filteredMembers, activePatrols, selectedUnitId, language]);

  // Mark all present (respects active search/status filter if applied)
  const handleMarkAllPresent = () => {
    if (!canTakeAttendance || !selectedSessionId) return;
    const targetList = (searchQuery.trim() || statusFilter !== 'all') ? filteredMembers : activeMembers;
    const updated = { ...records };
    targetList.forEach((m) => {
      updated[m.id] = {
        status: 'present',
        notes: records[m.id]?.notes || '',
      };
    });
    try {
      if (typeof window !== 'undefined' && selectedSessionId) {
        localStorage.setItem(`scouts_att_draft_${selectedSessionId}`, JSON.stringify(updated));
      }
    } catch {}
    setRecords(updated);
    scheduleAutoSave(updated, 200);
  };

  // Reset all scouts to absent
  const handleClearAll = () => {
    if (!canTakeAttendance || !selectedSessionId) return;
    const resetRecords: Record<string, { status?: AttendanceStatus; notes: string }> = {};
    activeMembers.forEach((m) => {
      resetRecords[m.id] = { status: 'absent', notes: '' };
    });
    try {
      if (typeof window !== 'undefined' && selectedSessionId) {
        localStorage.setItem(`scouts_att_draft_${selectedSessionId}`, JSON.stringify(resetRecords));
      }
    } catch {}
    setRecords(resetRecords);
    scheduleAutoSave(resetRecords, 200);
  };

  // Toggle status (defaulting any unselected/deselected scout to absent)
  const handleStatusChange = (memberId: string, status: AttendanceStatus) => {
    if (!canTakeAttendance || !selectedSessionId) return;
    setRecords((prev) => {
      const currentStatus = prev[memberId]?.status || 'absent';
      const nextStatus: AttendanceStatus =
        currentStatus === status && status !== 'absent' ? 'absent' : status;
      const nextState: Record<string, { status?: AttendanceStatus; notes: string }> = {
        ...prev,
        [memberId]: {
          status: nextStatus,
          notes: prev[memberId]?.notes || '',
        },
      };
      try {
        if (typeof window !== 'undefined' && selectedSessionId) {
          localStorage.setItem(`scouts_att_draft_${selectedSessionId}`, JSON.stringify(nextState));
        }
      } catch {}
      scheduleAutoSave(nextState, 400);
      return nextState;
    });
  };

  // Update note
  const handleNotesChange = (memberId: string, notes: string) => {
    if (!canTakeAttendance || !selectedSessionId) return;
    setRecords((prev) => {
      const nextState = {
        ...prev,
        [memberId]: {
          status: prev[memberId]?.status || 'absent',
          notes,
        },
      };
      try {
        if (typeof window !== 'undefined' && selectedSessionId) {
          localStorage.setItem(`scouts_att_draft_${selectedSessionId}`, JSON.stringify(nextState));
        }
      } catch {}
      scheduleAutoSave(nextState, 700);
      return nextState;
    });
  };

  // Handle adding camera/uploaded Tamam photos
  const handleScanFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setScanError(null);
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setScanError(
        language === 'ar' ? 'اختار صور بس من فضلك.' : 'Please select valid image files only.'
      );
      return;
    }

    try {
      const processed: ScannedTamamImage[] = await Promise.all(
        files.map(async (file, index) => {
          const compressed = await compressImageFile(file);
          return {
            id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
            fileName: file.name || `tamam-${scanImages.length + index + 1}.jpg`,
            previewUrl: compressed.previewUrl,
            mimeType: compressed.mimeType,
            base64Data: compressed.base64Data,
          };
        })
      );
      setScanImages((prev) => [...prev, ...processed]);
      setScanResponse(null);
    } catch (err: any) {
      console.error('Image preparation error:', err);
      setScanError(
        err?.message ||
          (language === 'ar' ? 'حصلت مشكلة في قراءة الصور.' : 'Failed to process selected images.')
      );
    }
  };

  const handleRemoveScanImage = (imgId: string) => {
    setScanImages((prev) => prev.filter((img) => img.id !== imgId));
    setScanResponse(null);
  };

  const handleSaveUserApiKey = (val: string) => {
    setUserGeminiApiKey(val);
    try {
      if (typeof window !== 'undefined') {
        if (val.trim()) {
          localStorage.setItem('scouts_gemini_api_key', val.trim());
        } else {
          localStorage.removeItem('scouts_gemini_api_key');
        }
      }
    } catch {}
  };

  const handleRunTamamScan = async () => {
    if (scanImages.length === 0) {
      setScanError(
        language === 'ar'
          ? 'صور أو ارفع صورة واحدة على الأقل لكشف التمام.'
          : 'Please take or upload at least one Tamam sheet photo.'
      );
      return;
    }
    if (activeMembers.length === 0) {
      setScanError(
        language === 'ar'
          ? 'مفيش كشافة في الفريق ده.'
          : 'No scouts found in this unit to match against.'
      );
      return;
    }

    setIsScanningTamam(true);
    setScanError(null);
    setScanResponse(null);

    try {
      const patrolNameMap = new Map<number, string>();
      activePatrols.forEach((p) => patrolNameMap.set(p.id, p.name_ar));

      const rosterPayload = activeMembers.map((m) => ({
        id: m.id,
        full_name_ar: m.full_name_ar,
        full_name_en: m.full_name_en,
        member_code: m.member_code,
        patrol_id: m.patrol_id,
        patrol_name_ar: m.patrol_id ? patrolNameMap.get(m.patrol_id) || '' : '',
        patrol_role: m.patrol_role || '',
      }));

      const res = await fetch('/api/attendance/scan-tamam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          images: scanImages.map((img) => ({
            mimeType: img.mimeType,
            data: img.base64Data,
            fileName: img.fileName,
          })),
          members: rosterPayload,
          includeSubColumnsInNotes,
          apiKey: userGeminiApiKey.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data?.errorCode === 'MISSING_API_KEY') {
          setShowApiKeyInput(true);
        }
        setScanError(
          data?.error ||
            (language === 'ar' ? 'معرفناش نقرأ صور التمام من Gemini API.' : 'Failed to analyze Tamam images.')
        );
        return;
      }

      setScanResponse({
        patrolsDetected: data.patrolsDetected || [],
        results: data.results || [],
        unmatchedRows: data.unmatchedRows || [],
        summary: data.summary || {
          imagesScanned: scanImages.length,
          totalMatched: (data.results || []).length,
          presentCount: 0,
          absentCount: 0,
          excusedCount: 0,
          lateCount: 0,
        },
        modelUsed: data.modelUsed,
      });
    } catch (err: any) {
      console.error('Tamam scan request failed:', err);
      setScanError(
        err?.message ||
          (language === 'ar'
            ? 'حصلت مشكلة في الاتصال بخدمة القراءة الذكية.'
            : 'Could not reach the AI scanner endpoint.')
      );
    } finally {
      setIsScanningTamam(false);
    }
  };

  const handleUpdatePreviewRowStatus = (memberId: string, status: AttendanceStatus) => {
    setScanResponse((prev) => {
      if (!prev) return prev;
      const updatedResults = prev.results.map((r) =>
        r.memberId === memberId ? { ...r, status } : r
      );
      return {
        ...prev,
        results: updatedResults,
        summary: {
          ...prev.summary,
          presentCount: updatedResults.filter((r) => r.status === 'present').length,
          absentCount: updatedResults.filter((r) => r.status === 'absent').length,
          excusedCount: updatedResults.filter((r) => r.status === 'excused').length,
          lateCount: updatedResults.filter((r) => r.status === 'late').length,
        },
      };
    });
  };

  const handleUpdatePreviewRowNotes = (memberId: string, notes: string) => {
    setScanResponse((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        results: prev.results.map((r) => (r.memberId === memberId ? { ...r, notes } : r)),
      };
    });
  };

  const handleApplyScannedAttendance = () => {
    if (!canTakeAttendance || !selectedSessionId || !scanResponse) return;
    const updated = { ...records };
    let appliedCount = 0;

    scanResponse.results.forEach((row) => {
      const existing = updated[row.memberId];
      if (!replaceExistingMarks && existing?.status) {
        return;
      }
      updated[row.memberId] = {
        status: row.status,
        notes: row.notes || existing?.notes || '',
      };
      appliedCount += 1;
    });

    try {
      if (typeof window !== 'undefined' && selectedSessionId) {
        localStorage.setItem(`scouts_att_draft_${selectedSessionId}`, JSON.stringify(updated));
      }
    } catch {}

    setRecords(updated);
    scheduleAutoSave(updated, 200);
    setIsScanModalOpen(false);
    setSaveNotification(
      language === 'ar'
        ? `اتسجل حضور ${appliedCount} كشاف تلقائياً من صور التمام! تقدر تراجع أو تعدل أي حد.`
        : `Populated and auto-saving attendance for ${appliedCount} scouts from Tamam photos!`
    );
    setTimeout(() => setSaveNotification(null), 7000);
  };

  // Create New Event
  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim()) {
      toast(language === 'ar' ? 'اكتب اسم النشاط الأول' : 'Please enter event title', 'warning');
      return;
    }

    setIsCreatingEvent(true);
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_event',
          unitId: selectedUnitId,
          sessionDate: newEventDate,
          sessionTitle: newEventTitle.trim(),
          eventType: newEventType,
          location: newEventLocation.trim() || undefined,
          notes: newEventNotes.trim() || undefined,
          recordedBy: currentUser?.id,
        }),
      });

      const data = await res.json();
      if (data.success && data.session) {
        // Add to events and make active
        const newEvent: AttendanceSession = {
          ...data.session,
          total_records: 0,
          present_count: 0,
          absent_count: 0,
          excused_count: 0,
          late_count: 0,
        };

        setEvents((prev) => [newEvent, ...prev.filter((e) => e.id !== newEvent.id)]);
        setSelectedSessionId(newEvent.id);
        setRecords({}); // fresh attendance roster for new event
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', `/attendance?sessionId=${newEvent.id}&unitId=${selectedUnitId}`);
        }
        setIsNewEventModalOpen(false);

        // Reset inputs
        setNewEventTitle('اجتماع كشفي أسبوعي');
        setNewEventDate(new Date().toISOString().split('T')[0]);
        setNewEventType('meeting');
        setNewEventLocation('');
        setNewEventNotes('');

        setSaveNotification(
          language === 'ar'
            ? `نشاط "${newEvent.session_title}" اتضاف تمام!`
            : `Event "${newEvent.session_title}" created successfully!`
        );
        setTimeout(() => setSaveNotification(null), 4000);
      } else {
        toast(data.error || 'Failed to create event', 'error');
      }
    } catch (err: any) {
      console.error('Create event error:', err);
      toast('Error creating event: ' + err.message, 'error');
    } finally {
      setIsCreatingEvent(false);
    }
  };

  // Open Edit Event Modal
  const openEditModal = () => {
    if (!activeEvent) return;
    setEditEventTitle(activeEvent.session_title);
    setEditEventDate(activeEvent.session_date);
    setEditEventType(activeEvent.event_type || 'meeting');
    setEditEventLocation(activeEvent.location || '');
    setEditEventNotes(activeEvent.notes || '');
    setIsEditEventModalOpen(true);
  };

  // Submit Edit Event
  const handleEditEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent || !editEventTitle.trim()) return;

    try {
      const res = await fetch('/api/attendance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeEvent.id,
          sessionTitle: editEventTitle.trim(),
          sessionDate: editEventDate,
          eventType: editEventType,
          location: editEventLocation.trim() || undefined,
          notes: editEventNotes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setEvents((prev) =>
          prev.map((evt) =>
            evt.id === activeEvent.id
              ? {
                  ...evt,
                  session_title: editEventTitle.trim(),
                  session_date: editEventDate,
                  event_type: editEventType,
                  location: editEventLocation.trim(),
                  notes: editEventNotes.trim(),
                }
              : evt
          )
        );
        setIsEditEventModalOpen(false);
        setSaveNotification(
          language === 'ar' ? 'النشاط اتعدل تمام!' : 'Event details updated successfully!'
        );
        setTimeout(() => setSaveNotification(null), 4000);
      } else {
        toast(data.error || 'Failed to update event', 'error');
      }
    } catch (err) {
      console.error('Update event error:', err);
      toast('Failed to update event details', 'error');
    }
  };

  // Delete Event
  const handleDeleteEvent = async () => {
    if (!activeEvent) return;
    const confirmMsg =
      language === 'ar'
        ? `متأكد إنك عايز تمسح نشاط "${activeEvent.session_title}" وسجلات حضوره؟`
        : `Are you sure you want to delete event "${activeEvent.session_title}" and its attendance records?`;

    const ok = await confirm({
      title: language === 'ar' ? 'مسح النشاط' : 'Delete Event',
      message: confirmMsg,
      confirmText: language === 'ar' ? 'امسح' : 'Delete',
      cancelText: language === 'ar' ? 'إلغاء' : 'Cancel',
      destructive: true,
    });
    if (!ok) return;

    setIsDeletingEvent(true);
    try {
      const res = await fetch(`/api/attendance?sessionId=${activeEvent.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        const remaining = events.filter((e) => e.id !== activeEvent.id);
        setEvents(remaining);
        if (remaining.length > 0) {
          handleSelectEvent(remaining[0].id);
        } else {
          setSelectedSessionId(null);
          setRecords({});
        }
        setSaveNotification(
          language === 'ar' ? 'النشاط وسجلاته اتمسحوا!' : 'Event deleted successfully!'
        );
        setTimeout(() => setSaveNotification(null), 4000);
      } else {
        toast(data.error || 'Failed to delete event', 'error');
      }
    } catch (err) {
      console.error('Delete event error:', err);
      toast('Failed to delete event', 'error');
    } finally {
      setIsDeletingEvent(false);
    }
  };

  // Persist attendance snapshot to PostgreSQL (used by both auto-save & manual save)
  const persistAttendance = (
    recordsSnapshot: Record<string, { status?: AttendanceStatus; notes: string }>,
    sessionSnapshot: {
      sessionId: string;
      unitId: number;
      sessionDate: string;
      sessionTitle: string;
    },
    options: { showBanner?: boolean } = {}
  ) => {
    if (!canTakeAttendance) return;
    const reqSeq = ++saveSeqRef.current;
    setIsSaving(true);
    setAutoSaveStatus('saving');

    const unitMembers = members.filter((m) => m.unit_id === sessionSnapshot.unitId);
    const seenIds = new Set<string>();
    const payloadRecords = unitMembers.map((m) => {
      seenIds.add(m.id);
      return {
        memberId: m.id,
        status: recordsSnapshot[m.id]?.status || 'absent',
        notes: recordsSnapshot[m.id]?.notes || '',
      };
    });

    Object.entries(recordsSnapshot).forEach(([mId, rec]) => {
      if (!seenIds.has(mId)) {
        payloadRecords.push({
          memberId: mId,
          status: rec.status || 'absent',
          notes: rec.notes || '',
        });
      }
    });

    fetch('/api/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: sessionSnapshot.sessionId,
        unitId: sessionSnapshot.unitId,
        sessionDate: sessionSnapshot.sessionDate,
        sessionTitle: sessionSnapshot.sessionTitle,
        recordedBy: currentUser?.id,
        records: payloadRecords,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          try {
            if (typeof window !== 'undefined') {
              localStorage.removeItem(`scouts_att_draft_${sessionSnapshot.sessionId}`);
              window.history.replaceState(
                null,
                '',
                `/attendance?sessionId=${sessionSnapshot.sessionId}&unitId=${sessionSnapshot.unitId}`
              );
            }
          } catch {}

          if (reqSeq === saveSeqRef.current) {
            setAutoSaveStatus('saved');
          }

          if (options.showBanner) {
            setSaveNotification(
              language === 'ar'
                ? `حضور نشاط "${sessionSnapshot.sessionTitle}" اتحفظ تمام!`
                : `Attendance for "${sessionSnapshot.sessionTitle}" saved successfully!`
            );
            setTimeout(() => setSaveNotification(null), 4500);
          }

          const counts = data.counts || {
            total_records: payloadRecords.length,
            present_count: payloadRecords.filter((r) => r.status === 'present').length,
            absent_count: payloadRecords.filter((r) => r.status === 'absent').length,
            excused_count: payloadRecords.filter((r) => r.status === 'excused').length,
            late_count: payloadRecords.filter((r) => r.status === 'late').length,
          };

          setEvents((prev) =>
            prev.map((e) =>
              e.id === sessionSnapshot.sessionId
                ? {
                    ...e,
                    total_records: counts.total_records,
                    present_count: counts.present_count,
                    absent_count: counts.absent_count,
                    excused_count: counts.excused_count,
                    late_count: counts.late_count,
                  }
                : e
            )
          );
        } else {
          if (reqSeq === saveSeqRef.current) {
            setAutoSaveStatus('error');
          }
          if (options.showBanner) {
            toast(data.error || 'Failed to save attendance', 'error');
          }
        }
      })
      .catch((err) => {
        console.error('Save attendance error:', err);
        if (reqSeq === saveSeqRef.current) {
          setAutoSaveStatus('error');
        }
        if (options.showBanner) {
          toast('Database connection error while saving attendance', 'error');
        }
      })
      .finally(() => {
        if (reqSeq === saveSeqRef.current) {
          setIsSaving(false);
        }
      });
  };

  // Debounced auto-save scheduler
  const scheduleAutoSave = (
    nextRecords: Record<string, { status?: AttendanceStatus; notes: string }>,
    delayMs = 450
  ) => {
    if (!canTakeAttendance || !selectedSessionId || !activeEvent) return;
    const snapshot = {
      sessionId: selectedSessionId,
      unitId: selectedUnitId,
      sessionDate: activeEvent.session_date,
      sessionTitle: activeEvent.session_title,
    };
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    setAutoSaveStatus('saving');
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      persistAttendance(nextRecords, snapshot, { showBanner: false });
    }, delayMs);
  };

  // Manual Save (flushes any pending auto-save immediately)
  const handleSaveAttendance = () => {
    if (!canTakeAttendance) return;
    if (!selectedSessionId || !activeEvent) {
      toast(language === 'ar' ? 'اختار أو ضيف نشاط الأول' : 'Please set an event first', 'warning');
      return;
    }
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    persistAttendance(
      records,
      {
        sessionId: selectedSessionId,
        unitId: selectedUnitId,
        sessionDate: activeEvent.session_date,
        sessionTitle: activeEvent.session_title,
      },
      { showBanner: true }
    );
  };

  // Aggregate stats for currently marked roster (unmarked scouts default to absent)
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let excused = 0;
    let late = 0;
    const unselected = 0;

    activeMembers.forEach((m) => {
      const st = records[m.id]?.status || 'absent';
      if (st === 'present') present++;
      else if (st === 'excused') excused++;
      else if (st === 'late') late++;
      else absent++;
    });

    const total = activeMembers.length;
    const recordedTotal = present + absent + excused + late;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;

    return { total, present, absent, excused, late, unselected, recordedTotal, rate };
  }, [activeMembers, records]);

  const currentUnitObj = INITIAL_UNITS.find((u) => u.id === selectedUnitId);

  // Helper for event type label
  const getEventTypeLabel = (type?: string) => {
    switch (type) {
      case 'camp':
        return language === 'ar' ? 'مخيم' : 'Camp';
      case 'trip':
        return language === 'ar' ? 'رحلة' : 'Trip';
      case 'service':
        return language === 'ar' ? 'خدمة روحية' : 'Service';
      case 'competition':
        return language === 'ar' ? 'مسابقة ودوري' : 'Competition';
      case 'celebration':
        return language === 'ar' ? 'احتفال ووعد' : 'Celebration';
      default:
        return language === 'ar' ? 'اجتماع' : 'Meeting';
    }
  };

  if (isLoadingPermissions) {
    return (
      <div className="max-w-md mx-auto py-24 text-center space-y-4 animate-fadeIn">
        <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-neutral-800 mx-auto flex items-center justify-center border border-neutral-200 dark:border-neutral-700 shadow-xs">
          <RefreshCw className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
        </div>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 font-medium">
          {language === 'ar' ? 'بنتأكد من الصلاحيات...' : 'Verifying leader permissions...'}
        </p>
      </div>
    );
  }

  if (!canAccessAttendance) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center space-y-4 animate-fadeIn">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 mx-auto flex items-center justify-center border border-amber-200 dark:border-amber-800/60 shadow-xs">
          <ShieldAlert className="w-7 h-7" strokeWidth={1.5} />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
          {language === 'ar' ? 'مش مسموحلك تفتح سجل الحضور' : 'Restricted Access: Attendance Roster'}
        </h2>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
          {language === 'ar'
            ? 'حسابك الحالي لا يمتلك صلاحيات تسجيل أو إدارة كشوف الحضور الكشفية.'
            : 'Your current role does not have permission to mark attendance or view roll-call rosters.'}
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-zinc-100 dark:text-zinc-900 font-semibold text-xs transition-colors shadow-xs cursor-pointer"
          >
            {language === 'ar' ? 'رجوع للرئيسية' : 'Return to Dashboard'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fadeIn pb-12">
      {/* 1. BREADCRUMBS & TOP CONTROLS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-neutral-200/80 dark:border-neutral-800/60">
        {/* Breadcrumbs & Back to Events */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={selectedUnitId ? `/events?unitId=${selectedUnitId}` : '/events'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 dark:bg-[#1E293B] dark:hover:bg-neutral-700/80 text-neutral-800 dark:text-neutral-200 text-xs font-semibold border border-neutral-200/80 dark:border-neutral-700 transition-colors shadow-2xs"
          >
            {language === 'ar' ? (
              <>
                <ArrowRight className="w-3.5 h-3.5" />
                <span>{t('back_to_events')}</span>
              </>
            ) : (
              <>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('back_to_events')}</span>
              </>
            )}
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
            <Link href="/" className="hover:text-sky-500 transition-colors font-bold">
              SMSR
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 rtl:rotate-180" />
            <Link href={selectedUnitId ? `/events?unitId=${selectedUnitId}` : '/events'} className="hover:text-sky-500 transition-colors font-medium">
              {language === 'ar' ? 'الأنشطة' : 'Events'}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-neutral-400 rtl:rotate-180" />
            <span className="text-neutral-900 dark:text-neutral-100 font-semibold">
              {language === 'ar' ? 'كشف الحضور' : 'Attendance Roll-Call'}
            </span>
            {currentUnitObj && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400 rtl:rotate-180" />
                <span
                  className="text-xs px-2.5 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 font-medium border border-sky-500/20"
                  dir="auto"
                >
                  {language === 'ar' ? currentUnitObj.name_ar : currentUnitObj.name_en}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Tab & View Mode Controls */}
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
          {/* Main View Switcher: Roster vs Analytics */}
          <div className="inline-flex flex-1 sm:flex-initial rounded-xl p-1 bg-neutral-100 dark:bg-[#111827] border border-neutral-200/80 dark:border-neutral-800/80">
            <button
              onClick={() => setActiveView('roster')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeView === 'roster'
                  ? 'bg-white dark:bg-[#1E293B] text-sky-600 dark:text-sky-400 shadow-xs font-semibold'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>{t('daily_roster')}</span>
            </button>
            <button
              onClick={() => setActiveView('analytics')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeView === 'analytics'
                  ? 'bg-white dark:bg-[#1E293B] text-sky-600 dark:text-sky-400 shadow-xs font-semibold'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{t('team_attendance_analytics')}</span>
            </button>
          </div>

          {/* List vs Grid Layout */}
          {activeView === 'roster' && (
            <div className="inline-flex rounded-xl p-1 bg-neutral-100 dark:bg-[#111827] border border-neutral-200/80 dark:border-neutral-800/80">
              <button
                onClick={() => setRosterViewMode('list')}
                className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  rosterViewMode === 'list'
                    ? 'bg-white dark:bg-[#1E293B] text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
                title={language === 'ar' ? 'عرض جدول (List View)' : 'Table List View'}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setRosterViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  rosterViewMode === 'grid'
                    ? 'bg-white dark:bg-[#1E293B] text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
                title={language === 'ar' ? 'عرض بطاقات (Grid View)' : 'Card Grid View'}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {activeView === 'analytics' ? (
        <TeamAttendanceAnalytics
          initialUnitId={selectedUnitId}
          onBackToSession={() => setActiveView('roster')}
        />
      ) : (
        <>
          {/* 2. REVOLUTIONIZED CONTROL TOOLBAR (Unit Selector, Event Picker, + Set New Event Button) */}
          <div className="bg-white dark:bg-[#111827] rounded-xl p-3 sm:p-4 border border-neutral-200 dark:border-neutral-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-none">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
              {/* Unit Dropdown */}
              <div className="flex items-center gap-2 bg-neutral-100 dark:bg-[#0B0F17] rounded-lg px-2.5 py-1.5 border border-neutral-200/80 dark:border-neutral-800/80 justify-between sm:justify-start">
                <div className="flex items-center gap-2">
                  <Folder className="w-4 h-4 text-sky-500 shrink-0" />
                  <select
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(Number(e.target.value))}
                    disabled={!canViewAllUnits && accessibleUnits.length <= 1}
                    className="bg-transparent border-none text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-0 cursor-pointer"
                  >
                    {accessibleUnits.map((unit) => (
                      <option key={unit.id} value={unit.id} className="dark:bg-[#111827]">
                        {language === 'ar' ? unit.name_ar : unit.name_en}
                      </option>
                    ))}
                  </select>
                </div>
                {!canViewAllUnits && accessibleUnits.length <= 1 && (
                  <span className="text-[10px] text-amber-500 flex items-center gap-0.5 shrink-0">
                    <Lock className="w-3 h-3" />
                  </span>
                )}
              </div>

              {/* Event Dropdown Selector */}
              <div className="flex items-center gap-2 bg-neutral-100 dark:bg-[#0B0F17] rounded-lg px-2.5 py-1.5 border border-neutral-200/80 dark:border-neutral-800/80 min-w-0 w-full sm:w-auto sm:min-w-[220px]">
                <Calendar className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium shrink-0">
                  {language === 'ar' ? 'النشاط:' : 'Event:'}
                </span>
                <select
                  value={selectedSessionId || ''}
                  onChange={(e) => handleSelectEvent(e.target.value)}
                  disabled={events.length === 0}
                  className="bg-transparent border-none text-xs font-medium text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-0 cursor-pointer w-full truncate"
                >
                  {events.length === 0 ? (
                    <option value="" disabled className="dark:bg-[#111827]">
                      {language === 'ar' ? 'مفيش أنشطة' : 'No events available'}
                    </option>
                  ) : (
                    events.map((evt) => (
                      <option key={evt.id} value={evt.id} className="dark:bg-[#111827]">
                        {evt.session_title} • {evt.session_date}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* "+ Set New Event" Button */}
              {canTakeAttendance && (
                <button
                  onClick={() => setIsNewEventModalOpen(true)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 hover:bg-sky-100/80 dark:bg-sky-950/40 dark:hover:bg-sky-900/60 border border-sky-300 dark:border-sky-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title={t('create_event')}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('create_event')}</span>
                </button>
              )}
            </div>

            {/* Actions: Batch Mark, Export Excel, Save Session */}
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-between sm:justify-end pt-2 md:pt-0 border-t md:border-t-0 border-neutral-100 dark:border-neutral-800">
              {canTakeAttendance && activeEvent && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setScanError(null);
                      setIsScanModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    title={language === 'ar' ? 'قراءة التمام بالـ AI' : 'Scan Tamam Photos (AI)'}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? 'قراءة التمام (AI)' : 'Scan Tamam (AI)'}</span>
                  </button>
                  <button
                    onClick={handleMarkAllPresent}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    title={t('mark_all_present')}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('mark_all_present')}</span>
                  </button>
                  <button
                    onClick={handleClearAll}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700/60 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    title={language === 'ar' ? 'مسح الاختيارات' : 'Clear selection'}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {can('attendance.export', selectedUnitId) && activeEvent && (
                <button
                  onClick={async () => {
                    const XLSX = await import('xlsx');
                    const rows = activeMembers.map((m, idx) => ({
                      '#': idx + 1,
                      Code: m.member_code,
                      Name: m.full_name_ar,
                      Status: records[m.id]?.status || 'absent',
                      Notes: records[m.id]?.notes || '',
                    }));
                    const ws = XLSX.utils.json_to_sheet(rows);
                    const wb = XLSX.utils.book_new();
                    XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
                    XLSX.writeFile(wb, `attendance-${activeEvent.session_date}.xlsx`);
                    toast(
                      language === 'ar'
                        ? `كشف "${activeEvent.session_title}" اتصدر إكسيل تمام`
                        : `Exported "${activeEvent.session_title}" to Excel`,
                      'success'
                    );
                    logAction({
                      action_type: 'attendance_saved',
                      title_ar: `تصدير كشف الحضور: ${activeEvent.session_title}`,
                      title_en: `Exported Attendance: ${activeEvent.session_title}`,
                      description_ar: `${currentUser?.full_name} صدّر كشف حضور نشاط "${activeEvent.session_title}" (${activeEvent.session_date})`,
                      description_en: `${currentUser?.full_name} exported attendance roster for event "${activeEvent.session_title}"`,
                      unit_id: selectedUnitId,
                    });
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-neutral-100 hover:bg-neutral-200/70 dark:bg-[#1E293B] dark:hover:bg-neutral-700/80 text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 transition-colors cursor-pointer border border-neutral-200/80 dark:border-neutral-700/50"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                  <span className="hidden sm:inline">{language === 'ar' ? 'تصدير' : 'Export'}</span>
                </button>
              )}

              {canTakeAttendance && activeEvent ? (
                <button
                  onClick={handleSaveAttendance}
                  disabled={isSaving}
                  className={`flex-1 md:flex-initial px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                    autoSaveStatus === 'error'
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : autoSaveStatus === 'saved'
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-sky-600 hover:bg-sky-500 text-white'
                  }`}
                >
                  {isSaving || autoSaveStatus === 'saving' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{language === 'ar' ? 'بيتحفظ تلقائياً...' : 'Auto-saving...'}</span>
                    </>
                  ) : autoSaveStatus === 'saved' ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>{language === 'ar' ? 'اتحفظ تلقائياً' : 'Auto-saved'}</span>
                    </>
                  ) : autoSaveStatus === 'error' ? (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      <span>{language === 'ar' ? 'ماتحفظش - جرب تاني' : 'Save failed - Retry'}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>{language === 'ar' ? 'حفظ تلقائي شغال' : 'Auto-save Active'}</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
          </div>

          {/* Success Notification */}
          {saveNotification && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-300 text-xs flex items-center gap-2 font-medium animate-fadeIn">
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{saveNotification}</span>
            </div>
          )}

          {/* 3. ACTIVE EVENT CARD HEADER (WHEN AN EVENT IS SELECTED) */}
          {activeEvent ? (
            <div className="bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent dark:from-sky-500/15 dark:via-sky-500/5 dark:to-transparent rounded-2xl p-4 sm:p-5 border border-sky-200/70 dark:border-sky-900/60 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-sky-600 text-white uppercase tracking-wider">
                    {getEventTypeLabel(activeEvent.event_type)}
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100 truncate" dir="auto">
                    {activeEvent.session_title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-600 dark:text-neutral-400">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-sky-500" />
                    <span className="font-mono font-medium">{activeEvent.session_date}</span>
                  </div>

                  {activeEvent.location && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" />
                      <span dir="auto">{activeEvent.location}</span>
                    </div>
                  )}

                  {activeEvent.recorded_by_name && (
                    <div className="flex items-center gap-1.5 text-neutral-400">
                      <span>•</span>
                      <span>{language === 'ar' ? 'سجله القائد:' : 'Recorded by:'} {activeEvent.recorded_by_name}</span>
                    </div>
                  )}
                </div>

                {activeEvent.notes && (
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-0.5 italic" dir="auto">
                    {activeEvent.notes}
                  </p>
                )}
              </div>

              {/* Event Actions: Edit & Delete */}
              {canTakeAttendance && (
                <div className="flex flex-wrap items-center gap-2 self-end md:self-center shrink-0">
                  <button
                    onClick={openEditModal}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#1E293B] hover:bg-neutral-100 dark:hover:bg-neutral-700/80 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    title={t('edit_event')}
                  >
                    <Pencil className="w-3.5 h-3.5 text-neutral-500" />
                    <span>{t('edit_event')}</span>
                  </button>
                  <button
                    onClick={handleDeleteEvent}
                    disabled={isDeletingEvent}
                    className="p-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#1E293B] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center transition-colors cursor-pointer shadow-2xs"
                    title={t('delete_event')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* EMPTY STATE: NO EVENTS REGISTERED YET FOR THIS UNIT */
            <div className="bg-white dark:bg-[#111827] rounded-2xl p-8 sm:p-12 text-center border border-dashed border-neutral-300 dark:border-neutral-800 space-y-4 animate-fadeIn">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 mx-auto flex items-center justify-center border border-sky-200/80 dark:border-sky-800 shadow-xs">
                <CalendarPlus className="w-8 h-8" strokeWidth={1.5} />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {language === 'ar' ? 'لسه مفيش أنشطة متسجلة للفريق ده' : 'No Events Set Yet for this Unit'}
                </h3>
                <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                  {t('no_events_found')}
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <Link
                  href={selectedUnitId ? `/events?unitId=${selectedUnitId}` : '/events'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200/80 dark:bg-[#1E293B] dark:hover:bg-neutral-700/80 text-neutral-800 dark:text-neutral-200 font-semibold text-xs transition-colors shadow-2xs border border-neutral-300 dark:border-neutral-700"
                >
                  <Calendar className="w-4 h-4 text-sky-500" />
                  <span>{t('back_to_events')}</span>
                </Link>
                {canTakeAttendance && (
                  <button
                    onClick={() => setIsNewEventModalOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs transition-colors shadow-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('set_event_now')}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 4. SLEEK STATS SUMMARY BAR (WHEN AN EVENT IS ACTIVE) */}
          {activeEvent && (
            <div className="bg-white dark:bg-[#111827] rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 border border-neutral-200 dark:border-neutral-800/80 flex flex-wrap items-center justify-between gap-3 sm:gap-4 shadow-none">
              <div className="flex flex-wrap items-center gap-3 sm:gap-6 divide-x rtl:divide-x-reverse divide-neutral-200 dark:divide-neutral-800/80 text-xs">
                {/* Enrolled Total */}
                <div className="flex items-center gap-2">
                  <span className="text-neutral-500 dark:text-neutral-400 font-medium">
                    {language === 'ar' ? 'أعضاء الفريق' : 'Enrolled'}
                  </span>
                  <span className="text-sm sm:text-base font-bold font-mono text-neutral-900 dark:text-neutral-100 tabular-nums">
                    <bdi>{stats.total}</bdi>
                  </span>
                </div>

                {/* Present */}
                <div className="ps-3 sm:ps-6 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="text-neutral-500 dark:text-neutral-400 font-medium">{t('present_count')}</span>
                  <span className="text-sm sm:text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    <bdi>{stats.present}</bdi>
                  </span>
                  <span className="text-[11px] font-mono text-neutral-400">
                    ({stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : 0}%)
                  </span>
                </div>

                {/* Absent */}
                <div className="ps-4 sm:ps-6 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-neutral-500 dark:text-neutral-400 font-medium">{t('absent_count')}</span>
                  <span className="text-sm sm:text-base font-bold font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                    <bdi>{stats.absent}</bdi>
                  </span>
                </div>

                {/* Excused / Late */}
                <div className="ps-4 sm:ps-6 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                  <span className="text-neutral-500 dark:text-neutral-400 font-medium">
                    {t('excused_count')} / {t('late_count')}
                  </span>
                  <span className="text-sm sm:text-base font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                    <bdi>{stats.excused}</bdi>
                  </span>
                  <span className="text-xs font-mono text-neutral-400">+<bdi>{stats.late}</bdi></span>
                </div>
              </div>

              {/* Attendance Rate */}
              <div className="flex items-center gap-3 ms-auto">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">{t('attendance_rate')}</span>
                <span className="text-base sm:text-lg font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                  <bdi>{stats.rate}%</bdi>
                </span>
                {stats.unselected > 0 && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-[#1E293B] text-neutral-500 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700/60">
                    {stats.unselected} {language === 'ar' ? 'متبقي' : 'pending'}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 5. SEARCH & QUICK STATUS FILTER BAR */}
          {activeEvent && (
            <div className="bg-white dark:bg-[#111827] rounded-xl p-3 border border-neutral-200 dark:border-neutral-800/80 shadow-none space-y-2.5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                {/* Search Input */}
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setSearchQuery('');
                    }}
                    placeholder={
                      language === 'ar'
                        ? 'ابحث بالاسم أو الكود...'
                        : 'Search by name or code...'
                    }
                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl ps-9 pe-9 py-2 text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 rounded-lg transition-colors cursor-pointer"
                      title={language === 'ar' ? 'مسح البحث' : 'Clear search'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Match Counter Badge */}
                {(searchQuery.trim() || statusFilter !== 'all') && (
                  <div className="flex items-center justify-between sm:justify-start gap-2 text-xs shrink-0 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 font-medium">
                    <span>
                      {language === 'ar'
                        ? `ظاهر: ${filteredMembers.length} من ${activeMembers.length}`
                        : `Matches: ${filteredMembers.length} of ${activeMembers.length}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setStatusFilter('all');
                      }}
                      className="text-[11px] underline hover:no-underline text-sky-600 dark:text-sky-400 cursor-pointer ms-1"
                    >
                      {language === 'ar' ? 'الكل' : 'Reset'}
                    </button>
                  </div>
                )}
              </div>

              {/* Status Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar text-xs">
                <span className="text-[11px] text-neutral-400 shrink-0 me-1">
                  {language === 'ar' ? 'الحالة:' : 'Filter Status:'}
                </span>

                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-neutral-800 text-white dark:bg-neutral-200 dark:text-neutral-900 font-semibold shadow-2xs'
                      : 'bg-neutral-100 dark:bg-[#1E293B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  {language === 'ar' ? `الكل (${activeMembers.length})` : `All (${activeMembers.length})`}
                </button>

                {stats.unselected > 0 && (
                  <button
                    type="button"
                    onClick={() => setStatusFilter('unselected')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      statusFilter === 'unselected'
                        ? 'bg-sky-600 text-white font-semibold shadow-2xs'
                        : 'bg-neutral-100 dark:bg-[#1E293B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                    <span>{language === 'ar' ? `لسه ماتسجلش (${stats.unselected})` : `Pending (${stats.unselected})`}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setStatusFilter('present')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    statusFilter === 'present'
                      ? 'bg-emerald-600 text-white font-semibold shadow-2xs'
                      : 'bg-neutral-100 dark:bg-[#1E293B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>{language === 'ar' ? `حاضر (${stats.present})` : `Present (${stats.present})`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter('absent')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    statusFilter === 'absent'
                      ? 'bg-rose-600 text-white font-semibold shadow-2xs'
                      : 'bg-neutral-100 dark:bg-[#1E293B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                  <span>{language === 'ar' ? `غائب (${stats.absent})` : `Absent (${stats.absent})`}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStatusFilter('excused_late')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    statusFilter === 'excused_late'
                      ? 'bg-amber-600 text-white font-semibold shadow-2xs'
                      : 'bg-neutral-100 dark:bg-[#1E293B] text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>{language === 'ar' ? `معتذر/متأخر (${stats.excused + stats.late})` : `Excused/Late (${stats.excused + stats.late})`}</span>
                </button>
              </div>
            </div>
          )}

          {/* 6. ROSTER MEMBERS INSIDE THE ACTIVE EVENT */}
          {activeEvent && (
            <div className="space-y-4">
              {groupedScouts.length === 0 ? (
                <div className="bg-white dark:bg-[#111827] rounded-xl p-8 sm:p-12 text-center border border-dashed border-neutral-300 dark:border-neutral-800 space-y-3 animate-fadeIn">
                  <div className="w-12 h-12 rounded-2xl bg-neutral-100 dark:bg-[#1E293B] text-neutral-400 mx-auto flex items-center justify-center border border-neutral-200 dark:border-neutral-700">
                    <Search className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {searchQuery
                        ? language === 'ar'
                          ? `مفيش كشاف بالاسم أو الكود "${searchQuery}"`
                          : `No scouts matching "${searchQuery}"`
                        : language === 'ar'
                        ? 'مفيش كشافة هنا'
                        : 'No scouts in this category'}
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {language === 'ar'
                        ? 'جرب تكتب اسم تاني أو شيل الفلتر'
                        : 'Try searching with another name or reset filters'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{language === 'ar' ? 'اعرض كل الكشافة' : 'Show All Scouts'}</span>
                  </button>
                </div>
              ) : (
                groupedScouts.map((group, gIdx) => (
                <div
                  key={gIdx}
                  className="bg-white dark:bg-[#111827] rounded-xl border border-neutral-200 dark:border-neutral-800/80 overflow-hidden shadow-none"
                >
                  {/* Patrol Header */}
                  <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#161F30] border-b border-neutral-200/80 dark:border-neutral-800/80 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-500" />
                      <h3 className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100" dir="auto">
                        {group.patrolName}
                      </h3>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        ({group.members.length} {language === 'ar' ? 'كشاف' : 'scouts'})
                      </span>
                    </div>
                  </div>

                  {/* VIEW MODE 1: Table List View */}
                  {rosterViewMode === 'list' && (
                    <div className="divide-y divide-neutral-200/80 dark:divide-neutral-800/60">
                      {group.members.map((member) => {
                        const current = records[member.id];
                        const currentStatus: AttendanceStatus = current?.status || 'absent';

                        return (
                          <div
                            key={member.id}
                            className="h-auto sm:h-14 px-4 py-2.5 hover:bg-neutral-50/80 dark:hover:bg-[#1E293B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors"
                          >
                            {/* Member Details */}
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-[#1E293B] text-neutral-700 dark:text-neutral-200 flex items-center justify-center text-xs font-bold shrink-0 border border-neutral-200/60 dark:border-neutral-700/50">
                                {member.full_name_ar?.charAt(0) || 'ك'}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate" dir="auto">
                                    <bdi>{language === 'ar' ? member.full_name_ar : (member.full_name_en || member.full_name_ar)}</bdi>
                                  </span>
                                  <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                                    <bdi>{member.member_code}</bdi>
                                  </span>
                                </div>
                                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate" dir="auto">
                                  <bdi>{member.academic_year || '—'}</bdi> &bull; <bdi>{member.school_or_college || '—'}</bdi>
                                </div>
                              </div>
                            </div>

                            {/* Unified Compact Segmented Radio-Group Control */}
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
                              <div
                                role="radiogroup"
                                aria-label={`Attendance for ${member.full_name_ar}`}
                                className="w-full sm:w-auto grid grid-cols-4 sm:inline-flex p-0.5 rounded-xl sm:rounded-lg bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200/90 dark:border-neutral-800 shrink-0"
                              >
                                {/* Present */}
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={currentStatus === 'present'}
                                  onClick={() => handleStatusChange(member.id, 'present')}
                                  className={`px-1.5 sm:px-2.5 py-2 sm:py-1 text-xs rounded-lg sm:rounded-md flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                                    currentStatus === 'present'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40 shadow-xs font-semibold'
                                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-white/60 dark:hover:bg-neutral-800/50 border border-transparent'
                                  }`}
                                  title={t('status_present')}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t('status_present')}</span>
                                </button>

                                {/* Absent */}
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={currentStatus === 'absent'}
                                  onClick={() => handleStatusChange(member.id, 'absent')}
                                  className={`px-1.5 sm:px-2.5 py-2 sm:py-1 text-xs rounded-lg sm:rounded-md flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                                    currentStatus === 'absent'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/40 shadow-xs font-semibold'
                                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-white/60 dark:hover:bg-neutral-800/50 border border-transparent'
                                  }`}
                                  title={t('status_absent')}
                                >
                                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t('status_absent')}</span>
                                </button>

                                {/* Excused */}
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={currentStatus === 'excused'}
                                  onClick={() => handleStatusChange(member.id, 'excused')}
                                  className={`px-1.5 sm:px-2.5 py-2 sm:py-1 text-xs rounded-lg sm:rounded-md flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                                    currentStatus === 'excused'
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/40 shadow-xs font-semibold'
                                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-white/60 dark:hover:bg-neutral-800/50 border border-transparent'
                                  }`}
                                  title={t('status_excused')}
                                >
                                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t('status_excused')}</span>
                                </button>

                                {/* Late */}
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={currentStatus === 'late'}
                                  onClick={() => handleStatusChange(member.id, 'late')}
                                  className={`px-1.5 sm:px-2.5 py-2 sm:py-1 text-xs rounded-lg sm:rounded-md flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                                    currentStatus === 'late'
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs font-semibold'
                                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:bg-white/60 dark:hover:bg-neutral-800/50 border border-transparent'
                                  }`}
                                  title={t('status_late')}
                                >
                                  <Clock className="w-3.5 h-3.5 shrink-0" />
                                  <span>{t('status_late')}</span>
                                </button>
                              </div>

                              {/* Excuse Reason / Scanned Notes Input */}
                              {(currentStatus === 'excused' || Boolean(current?.notes)) && (
                                <div className="w-full sm:w-56 animate-fadeIn">
                                  <input
                                    type="text"
                                    placeholder={
                                      language === 'ar'
                                        ? currentStatus === 'excused'
                                          ? 'سبب الاعتذار...'
                                          : 'ملاحظات...'
                                        : currentStatus === 'excused'
                                        ? 'Excuse reason...'
                                        : 'Notes...'
                                    }
                                    value={current?.notes || ''}
                                    onChange={(e) => handleNotesChange(member.id, e.target.value)}
                                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-amber-500/40 rounded-lg px-2.5 py-1 text-xs text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                    dir="auto"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* VIEW MODE 2: Card Grid View */}
                  {rosterViewMode === 'grid' && (
                    <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {group.members.map((member) => {
                        const current = records[member.id];
                        const currentStatus: AttendanceStatus = current?.status || 'absent';

                        return (
                          <div
                            key={member.id}
                            className="p-3.5 rounded-xl bg-neutral-50 dark:bg-[#161F30] border border-neutral-200/80 dark:border-neutral-800/80 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <div className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate" dir="auto">
                                <bdi>{language === 'ar' ? member.full_name_ar : (member.full_name_en || member.full_name_ar)}</bdi>
                              </div>
                              <span className="text-[11px] font-mono text-neutral-400">
                                <bdi>{member.member_code}</bdi>
                              </span>
                            </div>

                            {/* Segmented radio control */}
                            <div
                              role="radiogroup"
                              aria-label={`Attendance for ${member.full_name_ar}`}
                              className="inline-flex p-0.5 rounded-lg bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200/90 dark:border-neutral-800 w-full justify-between"
                            >
                              <button
                                type="button"
                                role="radio"
                                aria-checked={currentStatus === 'present'}
                                onClick={() => handleStatusChange(member.id, 'present')}
                                className={`flex-1 py-1 text-xs rounded-md text-center transition-all cursor-pointer ${
                                  currentStatus === 'present'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40 shadow-xs font-semibold'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 border border-transparent'
                                }`}
                              >
                                {t('status_present')}
                              </button>
                              <button
                                type="button"
                                role="radio"
                                aria-checked={currentStatus === 'absent'}
                                onClick={() => handleStatusChange(member.id, 'absent')}
                                className={`flex-1 py-1 text-xs rounded-md text-center transition-all cursor-pointer ${
                                  currentStatus === 'absent'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/40 shadow-xs font-semibold'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 border border-transparent'
                                }`}
                              >
                                {t('status_absent')}
                              </button>
                              <button
                                type="button"
                                role="radio"
                                aria-checked={currentStatus === 'excused'}
                                onClick={() => handleStatusChange(member.id, 'excused')}
                                className={`flex-1 py-1 text-xs rounded-md text-center transition-all cursor-pointer ${
                                  currentStatus === 'excused'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/40 shadow-xs font-semibold'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 border border-transparent'
                                }`}
                              >
                                {t('status_excused')}
                              </button>
                              <button
                                type="button"
                                role="radio"
                                aria-checked={currentStatus === 'late'}
                                onClick={() => handleStatusChange(member.id, 'late')}
                                className={`flex-1 py-1 text-xs rounded-md text-center transition-all cursor-pointer ${
                                  currentStatus === 'late'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs font-semibold'
                                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 border border-transparent'
                                }`}
                              >
                                {t('status_late')}
                              </button>
                            </div>

                            {/* Dynamic excuse reason / scanned notes input */}
                            {(currentStatus === 'excused' || Boolean(current?.notes)) && (
                              <input
                                type="text"
                                placeholder={
                                  language === 'ar'
                                    ? currentStatus === 'excused'
                                      ? 'سبب الاعتذار...'
                                      : 'ملاحظات...'
                                    : currentStatus === 'excused'
                                    ? 'Excuse reason...'
                                    : 'Notes...'
                                }
                                value={current?.notes || ''}
                                onChange={(e) => handleNotesChange(member.id, e.target.value)}
                                className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-amber-500/40 rounded-lg px-2.5 py-1 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                dir="auto"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )))}
            </div>
          )}
        </>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: CREATE / SET NEW EVENT */}
      {/* ========================================================================= */}
      {isNewEventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-2xl animate-scaleUp">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/60 dark:bg-[#161F30]/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center border border-sky-500/20">
                  <CalendarPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                    {t('create_event')}
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {language === 'ar'
                      ? `نشاط جديد وتاريخه لفريق ${currentUnitObj?.name_ar || ''}`
                      : `Set event with date for unit ${currentUnitObj?.name_en || ''}`}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewEventModalOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateEvent} className="p-5 space-y-4">
              {/* Event Presets Chips */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{language === 'ar' ? 'اختيارات سريعة:' : 'Quick Presets:'}</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EVENT_PRESETS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setNewEventTitle(language === 'ar' ? preset.ar : preset.en);
                        setNewEventType(preset.type);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-neutral-100 hover:bg-neutral-200/70 dark:bg-[#1E293B] dark:hover:bg-neutral-700/80 text-neutral-700 dark:text-neutral-300 border border-neutral-200/60 dark:border-neutral-700/50 transition-colors cursor-pointer"
                    >
                      {language === 'ar' ? preset.ar : preset.en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Event Title */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_name')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder={language === 'ar' ? 'زي: اجتماع الجمعة' : 'e.g. Weekly Friday Meeting'}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              {/* Date & Type Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Event Date */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {t('event_date')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
                  />
                </div>

                {/* Event Type */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {t('event_type')}
                  </label>
                  <select
                    value={newEventType}
                    onChange={(e) => setNewEventType(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
                  >
                    <option value="meeting" className="dark:bg-[#111827]">{t('type_meeting')}</option>
                    <option value="camp" className="dark:bg-[#111827]">{t('type_camp')}</option>
                    <option value="trip" className="dark:bg-[#111827]">{t('type_trip')}</option>
                    <option value="service" className="dark:bg-[#111827]">{t('type_service')}</option>
                    <option value="competition" className="dark:bg-[#111827]">{t('type_competition')}</option>
                    <option value="celebration" className="dark:bg-[#111827]">{t('type_celebration')}</option>
                    <option value="other" className="dark:bg-[#111827]">{t('type_other')}</option>
                  </select>
                </div>
              </div>

              {/* Location (Optional) */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_location')} <span className="text-neutral-400 text-[10px]">({language === 'ar' ? 'اختياري' : 'Optional'})</span>
                </label>
                <input
                  type="text"
                  value={newEventLocation}
                  onChange={(e) => setNewEventLocation(e.target.value)}
                  placeholder={language === 'ar' ? 'زي: حوش الكنيسة، أرض المعسكر...' : 'e.g. Church Court, Scout Ground...'}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              {/* Notes (Optional) */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_notes')} <span className="text-neutral-400 text-[10px]">({language === 'ar' ? 'اختياري' : 'Optional'})</span>
                </label>
                <textarea
                  rows={2}
                  value={newEventNotes}
                  onChange={(e) => setNewEventNotes(e.target.value)}
                  placeholder={language === 'ar' ? 'أي تفاصيل أو ملاحظات للنشاط...' : 'Special notes or instructions...'}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              {/* Modal Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsNewEventModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isCreatingEvent}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isCreatingEvent ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>{language === 'ar' ? 'إضافة النشاط وابدأ الحضور' : 'Create Event & Start Roll-Call'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: EDIT EVENT */}
      {/* ========================================================================= */}
      {isEditEventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-2xl animate-scaleUp">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between bg-neutral-50/60 dark:bg-[#161F30]/60">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-500" />
                <h3 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                  {t('edit_event')}
                </h3>
              </div>
              <button
                onClick={() => setIsEditEventModalOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleEditEvent} className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_name')}
                </label>
                <input
                  type="text"
                  required
                  value={editEventTitle}
                  onChange={(e) => setEditEventTitle(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {t('event_date')}
                  </label>
                  <input
                    type="date"
                    required
                    value={editEventDate}
                    onChange={(e) => setEditEventDate(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {t('event_type')}
                  </label>
                  <select
                    value={editEventType}
                    onChange={(e) => setEditEventType(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500 cursor-pointer"
                  >
                    <option value="meeting" className="dark:bg-[#111827]">{t('type_meeting')}</option>
                    <option value="camp" className="dark:bg-[#111827]">{t('type_camp')}</option>
                    <option value="trip" className="dark:bg-[#111827]">{t('type_trip')}</option>
                    <option value="service" className="dark:bg-[#111827]">{t('type_service')}</option>
                    <option value="competition" className="dark:bg-[#111827]">{t('type_competition')}</option>
                    <option value="celebration" className="dark:bg-[#111827]">{t('type_celebration')}</option>
                    <option value="other" className="dark:bg-[#111827]">{t('type_other')}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_location')}
                </label>
                <input
                  type="text"
                  value={editEventLocation}
                  onChange={(e) => setEditEventLocation(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {t('event_notes')}
                </label>
                <textarea
                  rows={2}
                  value={editEventNotes}
                  onChange={(e) => setEditEventNotes(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-[#0B0F17] border border-neutral-200 dark:border-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  dir="auto"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsEditEventModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'حفظ التعديلات' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL: AI TAMAM PHOTO SCANNER (GEMINI VISION) */}
      {/* ========================================================================= */}
      {isScanModalOpen && activeEvent && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center pt-3 pb-3 px-2.5 sm:p-4 bg-black/65 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] w-full max-w-3xl max-h-[92dvh] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col animate-scaleUp">
            {/* Modal Header */}
            <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between bg-gradient-to-r from-violet-500/10 via-indigo-500/5 to-transparent dark:from-violet-500/15 dark:via-indigo-500/5 dark:to-transparent shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-neutral-900 dark:text-neutral-100">
                    {language === 'ar'
                      ? 'قراءة كشوف التمام بالـ AI (Gemini)'
                      : 'Scan Tamam Attendance Sheets (Gemini AI)'}
                  </h3>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {language === 'ar'
                      ? `صور أو ارفع ورق تمام ${currentUnitObj?.name_ar || 'الفريق'} لنشاط "${activeEvent.session_title}"`
                      : `Take or upload photos of Tamam sheets for all patrols in ${currentUnitObj?.name_en || 'the unit'} for "${activeEvent.session_title}"`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsScanModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto flex-1">
              {/* Camera Capture + Multi-Upload Controls (First at top for instant mobile access) */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                <label className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-2.5 p-3 sm:p-4 rounded-xl border-2 border-dashed border-violet-300 dark:border-violet-800/80 bg-violet-50/60 dark:bg-violet-950/20 hover:bg-violet-100/60 dark:hover:bg-violet-900/30 text-violet-800 dark:text-violet-300 cursor-pointer transition-colors">
                  <Camera className="w-5 h-5 shrink-0" />
                  <div className="text-center sm:text-start">
                    <div className="text-xs font-bold">
                      {language === 'ar' ? 'تصوير بالكاميرا' : 'Take Photo with Camera'}
                    </div>
                    <div className="text-[10px] opacity-80 hidden sm:block">
                      {language === 'ar'
                        ? 'صوّر كشف طليعة وأضف التالي بسهولة'
                        : 'Snap a patrol Tamam sheet one by one'}
                    </div>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      handleScanFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>

                <label className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-2.5 p-3 sm:p-4 rounded-xl border-2 border-dashed border-sky-300 dark:border-sky-800/80 bg-sky-50/60 dark:bg-sky-950/20 hover:bg-sky-100/60 dark:hover:bg-sky-900/30 text-sky-800 dark:text-sky-300 cursor-pointer transition-colors">
                  <Upload className="w-5 h-5 shrink-0" />
                  <div className="text-center sm:text-start">
                    <div className="text-xs font-bold">
                      {language === 'ar' ? 'رفع صور التمام' : 'Upload Tamam Photos (Multiple)'}
                    </div>
                    <div className="text-[10px] opacity-80 hidden sm:block">
                      {language === 'ar'
                        ? 'اختار صور تمام كل الطلائع مرة واحدة'
                        : 'Select photos of all patrol sheets at once'}
                    </div>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleScanFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {/* Uploaded Thumbnails Preview */}
              {scanImages.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-violet-500" />
                      <span>
                        {language === 'ar'
                          ? `الصور المرفقة (${scanImages.length} ورقة تمام)`
                          : `Attached Photos (${scanImages.length} Tamam sheet${scanImages.length > 1 ? 's' : ''})`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setScanImages([]);
                        setScanResponse(null);
                      }}
                      className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      {language === 'ar' ? 'مسح كل الصور' : 'Clear all photos'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {scanImages.map((img, idx) => (
                      <div
                        key={img.id}
                        className="relative group rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-[#0B0F17] aspect-[3/4]"
                      >
                        <img
                          src={img.previewUrl}
                          alt={img.fileName}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 start-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-mono">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveScanImage(img.id)}
                          className="absolute top-1 end-1 p-1 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white shadow-xs cursor-pointer"
                          title={language === 'ar' ? 'حذف الصورة' : 'Remove photo'}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Scan Options */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                <label className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSubColumnsInNotes}
                    onChange={(e) => setIncludeSubColumnsInNotes(e.target.checked)}
                    className="rounded border-neutral-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                  />
                  <span>
                    {language === 'ar'
                      ? 'تضمين علامات (قداس / مدارس أحد / الزي) في الملاحظات'
                      : 'Include Mass / Sunday School / Uniform marks in notes'}
                  </span>
                </label>

                <label className="flex items-center gap-2 text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceExistingMarks}
                    onChange={(e) => setReplaceExistingMarks(e.target.checked)}
                    className="rounded border-neutral-300 text-violet-600 focus:ring-violet-500 cursor-pointer"
                  />
                  <span>
                    {language === 'ar'
                      ? 'استبدال التحضير المسجل مسبقاً للمطابقين'
                      : 'Overwrite existing marks for matched scouts'}
                  </span>
                </label>
              </div>

              {/* Gemini API Key Status / Input (Moved below upload controls for fast mobile access) */}
              <div className="rounded-xl p-2.5 sm:p-3 bg-neutral-50 dark:bg-[#0B0F17] border border-neutral-200/80 dark:border-neutral-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <KeyRound className="w-4 h-4 text-violet-500 shrink-0" />
                    {hasServerGeminiKey && !userGeminiApiKey ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {language === 'ar'
                          ? 'مفتاح Gemini شغال على السيرفر'
                          : 'Gemini AI key configured on server'}
                      </span>
                    ) : userGeminiApiKey.trim() ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {language === 'ar'
                          ? 'شغال بمفتاح Gemini المحفوظ عندك'
                          : 'Using your saved Gemini API key'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {language === 'ar'
                          ? 'مطلوب مفتاح Gemini API'
                          : 'Gemini API key required (or set GEMINI_API_KEY on server)'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowApiKeyInput((v) => !v)}
                    className="text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    {showApiKeyInput
                      ? language === 'ar'
                        ? 'إخفاء المفتاح'
                        : 'Hide API key input'
                      : language === 'ar'
                      ? 'إضافة / تغيير مفتاح Gemini API'
                      : 'Enter / Change Gemini API Key'}
                  </button>
                </div>

                {(showApiKeyInput || (!hasServerGeminiKey && !userGeminiApiKey.trim())) && (
                  <div className="pt-1 space-y-1.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="password"
                        value={userGeminiApiKey}
                        onChange={(e) => handleSaveUserApiKey(e.target.value)}
                        placeholder={
                          language === 'ar'
                            ? 'الصق مفتاح Gemini API هنا (AIza...)'
                            : 'Paste your Gemini API key here (AIza...)'
                        }
                        className="flex-1 bg-white dark:bg-[#111827] border border-neutral-300 dark:border-neutral-700 rounded-lg px-3 py-1.5 text-xs font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-violet-500"
                        dir="ltr"
                      />
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg text-[11px] font-medium bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors text-center shrink-0"
                      >
                        {language === 'ar' ? 'الحصول على مفتاح Gemini' : 'Get Gemini API Key'}
                      </a>
                    </div>
                    <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      {language === 'ar'
                        ? 'المفتاح بيتحفظ على جهازك بس وبيستخدم لقراءة صور التمام.'
                        : 'Saved locally in your browser and used only to analyze uploaded Tamam photos via Gemini Vision.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Error Banner */}
              {scanError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Scan Button */}
              {scanImages.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunTamamScan}
                    disabled={isScanningTamam}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 text-white shadow-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {isScanningTamam ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>
                          {language === 'ar'
                            ? 'بنقرأ كشوف التمام ونطابق الأسماء...'
                            : 'Scanning Tamam sheets & matching scouts...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <ScanLine className="w-4 h-4" />
                        <span>
                          {language === 'ar'
                            ? `اقرأ الحضور من ${scanImages.length} صورة`
                            : `Scan & Extract Attendance (${scanImages.length} photo${scanImages.length > 1 ? 's' : ''})`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Scanned Results Preview & Quick Inline Adjustment */}
              {scanResponse && (
                <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-[#1E293B] font-bold text-neutral-800 dark:text-neutral-200">
                        {language === 'ar'
                          ? `تمت مطابقة ${scanResponse.results.length} كشاف`
                          : `Matched ${scanResponse.results.length} scouts`}
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold">
                        {language === 'ar' ? 'حاضر:' : 'Present:'} {scanResponse.summary.presentCount}
                      </span>
                      <span className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-400 font-semibold">
                        {language === 'ar' ? 'غائب:' : 'Absent:'} {scanResponse.summary.absentCount}
                      </span>
                      {(scanResponse.summary.excusedCount > 0 || scanResponse.summary.lateCount > 0) && (
                        <span className="px-2 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 font-semibold">
                          {language === 'ar' ? 'معتذر/متأخر:' : 'Excused/Late:'}{' '}
                          {scanResponse.summary.excusedCount + scanResponse.summary.lateCount}
                        </span>
                      )}
                    </div>

                    {scanResponse.patrolsDetected.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {scanResponse.patrolsDetected.map((pat, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20"
                          >
                            {pat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Preview Table */}
                  {scanResponse.results.length > 0 ? (
                    <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
                      {scanResponse.results.map((row) => (
                        <div
                          key={row.memberId}
                          className="p-2.5 bg-white dark:bg-[#0B0F17]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                                {row.full_name_ar}
                              </span>
                              {row.patrol_name_ar && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-[#1E293B] text-neutral-500 dark:text-neutral-400 shrink-0">
                                  {row.patrol_name_ar}
                                </span>
                              )}
                              {row.confidence !== 'high' && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                                  {language === 'ar' ? 'تطابق تقريبي' : 'Verify match'}
                                </span>
                              )}
                            </div>
                            <input
                              type="text"
                              value={row.notes}
                              onChange={(e) => handleUpdatePreviewRowNotes(row.memberId, e.target.value)}
                              placeholder={language === 'ar' ? 'ملاحظات...' : 'Notes...'}
                              className="mt-1 w-full bg-neutral-50 dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800 rounded-md px-2 py-0.5 text-[11px] text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-1 focus:ring-violet-500"
                              dir="auto"
                            />
                          </div>

                          <div className="inline-flex p-0.5 rounded-lg bg-neutral-100 dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800 shrink-0">
                            {(
                              [
                                { id: 'present', ar: 'حاضر', en: 'Present', activeCls: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold' },
                                { id: 'absent', ar: 'غائب', en: 'Absent', activeCls: 'bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold' },
                                { id: 'excused', ar: 'معتذر', en: 'Excused', activeCls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold' },
                                { id: 'late', ar: 'متأخر', en: 'Late', activeCls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleUpdatePreviewRowStatus(row.memberId, opt.id)}
                                className={`px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                                  row.status === opt.id
                                    ? opt.activeCls
                                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                                }`}
                              >
                                {language === 'ar' ? opt.ar : opt.en}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                      {language === 'ar'
                        ? 'ملقيناش أسماء من الفريق ده في الصور. اتأكد إن الصور واضحة وإن النشاط للفريق الصح.'
                        : 'No rows in the uploaded photos matched scouts in this unit. Make sure the photos are clear and belong to the selected unit.'}
                    </div>
                  )}

                  {/* Unmatched rows notice */}
                  {scanResponse.unmatchedRows.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {language === 'ar'
                            ? `أسماء متطابقتش تلقائي (${scanResponse.unmatchedRows.length}) — راجعهم يدوي:`
                            : `Unmatched scanned rows (${scanResponse.unmatchedRows.length}) — please verify manually:`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {scanResponse.unmatchedRows.map((u, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-white/80 dark:bg-[#111827] border border-amber-300/60 dark:border-amber-800/60"
                          >
                            {u.scannedNameAr} ({u.status})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/60 dark:bg-[#161F30]/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsScanModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                {language === 'ar' ? 'إغلاق' : 'Close'}
              </button>

              {scanResponse && scanResponse.results.length > 0 && (
                <button
                  type="button"
                  onClick={handleApplyScannedAttendance}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {language === 'ar'
                      ? `تطبيق الحضور على الكشف (${scanResponse.results.length})`
                      : `Apply to Attendance Page for Manual Editing (${scanResponse.results.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center">
          <RefreshCw className="w-6 h-6 animate-spin text-sky-500 mx-auto" />
        </div>
      }
    >
      <AttendancePageContent />
    </Suspense>
  );
}
