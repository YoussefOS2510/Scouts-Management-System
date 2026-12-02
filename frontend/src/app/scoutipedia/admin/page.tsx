'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import { useLanguage } from '@/lib/LanguageContext';
import {
  BookOpen,
  Settings,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Archive,
  Trash2,
  Eye,
  Clock,
  Users,
  FileText,
  Play,
  AlertCircle,
  Loader2,
  Filter,
  ShieldAlert,
  BarChart3,
  Calendar,
  UserCheck,
  RotateCcw,
  Plus,
  Check,
  Edit3,
  Sliders,
  CheckSquare,
  Tag,
  X,
  CalendarDays,
  Upload,
  Download,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Lock,
  Unlock,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

type ContentStatus = 'draft' | 'published' | 'rejected' | 'archived';
type AdminTab = 'dashboard' | 'pending' | 'rotation' | 'categories' | 'videos' | 'pdfs' | 'guides';

interface ContentItem {
  id: string;
  content_type: 'video' | 'pdf';
  title: string;
  description?: string | null;
  category_id?: string | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  target_audience?: 'all' | 'specific';
  unit_id?: number | null;
  unit_name_ar?: string | null;
  unit_name_en?: string | null;
  status: ContentStatus;
  created_by?: string | null;
  creator_name?: string | null;
  created_at: string;
}

interface GuideItem {
  id: string;
  title: string;
  description?: string | null;
  category_id?: string | null;
  category_name_ar?: string | null;
  category_name_en?: string | null;
  difficulty: 'easy' | 'medium' | 'hard';
  target_audience?: 'all' | 'specific';
  unit_id?: number | null;
  unit_name_ar?: string | null;
  unit_name_en?: string | null;
  status: ContentStatus;
  created_by?: string | null;
  creator_name?: string | null;
  created_at: string;
}

interface ReviewerRotationItem {
  id: number;
  user_id: string;
  rotation_order: number;
  week_start: string | null;
  week_end: string | null;
  is_active: boolean;
  user_email?: string;
  user_full_name?: string;
  is_current_week?: boolean;
  is_next_week?: boolean;
  week_label?: string;
}

interface ScoutipediaCategoryItem {
  id: string;
  name_ar: string;
  name_en: string;
  icon: string;
  description_ar?: string | null;
  description_en?: string | null;
  sort_order?: number;
}

interface ChecklistItem {
  id: number;
  title_ar: string;
  title_en: string;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
}

interface TemplateFileConfig {
  file_url: string;
  file_name: string;
  file_size?: number;
  uploaded_at?: string;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return '';
  try {
    return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(dateStr));
  } catch { return ''; }
}

function StatusBadge({ status, isAr }: { status: ContentStatus; isAr: boolean }) {
  const map: Record<ContentStatus, { label: string; labelAr: string; classes: string }> = {
    draft:     { label: 'Pending Review', labelAr: 'قيد المراجعة', classes: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800' },
    published: { label: 'Published',      labelAr: 'منشور',         classes: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' },
    rejected:  { label: 'Rejected',       labelAr: 'مرفوض',         classes: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800' },
    archived:  { label: 'Archived',       labelAr: 'مؤرشف',         classes: 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-400 dark:border-neutral-700' },
  };
  const cfg = map[status] || map.draft;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cfg.classes}`}>
      {isAr ? cfg.labelAr : cfg.label}
    </span>
  );
}

function AudienceBadge({ target_audience, unitName, isAr }: { target_audience?: string; unitName?: string | null; isAr: boolean }) {
  if (target_audience === 'specific' && unitName) {
    return (
      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300">
        <Users className="w-3 h-3 mr-1" />
        {unitName}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-neutral-600 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400">
      {isAr ? 'جميع الوحدات' : 'All Units'}
    </span>
  );
}

export default function ScoutipediaAdminPage() {
  const { isSuperAdmin, isAuthReady, currentUser } = useAuth();
  const { language } = useLanguage();
  const isAr = language === 'ar';

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [allContent, setAllContent] = useState<ContentItem[]>([]);
  const [allGuides, setAllGuides] = useState<GuideItem[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Filter state for content tables
  const [statusFilter, setStatusFilter] = useState<ContentStatus | 'all'>('all');

  // Tab Customization Settings
  const defaultTabSettings: Record<string, { en: string; ar: string }> = {
    dashboard:  { en: 'Dashboard',            ar: 'لوحة التحكم' },
    pending:    { en: 'Pending Review',       ar: 'بانتظار المراجعة' },
    rotation:   { en: 'Reviewer Rotation',    ar: 'المناوبة الأسبوعية' },
    categories: { en: 'Categories',           ar: 'التصنيفات الكشفية' },
    videos:     { en: 'Videos',               ar: 'الفيديوهات' },
    pdfs:       { en: 'PDFs & Presentations', ar: 'ملفات وعروض PDF/PPT' },
    guides:     { en: 'Guides',               ar: 'الأدلة' },
  };
  const [tabSettings, setTabSettings] = useState<Record<string, { en: string; ar: string }>>(defaultTabSettings);
  const [isTabNamesModalOpen, setIsTabNamesModalOpen] = useState(false);
  const [editingTabSettings, setEditingTabSettings] = useState<Record<string, { en: string; ar: string }>>(defaultTabSettings);
  const [isSavingTabNames, setIsSavingTabNames] = useState(false);

  // Template File Management State
  const [templateFile, setTemplateFile] = useState<TemplateFileConfig | null>(null);
  const [isUploadingTemplate, setIsUploadingTemplate] = useState(false);
  const templateFileInputRef = useRef<HTMLInputElement>(null);

  // Categories State
  const [categories, setCategories] = useState<ScoutipediaCategoryItem[]>([]);
  const [newCatId, setNewCatId] = useState('');
  const [newCatNameAr, setNewCatNameAr] = useState('');
  const [newCatNameEn, setNewCatNameEn] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('🏕️');
  const [newCatDescAr, setNewCatDescAr] = useState('');
  const [newCatDescEn, setNewCatDescEn] = useState('');
  const [isAddingCategory, setIsAddingCategory] = useState(false);

  // Edit Category Modal State
  const [editingCategory, setEditingCategory] = useState<ScoutipediaCategoryItem | null>(null);
  const [isUpdatingCategory, setIsUpdatingCategory] = useState(false);

  // Checklist State
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newChecklistTextAr, setNewChecklistTextAr] = useState('');
  const [newChecklistTextEn, setNewChecklistTextEn] = useState('');
  const [newChecklistRequired, setNewChecklistRequired] = useState(false);
  const [isAddingChecklist, setIsAddingChecklist] = useState(false);

  // Checklist drag-to-reorder state
  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Checklist Verification Modal on Approval
  const [checklistModalItem, setChecklistModalItem] = useState<{ item: ContentItem | GuideItem; type: 'content' | 'guide' } | null>(null);
  const [checkedCriteria, setCheckedCriteria] = useState<Set<string>>(new Set());

  // Rejection Notes Modal State
  const [rejectionModalItem, setRejectionModalItem] = useState<{ item: ContentItem | GuideItem; type: 'content' | 'guide' } | null>(null);
  const [rejectionNotesText, setRejectionNotesText] = useState<string>('');
  const [isSubmittingRejection, setIsSubmittingRejection] = useState<boolean>(false);

  // Rotation dates editing
  const [editingRotationDateItem, setEditingRotationDateItem] = useState<{ id: number; user_id: string; week_start: string; week_end: string } | null>(null);

  // Weekly Reviewer Rotation state
  const [rotationData, setRotationData] = useState<{
    current_week_number: number;
    current_reviewer_user_id: string | null;
    rotation: ReviewerRotationItem[];
    available_users: any[];
  }>({
    current_week_number: 1,
    current_reviewer_user_id: null,
    rotation: [],
    available_users: [],
  });
  const [selectedUserToAdd, setSelectedUserToAdd] = useState<string>('');
  const [newUserStartDate, setNewUserStartDate] = useState<string>('');
  const [newUserEndDate, setNewUserEndDate] = useState<string>('');
  const [rotationLoading, setRotationLoading] = useState<boolean>(false);

  const userId = currentUser?.id || 'admin@scouts.org';

  const showFeedback = (type: 'success' | 'error', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const headers: HeadersInit = { 'x-user-id': userId };
      const [cRes, gRes, rRes, sRes, catRes, chkRes] = await Promise.all([
        fetch('/api/scoutipedia/content?limit=100', { cache: 'no-store', headers }).catch(() => null),
        fetch('/api/scoutipedia/guides?limit=100', { cache: 'no-store', headers }).catch(() => null),
        fetch('/api/scoutipedia/rotation', { cache: 'no-store' }).catch(() => null),
        fetch('/api/scoutipedia/settings', { cache: 'no-store' }).catch(() => null),
        fetch('/api/scoutipedia/categories', { cache: 'no-store' }).catch(() => null),
        fetch('/api/scoutipedia/checklist', { cache: 'no-store' }).catch(() => null),
      ]);

      if (cRes && cRes.ok) {
        const cData = await cRes.json();
        if (cData.success) setAllContent(cData.content || []);
      }
      if (gRes && gRes.ok) {
        const gData = await gRes.json();
        if (gData.success) setAllGuides(gData.guides || []);
      }
      if (rRes && rRes.ok) {
        const rData = await rRes.json();
        if (rData?.success) {
          setRotationData({
            current_week_number: rData.current_week_number || 1,
            current_reviewer_user_id: rData.current_reviewer_user_id || null,
            rotation: rData.rotation || [],
            available_users: rData.available_users || [],
          });
        }
      }
      if (sRes && sRes.ok) {
        const sData = await sRes.json();
        if (sData?.success) {
          if (sData?.tab_names) {
            setTabSettings(sData.tab_names);
            setEditingTabSettings(sData.tab_names);
          }
          setTemplateFile(sData.template_file || null);
        }
      }
      if (catRes && catRes.ok) {
        const catData = await catRes.json();
        if (catData?.success && Array.isArray(catData?.categories)) {
          setCategories(catData.categories);
        }
      }
      if (chkRes && chkRes.ok) {
        const chkData = await chkRes.json();
        if (chkData?.success && Array.isArray(chkData?.checklist)) {
          setChecklist(chkData.checklist);
        }
      }
    } catch (err: any) {
      setError(err?.message || (isAr ? 'تعذر تحميل البيانات' : 'Failed to load data'));
    } finally {
      setIsLoading(false);
    }
  }, [userId, isAr]);

  useEffect(() => {
    if (isAuthReady) fetchAll();
  }, [isAuthReady, fetchAll]);

  // Tab Renaming
  const handleSaveTabNames = async () => {
    setIsSavingTabNames(true);
    try {
      const res = await fetch('/api/scoutipedia/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tab_names: editingTabSettings }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save tab names');
      setTabSettings(editingTabSettings);
      setIsTabNamesModalOpen(false);
      showFeedback('success', isAr ? 'تم حفظ مسميات الأقسام بنجاح' : 'Tab names updated successfully');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error saving tab names');
    } finally {
      setIsSavingTabNames(false);
    }
  };

  // Template File Handlers
  const handleUploadTemplateFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingTemplate(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch('/api/scoutipedia/upload-file', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.success) {
        throw new Error(uploadData.error || 'Failed to upload template file');
      }

      const newTemplate = {
        file_url: uploadData.file_url,
        file_name: uploadData.file_name,
        file_size: uploadData.file_size_bytes,
        uploaded_at: new Date().toISOString(),
      };

      const setRes = await fetch('/api/scoutipedia/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template_file: newTemplate }),
      });
      const setData = await setRes.json();
      if (!setRes.ok || !setData.success) {
        throw new Error(setData.error || 'Failed to update template setting');
      }

      setTemplateFile(newTemplate);
      showFeedback('success', isAr ? 'تم تحديث قالب الكشافوبيديا بنجاح! سيتم تنزيل هذا الملف للقادة.' : 'Template file updated! Leaders will now download this file.');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error updating template file');
    } finally {
      setIsUploadingTemplate(false);
      if (templateFileInputRef.current) templateFileInputRef.current.value = '';
    }
  };

  const handleResetTemplate = async () => {
    if (!confirm(isAr ? 'هل تريد استعادة قالب الكشافوبيديا الافتراضي؟' : 'Reset to default built-in template?')) return;
    try {
      const res = await fetch('/api/scoutipedia/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_template' }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Reset failed');
      setTemplateFile(null);
      showFeedback('success', isAr ? 'تمت استعادة القالب الافتراضي بنجاح' : 'Reset to default template successfully');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error resetting template');
    }
  };

  // Categories Handlers
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatNameAr.trim() && !newCatNameEn.trim()) return;
    setIsAddingCategory(true);
    try {
      const arName = newCatNameAr.trim() || newCatNameEn.trim();
      const enName = newCatNameEn.trim() || newCatNameAr.trim();
      const generatedId = newCatId.trim() || enName.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const res = await fetch('/api/scoutipedia/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: generatedId,
          name_ar: arName,
          name_en: enName,
          icon: newCatIcon.trim() || '🏕️',
          description_ar: newCatDescAr.trim() || null,
          description_en: newCatDescEn.trim() || null,
          sort_order: categories.length + 1,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add category');
      showFeedback('success', isAr ? 'تمت إضافة التصنيف بنجاح' : 'Category added successfully');
      setNewCatId('');
      setNewCatNameAr('');
      setNewCatNameEn('');
      setNewCatDescAr('');
      setNewCatDescEn('');
      setNewCatIcon('🏕️');
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error adding category');
    } finally {
      setIsAddingCategory(false);
    }
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setIsUpdatingCategory(true);
    try {
      const res = await fetch('/api/scoutipedia/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingCategory),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update category');
      showFeedback('success', isAr ? 'تم تعديل بيانات التصنيف بنجاح' : 'Category updated successfully');
      setEditingCategory(null);
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error updating category');
    } finally {
      setIsUpdatingCategory(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!confirm(isAr ? 'هل أنت متأكد من حذف هذا التصنيف؟' : 'Are you sure you want to delete this category?')) return;
    try {
      const res = await fetch(`/api/scoutipedia/categories?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to delete category');
      showFeedback('success', isAr ? 'تم حذف التصنيف بنجاح' : 'Category deleted successfully');
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error deleting category');
    }
  };

  // Checklist Handlers (Arabic and English are optional alone)
  const handleAddChecklistItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const titleAr = newChecklistTextAr.trim();
    const titleEn = newChecklistTextEn.trim();
    if (!titleAr && !titleEn) return;

    setIsAddingChecklist(true);
    try {
      const res = await fetch('/api/scoutipedia/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_item',
          title_ar: titleAr,
          title_en: titleEn,
          is_required: newChecklistRequired,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add checklist item');

      // Update state IMMEDIATELY so the new item displays on screen without delay!
      if (Array.isArray(data.checklist)) {
        setChecklist(data.checklist);
      } else if (data.item) {
        setChecklist((prev) => [...prev, data.item]);
      }

      showFeedback('success', isAr ? 'تمت إضافة بند المراجعة والاعتماد بنجاح' : 'Checklist criteria added successfully');
      setNewChecklistTextAr('');
      setNewChecklistTextEn('');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error adding checklist item');
    } finally {
      setIsAddingChecklist(false);
    }
  };

  const handleDeleteChecklistItem = async (id: number) => {
    // Optimistic deletion
    setChecklist((prev) => prev.filter((it) => it.id !== id));
    try {
      const res = await fetch('/api/scoutipedia/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_item', id }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.checklist)) {
        setChecklist(data.checklist);
      }
      showFeedback('success', isAr ? 'تم حذف بند المراجعة بنجاح' : 'Checklist item removed');
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error removing item');
      await fetchAll();
    }
  };

  const handleToggleRequired = async (id: number) => {
    // Optimistic toggle in local state immediately
    let targetRequired = false;
    setChecklist((prev) =>
      prev.map((it) => {
        if (it.id === id) {
          targetRequired = !it.is_required;
          return { ...it, is_required: targetRequired };
        }
        return it;
      })
    );

    try {
      const res = await fetch('/api/scoutipedia/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_required', id }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.checklist)) {
        setChecklist(data.checklist);
      }
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error updating required status');
      await fetchAll();
    }
  };

  const handleMoveChecklistItem = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= checklist.length) return;

    const updated = [...checklist];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setChecklist(updated);

    try {
      const ordered_ids = updated.map((it) => it.id);
      const res = await fetch('/api/scoutipedia/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder', ordered_ids }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.checklist)) {
        setChecklist(data.checklist);
      }
    } catch {
      // non-critical
    }
  };

  const handleChecklistDragStart = (index: number) => {
    dragItem.current = index;
    setIsDragging(true);
  };

  const handleChecklistDragEnter = (index: number) => {
    dragOverItem.current = index;
    if (dragItem.current === null || dragItem.current === index) return;
    setChecklist((prev) => {
      const updated = [...prev];
      const dragged = updated.splice(dragItem.current!, 1)[0];
      updated.splice(index, 0, dragged);
      dragItem.current = index;
      return updated;
    });
  };

  const handleChecklistDragEnd = async () => {
    setIsDragging(false);
    dragItem.current = null;
    dragOverItem.current = null;
    try {
      const ordered_ids = checklist.map((it) => it.id);
      const res = await fetch('/api/scoutipedia/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder', ordered_ids }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.checklist)) {
        setChecklist(data.checklist);
      }
    } catch {
      // non-critical
    }
  };

  // Rotation Handlers
  const handleSetActiveReviewer = async (rotationId: number) => {
    setRotationLoading(true);
    try {
      const res = await fetch('/api/scoutipedia/rotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_active_reviewer', active_rotation_id: rotationId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update active reviewer');
      showFeedback(
        'success',
        isAr
          ? rotationId === 0
            ? 'تم إلغاء المناوبة النشطة بنجاح (لا يوجد مناوب نشط الآن)'
            : 'تم تعيين المسؤول المناوب لهذا الأسبوع بنجاح'
          : rotationId === 0
          ? 'Active duty cleared successfully'
          : 'Weekly reviewer set successfully'
      );
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error updating rotation');
    } finally {
      setRotationLoading(false);
    }
  };

  const handleAddUserToRotation = async () => {
    if (!selectedUserToAdd) return;
    setRotationLoading(true);
    try {
      const res = await fetch('/api/scoutipedia/rotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_user',
          user_id: selectedUserToAdd,
          week_start: newUserStartDate || null,
          week_end: newUserEndDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to add user to rotation');
      showFeedback('success', isAr ? 'تمت إضافة القائد إلى جدول المناوبة' : 'Leader added to rotation');
      setSelectedUserToAdd('');
      setNewUserStartDate('');
      setNewUserEndDate('');
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error adding leader');
    } finally {
      setRotationLoading(false);
    }
  };

  const handleSaveRotationDates = async (id: number, targetUserId: string, weekStart: string, weekEnd: string) => {
    setRotationLoading(true);
    try {
      const res = await fetch('/api/scoutipedia/rotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_dates',
          id,
          user_id: targetUserId,
          week_start: weekStart || null,
          week_end: weekEnd || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update rotation dates');
      showFeedback('success', isAr ? 'تم تحديث فترة المناوبة بنجاح' : 'Rotation dates updated successfully');
      setEditingRotationDateItem(null);
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error updating dates');
    } finally {
      setRotationLoading(false);
    }
  };

  const handleRemoveFromRotation = async (targetUserId: string) => {
    setRotationLoading(true);
    try {
      const res = await fetch('/api/scoutipedia/rotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'remove_user', user_id: targetUserId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to remove user');
      showFeedback('success', isAr ? 'تمت إزالة الحساب من جدول المناوبة' : 'User removed from rotation');
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error removing leader');
    } finally {
      setRotationLoading(false);
    }
  };

  const handleToggleRotationActive = async (targetUserId: string, currentStatus: boolean) => {
    setRotationLoading(true);
    try {
      const res = await fetch('/api/scoutipedia/rotation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_active', user_id: targetUserId, is_active: !currentStatus }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to toggle status');
      showFeedback('success', isAr ? 'تم تعديل حالة التفعيل بالمناوبة' : 'Active status updated');
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || 'Error toggling status');
    } finally {
      setRotationLoading(false);
    }
  };

  // Content Actions
  const handleAction = async (
    id: string,
    type: 'content' | 'guide',
    action: 'publish' | 'reject' | 'archive' | 'delete',
    notes?: string
  ) => {
    const key = `${id}-${action}`;
    setActionLoading(key);
    try {
      if (action === 'delete') {
        const res = await fetch('/api/scoutipedia/manage', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
          body: JSON.stringify({ id, type }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed');
        showFeedback('success', isAr ? 'تم حذف المحتوى بنجاح' : 'Content deleted successfully');
      } else {
        const statusMap = { publish: 'published', reject: 'rejected', archive: 'archived' } as const;
        const res = await fetch('/api/scoutipedia/manage', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
          body: JSON.stringify({
            id,
            type,
            status: statusMap[action],
            rejection_notes: notes || undefined,
            review_notes: notes || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
        if (action === 'publish') {
          showFeedback('success', isAr ? 'تم اعتماد ونشر المادة وإرسال إشعار للمسؤول المرفق بنجاح ✅' : 'Material approved, published, and uploader notified! ✅');
        } else if (action === 'reject') {
          showFeedback('success', isAr ? 'تم رفض المادة وتسجيل الملاحظات وإشعار المسؤول المرفق بنجاح' : 'Material rejected, notes saved, and uploader alerted.');
        } else {
          showFeedback('success', isAr ? 'تم تحديث الحالة بنجاح' : 'Status updated successfully');
        }
      }
      await fetchAll();
    } catch (err: any) {
      showFeedback('error', err?.message || (isAr ? 'حدث خطأ' : 'An error occurred'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmRejectionWithNotes = async () => {
    if (!rejectionModalItem) return;
    const { item, type } = rejectionModalItem;
    setIsSubmittingRejection(true);
    try {
      await handleAction(item.id, type, 'reject', rejectionNotesText);
      setRejectionModalItem(null);
      setRejectionNotesText('');
    } finally {
      setIsSubmittingRejection(false);
    }
  };

  const handleConfirmApprovalWithChecklist = async () => {
    if (!checklistModalItem) return;
    const { item, type } = checklistModalItem;
    setChecklistModalItem(null);
    await handleAction(item.id, type, 'publish');
  };

  const isCurrentReviewer = Boolean(
    currentUser &&
    (currentUser.id === rotationData.current_reviewer_user_id ||
     rotationData.rotation.some((r) => r.is_current_week && (r.user_id === currentUser.id || r.user_email === currentUser.email)))
  );

  const canAccessAdmin = isSuperAdmin || isCurrentReviewer;

  if (isAuthReady && !canAccessAdmin) {
    return (
      <div className="max-w-xl mx-auto py-20 px-4 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-8 h-8" strokeWidth={1.5} />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
            {isAr ? 'الوصول مقيّد' : 'Access Denied'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {isAr ? 'هذه الصفحة متاحة فقط لمديري النظام والقادة المكلفين بمناوبة المراجعة.' : 'This page is only available to system administrators and leaders on active review duty.'}
          </p>
        </div>
        <Link
          href="/scoutipedia"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
        >
          {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          {isAr ? 'العودة إلى الكشافوبيديا' : 'Back to Scoutipedia'}
        </Link>
      </div>
    );
  }

  if (!isAuthReady) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
      </div>
    );
  }

  // Computed stats
  const videos = allContent.filter((c) => c.content_type === 'video');
  const pdfs = allContent.filter((c) => c.content_type === 'pdf');
  const pendingContent = allContent.filter((c) => c.status === 'draft');
  const pendingGuides = allGuides.filter((g) => g.status === 'draft');
  const totalPending = pendingContent.length + pendingGuides.length;

  const statCards = [
    { label: isAr ? 'إجمالي الفيديوهات' : 'Total Videos',   count: videos.length,       icon: Play,     color: 'text-blue-600 dark:text-sky-400',    bg: 'bg-blue-50 dark:bg-sky-950/40 border-blue-100 dark:border-sky-900/50' },
    { label: isAr ? 'إجمالي ملفات PDF' : 'Total PDFs',       count: pdfs.length,         icon: FileText, color: 'text-rose-600 dark:text-rose-400',   bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-100 dark:border-rose-900/50' },
    { label: isAr ? 'إجمالي الأدلة' : 'Total Guides',         count: allGuides.length,    icon: BookOpen, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-100 dark:border-emerald-900/50' },
    { label: isAr ? 'بانتظار المراجعة' : 'Pending Review',    count: totalPending,        icon: Clock,    color: 'text-amber-600 dark:text-amber-400',  bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-100 dark:border-amber-900/50' },
  ];

  const tabs: { id: AdminTab; label: string; labelAr: string; count?: number }[] = [
    { id: 'dashboard',  label: tabSettings.dashboard?.en || 'Dashboard',            labelAr: tabSettings.dashboard?.ar || 'لوحة التحكم' },
    { id: 'pending',    label: tabSettings.pending?.en || 'Pending Review',       labelAr: tabSettings.pending?.ar || 'بانتظار المراجعة', count: totalPending },
    { id: 'rotation',   label: tabSettings.rotation?.en || 'Reviewer Rotation',    labelAr: tabSettings.rotation?.ar || 'المناوبة الأسبوعية', count: rotationData.rotation.length },
    { id: 'categories', label: tabSettings.categories?.en || 'Categories',          labelAr: tabSettings.categories?.ar || 'التصنيفات الكشفية', count: categories.length },
    { id: 'videos',     label: tabSettings.videos?.en || 'Videos',               labelAr: tabSettings.videos?.ar || 'الفيديوهات',       count: videos.length },
    { id: 'pdfs',       label: tabSettings.pdfs?.en || 'PDFs & Presentations', labelAr: tabSettings.pdfs?.ar || 'ملفات وعروض PDF/PPT', count: pdfs.length },
    { id: 'guides',     label: tabSettings.guides?.en || 'Guides',               labelAr: tabSettings.guides?.ar || 'الأدلة',           count: allGuides.length },
  ];

  const filteredContent = (items: ContentItem[]) =>
    statusFilter === 'all' ? items : items.filter((c) => c.status === statusFilter);

  const filteredGuides = (items: GuideItem[]) =>
    statusFilter === 'all' ? items : items.filter((g) => g.status === statusFilter);

  function ContentRow({ item, type }: { item: ContentItem | GuideItem; type: 'content' | 'guide' }) {
    const isContent = type === 'content';
    const contentItem = item as ContentItem;
    const guideItem = item as GuideItem;
    const unitName = isAr ? item.unit_name_ar : item.unit_name_en;
    const aKey = (a: string) => `${item.id}-${a}`;

    return (
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b border-neutral-100 dark:border-neutral-800/60 last:border-b-0">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isContent && (
              <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${contentItem.content_type === 'video' ? 'bg-blue-50 text-blue-700 dark:bg-sky-950/40 dark:text-sky-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'}`}>
                {contentItem.content_type === 'video' ? <Play className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                {contentItem.content_type.toUpperCase()}
              </span>
            )}
            {!isContent && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-2 py-0.5 text-xs font-semibold">
                <BookOpen className="w-3 h-3" />
                {isAr ? 'دليل' : 'Guide'}
              </span>
            )}
            <StatusBadge status={item.status} isAr={isAr} />
            <AudienceBadge target_audience={item.target_audience} unitName={unitName} isAr={isAr} />
          </div>
          <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">{item.title}</p>
          <div className="flex flex-wrap gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            {item.creator_name && <span>{isAr ? 'بواسطة:' : 'By:'} {item.creator_name}</span>}
            <span>{formatDate(item.created_at)}</span>
            {!isContent && <span className="capitalize">{(guideItem as GuideItem).difficulty}</span>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {item.status !== 'published' && (
            <button
              type="button"
              onClick={() => {
                if (checklist.length > 0) {
                  setChecklistModalItem({ item, type });
                  setCheckedCriteria(new Set());
                } else {
                  handleAction(item.id, type, 'publish');
                }
              }}
              disabled={actionLoading === aKey('publish')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {actionLoading === aKey('publish') ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              {isAr ? 'نشر' : 'Publish'}
            </button>
          )}
          {item.status !== 'rejected' && item.status !== 'archived' && (
            <button
              type="button"
              onClick={() => {
                setRejectionModalItem({ item, type });
                setRejectionNotesText('');
              }}
              disabled={actionLoading === aKey('reject')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {actionLoading === aKey('reject') ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
              {isAr ? 'رفض' : 'Reject'}
            </button>
          )}
          {item.status === 'published' && (
            <button
              type="button"
              onClick={() => handleAction(item.id, type, 'archive')}
              disabled={actionLoading === aKey('archive')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {actionLoading === aKey('archive') ? <Loader2 className="w-3 h-3 animate-spin" /> : <Archive className="w-3 h-3" />}
              {isAr ? 'أرشفة' : 'Archive'}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleAction(item.id, type, 'delete')}
            disabled={actionLoading === aKey('delete')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-400 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {actionLoading === aKey('delete') ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
            {isAr ? 'حذف' : 'Delete'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-purple-200/80 dark:border-purple-900/60 bg-purple-50 dark:bg-[#1a1035] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-purple-700 dark:bg-purple-600 text-white shadow-sm">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-purple-900 dark:text-white">
                {isAr ? 'لوحة إدارة الكشافوبيديا' : 'Scoutipedia Admin Dashboard'}
              </h1>
              <p className="text-sm text-purple-700 dark:text-purple-200/80 mt-0.5">
                {isAr ? 'إدارة المحتوى والمراجعة والاعتماد والمناوبات والقوالب' : 'Content review, reviewer rotation, categories, and template management'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingTabSettings({ ...tabSettings });
                  setIsTabNamesModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white/80 dark:bg-white/10 px-4 py-2.5 text-sm font-semibold text-purple-800 dark:text-purple-100 hover:bg-purple-100 dark:hover:bg-white/20 transition-colors shadow-xs cursor-pointer"
                title={isAr ? 'تخصيص وإعادة تسمية أقسام لوحة الإدارة' : 'Customize and rename admin dashboard tabs'}
              >
                <Sliders className="w-4 h-4 text-purple-600 dark:text-purple-300" />
                <span>{isAr ? 'تسمية الأقسام' : 'Rename Tabs'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={fetchAll}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white/80 dark:bg-white/10 px-4 py-2.5 text-sm font-semibold text-purple-800 dark:text-purple-100 hover:bg-purple-100 dark:hover:bg-white/20 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              {isAr ? 'تحديث' : 'Refresh'}
            </button>

            <Link
              href="/scoutipedia"
              className="inline-flex items-center gap-2 rounded-xl border border-purple-300 dark:border-purple-700 bg-white/80 dark:bg-white/10 px-4 py-2.5 text-sm font-semibold text-purple-800 dark:text-purple-100 hover:bg-purple-100 dark:hover:bg-white/20 transition-colors"
            >
              {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              {isAr ? 'الكشافوبيديا' : 'Scoutipedia'}
            </Link>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={`rounded-2xl border p-4 flex items-center gap-3 ${feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800' : 'bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:border-rose-800'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" /> : <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />}
          <span className={`text-sm font-medium ${feedback.type === 'success' ? 'text-emerald-800 dark:text-emerald-200' : 'text-rose-800 dark:text-rose-200'}`}>{feedback.msg}</span>
        </div>
      )}

      {/* Error */}
      {error && !isLoading && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-[#111827] p-6 flex items-center gap-4">
          <AlertCircle className="w-6 h-6 text-rose-500 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{isAr ? 'تعذر تحميل البيانات' : 'Failed to load data'}</p>
            <p className="text-xs text-neutral-500 mt-0.5">{error}</p>
          </div>
          <button onClick={fetchAll} className="shrink-0 text-sm font-semibold text-blue-600 hover:underline">{isAr ? 'إعادة المحاولة' : 'Retry'}</button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-1.5 inline-flex flex-wrap gap-1 w-full sm:w-auto overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap ${activeTab === tab.id ? 'bg-purple-700 text-white shadow-sm' : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'}`}
          >
            {isAr ? tab.labelAr : tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span className={`text-[11px] px-1.5 py-0.5 rounded-full font-bold ${activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'}`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-20 gap-3 text-neutral-500">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
          <span className="text-sm">{isAr ? 'جارٍ تحميل البيانات...' : 'Loading data...'}</span>
        </div>
      )}

      {/* 1. Dashboard Tab */}
      {!isLoading && activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <div key={idx} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#111827] p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${card.bg}`}>
                      <Icon className={`w-5 h-5 ${card.color}`} />
                    </span>
                    <span className="text-3xl font-bold tabular-nums text-neutral-900 dark:text-neutral-100">{card.count}</span>
                  </div>
                  <p className="mt-3 text-sm font-medium text-neutral-600 dark:text-neutral-400">{card.label}</p>
                </div>
              );
            })}
          </div>

          {/* Educational Template Management Card */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <div>
                  <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'ملف قالب الكشافوبيديا للتحميل' : 'Scoutipedia Downloadable Template Management'}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {isAr
                      ? 'حدد أو ارفع ملف القالب الذي يقوم القادة بتحميله عند الضغط على زر "تحميل القالب".'
                      : 'Upload and configure the template file leaders download when clicking "Download Template".'}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                      {templateFile?.file_name || (isAr ? 'القالب الافتراضي المعتمد (Word .doc)' : 'Default Built-in Template (Word .doc)')}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${templateFile ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'}`}>
                      {templateFile ? (isAr ? 'قالب مخصص نشط' : 'Custom Active') : (isAr ? 'الافتراضي' : 'Default')}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 truncate mt-0.5 font-mono">
                    {templateFile ? `${isAr ? 'رابط الملف:' : 'URL:'} ${templateFile.file_url}` : (isAr ? 'يتم توليده وتنزيله تلقائياً بصيغة وورد' : 'Generated dynamically as formatted curriculum document')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={templateFileInputRef}
                  type="file"
                  accept=".doc,.docx,.pdf,.ppt,.pptx"
                  onChange={handleUploadTemplateFile}
                  className="hidden"
                  disabled={isUploadingTemplate}
                />
                <button
                  type="button"
                  onClick={() => templateFileInputRef.current?.click()}
                  disabled={isUploadingTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  {isUploadingTemplate ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{isAr ? 'رفع وتغيير ملف القالب' : 'Upload New Template'}</span>
                </button>

                {templateFile && (
                  <button
                    type="button"
                    onClick={handleResetTemplate}
                    className="px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 text-xs font-medium cursor-pointer"
                  >
                    {isAr ? 'استعادة الافتراضي' : 'Reset Default'}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Status breakdown */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
              <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                {isAr ? 'توزيع المحتوى حسب الحالة' : 'Content by Status'}
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(['draft', 'published', 'rejected', 'archived'] as ContentStatus[]).map((s) => {
                const cCount = allContent.filter((c) => c.status === s).length;
                const gCount = allGuides.filter((g) => g.status === s).length;
                const labels: Record<ContentStatus, string> = { draft: isAr ? 'قيد المراجعة' : 'Pending', published: isAr ? 'منشور' : 'Published', rejected: isAr ? 'مرفوض' : 'Rejected', archived: isAr ? 'مؤرشف' : 'Archived' };
                return (
                  <div key={s} className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 text-center space-y-1">
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{labels[s]}</p>
                    <p className="text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">{cCount + gCount}</p>
                    <p className="text-[11px] text-neutral-400">{cCount} content · {gCount} guides</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Pending Review Tab */}
      {!isLoading && activeTab === 'pending' && (
        <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
          <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
              {isAr ? 'المحتوى المنتظر المراجعة والاعتماد' : 'Pending Review'}
            </h2>
            {totalPending > 0 && (
              <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">{totalPending}</span>
            )}
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800/60 p-5">
            {pendingContent.length === 0 && pendingGuides.length === 0 ? (
              <p className="text-center text-sm text-neutral-500 py-8">
                {isAr ? 'لا يوجد محتوى بانتظار المراجعة 🎉' : 'No content pending review 🎉'}
              </p>
            ) : (
              <>
                {pendingContent.map((item) => (
                  <ContentRow key={item.id} item={item} type="content" />
                ))}
                {pendingGuides.map((item) => (
                  <ContentRow key={item.id} item={item} type="guide" />
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. Reviewer Rotation & Checklist Tab */}
      {!isLoading && activeTab === 'rotation' && (
        <div className="space-y-6">
          {/* Active Reviewer Highlight Card */}
          <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white shadow-md relative overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 relative z-10">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-xs">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? `الأسبوع الحالي رقم (${rotationData.current_week_number})`
                      : `Current Review Cycle (Week ${rotationData.current_week_number})`}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold">
                  {isAr ? 'نظام المناوبة الأسبوعية لاعتماد المحتوى' : 'Weekly Content Reviewer Rotation'}
                </h2>
                <p className="text-xs sm:text-sm text-blue-100 max-w-2xl leading-relaxed">
                  {isAr
                    ? 'يتولى الحساب المكلف بالمناوبة هذا الأسبوع مراجعة واعتماد أو رفض المواد التعليمية (PDF، عروض PPT، أدلة، فيديوهات). يتم التبديل أسبوعياً تلقائياً وفق تقويم التواريخ أو بتعيين يدوي من مدير النظام.'
                    : 'The assigned account on duty this week reviews, approves, or denies educational submissions (PDFs, PPT presentations, guides, videos) with customizable date ranges.'}
                </p>
              </div>

              {/* Current Duty Card */}
              <div className="p-4 rounded-xl bg-white/10 border border-white/20 backdrop-blur-xs min-w-[260px] space-y-2">
                <span className="text-[11px] font-semibold text-blue-200 uppercase tracking-wider block">
                  {isAr ? 'المسؤول المناوب حالياً للاعتماد والرفض' : 'Active Duty Approver This Week'}
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white font-bold flex items-center justify-center text-sm shadow-xs shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-white truncate">
                      {rotationData.rotation.find((r) => r.is_current_week)?.user_full_name ||
                        (isAr ? 'مدير النظام' : 'System Admin')}
                    </p>
                    <p className="text-xs text-blue-200 truncate font-mono">
                      {rotationData.rotation.find((r) => r.is_current_week)?.user_email || 'admin@scouts.org'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Add Account with Calendar Date Selection */}
          {(isSuperAdmin || canAccessAdmin) && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#111827] border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-4">
              <div className="space-y-0.5">
                <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  <span>{isAr ? 'إضافة قائد مع تحديد فترة المناوبة بالتقويم' : 'Add Leader with Calendar Date Selection'}</span>
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {isAr
                    ? 'اختر قائد وحدد تاريخ بداية ونهاية المناوبة لتعيين فترة المراجعة بدقة.'
                    : 'Select a leader and choose start & end dates to schedule their duty period.'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'القائد المكلف' : 'Leader'}
                  </label>
                  <select
                    value={selectedUserToAdd}
                    onChange={(e) => setSelectedUserToAdd(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">{isAr ? '-- اختر القائد --' : '-- Select Leader --'}</option>
                    {rotationData.available_users
                      .filter((u) => !rotationData.rotation.some((r) => r.user_id === u.id))
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({u.email})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'تاريخ البداية (تقويم)' : 'Start Date'}
                  </label>
                  <input
                    type="date"
                    value={newUserStartDate}
                    onChange={(e) => setNewUserStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'تاريخ النهاية (تقويم)' : 'End Date'}
                  </label>
                  <input
                    type="date"
                    value={newUserEndDate}
                    onChange={(e) => setNewUserEndDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleAddUserToRotation}
                  disabled={!selectedUserToAdd || rotationLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isAr ? 'إضافة للمناوبة والتقويم' : 'Add to Rotation & Calendar'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Rotation Schedule Table */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <RotateCcw className="w-5 h-5 text-blue-600 dark:text-sky-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'جدول وتواريخ المناوبة الأسبوعية' : 'Weekly Rotation Schedule & Calendar Dates'}
                </h3>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                  {rotationData.rotation.length} {isAr ? 'حسابات' : 'accounts'}
                </span>
              </div>
            </div>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
              {rotationData.rotation.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {isAr ? 'لا توجد حسابات مضافة بالمناوبة بعد' : 'No accounts in rotation yet'}
                </div>
              ) : (
                rotationData.rotation.map((item, idx) => {
                  const isCurrent = item.is_current_week;
                  const isEditingDates = editingRotationDateItem?.id === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`p-4 sm:p-5 flex flex-col gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-blue-50/50 dark:bg-blue-950/20 border-s-4 border-s-blue-600'
                          : 'hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              isCurrent
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                            }`}
                          >
                            #{item.rotation_order || idx + 1}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 truncate">
                                {item.user_full_name || 'Leader'}
                              </p>
                              {isCurrent && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 text-[11px] font-bold border border-emerald-300 dark:border-emerald-800">
                                  <Check className="w-3 h-3" />
                                  {isAr ? 'المناوب الحالي هذا الأسبوع' : 'Active Duty This Week'}
                                </span>
                              )}
                              {!item.is_active && (
                                <span className="px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400 text-[11px] font-medium">
                                  {isAr ? 'متوقف مؤقتاً' : 'Paused'}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                              <span>{item.user_email}</span>
                              <span>•</span>
                              <span className="flex items-center gap-1 text-blue-600 dark:text-sky-400 font-sans font-medium">
                                <Calendar className="w-3 h-3" />
                                {item.week_start && item.week_end
                                  ? `${item.week_start} → ${item.week_end}`
                                  : isAr
                                  ? 'تاريخ غير محدد (حسب التسلسل)'
                                  : 'No dates set (sequence-based)'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingDates) {
                                setEditingRotationDateItem(null);
                              } else {
                                setEditingRotationDateItem({
                                  id: item.id,
                                  user_id: item.user_id,
                                  week_start: item.week_start || '',
                                  week_end: item.week_end || '',
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-semibold hover:bg-neutral-100 transition-colors cursor-pointer"
                            title={isAr ? 'تعديل فترة المناوبة بالتقويم' : 'Edit rotation calendar dates'}
                          >
                            <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                            <span>{isAr ? 'تعديل التواريخ' : 'Dates'}</span>
                          </button>

                          {!isCurrent && item.is_active ? (
                            <button
                              type="button"
                              onClick={() => handleSetActiveReviewer(item.id)}
                              disabled={rotationLoading}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-600 text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{isAr ? 'تعيين مناوب الآن' : 'Set Active'}</span>
                            </button>
                          ) : isCurrent ? (
                            <button
                              type="button"
                              onClick={() => handleSetActiveReviewer(0)}
                              disabled={rotationLoading}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-medium transition-colors cursor-pointer"
                              title={isAr ? 'إلغاء المناوبة النشطة' : 'Clear active duty'}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>{isAr ? 'إلغاء المناوبة' : 'Clear Duty'}</span>
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleToggleRotationActive(item.user_id, item.is_active)}
                            disabled={rotationLoading}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                              item.is_active
                                ? 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                                : 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50'
                            }`}
                          >
                            {item.is_active ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تفعيل' : 'Activate')}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemoveFromRotation(item.user_id)}
                            disabled={rotationLoading}
                            className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title={isAr ? 'حذف من جدول المناوبة' : 'Remove from rotation'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Date Selection Form */}
                      {isEditingDates && editingRotationDateItem && (
                        <div className="mt-2 p-3.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fadeIn">
                          <div className="flex flex-col sm:flex-row gap-3 flex-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                                {isAr ? 'بداية المناوبة (من)' : 'Start Date (From)'}
                              </label>
                              <input
                                type="date"
                                value={editingRotationDateItem.week_start}
                                onChange={(e) =>
                                  setEditingRotationDateItem({
                                    ...editingRotationDateItem,
                                    week_start: e.target.value,
                                  })
                                }
                                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1">
                                {isAr ? 'نهاية المناوبة (إلى)' : 'End Date (To)'}
                              </label>
                              <input
                                type="date"
                                value={editingRotationDateItem.week_end}
                                onChange={(e) =>
                                  setEditingRotationDateItem({
                                    ...editingRotationDateItem,
                                    week_end: e.target.value,
                                  })
                                }
                                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                              />
                            </div>
                          </div>
                          <div className="flex items-center gap-2 self-end">
                            <button
                              type="button"
                              onClick={() => setEditingRotationDateItem(null)}
                              className="px-3 py-1.5 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium cursor-pointer"
                            >
                              {isAr ? 'إلغاء' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSaveRotationDates(
                                  item.id,
                                  item.user_id,
                                  editingRotationDateItem.week_start,
                                  editingRotationDateItem.week_end
                                )
                              }
                              disabled={rotationLoading}
                              className="px-4 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                            >
                              {isAr ? 'حفظ التواريخ' : 'Save Dates'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Checklist Management Section */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2.5">
                <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    {isAr ? 'قائمة معايير المراجعة والاعتماد (Checklist)' : 'Review & Approval Checklist Management'}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {isAr
                      ? 'حدد المعايير والبنود التي تظهر للمسؤول المناوب عند اعتماد أي محتوى كشفي جديد للتأكد من استيفائه لشروط النشر. (اللغة العربية والإنجليزية اختيارية)'
                      : 'Define mandatory or optional checklist items reviewers must verify before publishing educational materials.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Checklist items list — drag or click arrows to reorder */}
            <div className="space-y-2.5">
              {checklist.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700">
                  <CheckSquare className="w-8 h-8 text-neutral-400 mx-auto mb-2 opacity-50" />
                  <p className="text-xs text-neutral-500 font-medium">
                    {isAr ? 'لا توجد بنود مراجعة مضافة حالياً. استخدم النموذج أدناه لإضافة أول بند.' : 'No checklist items configured yet. Use the form below to add one.'}
                  </p>
                </div>
              ) : (
                checklist.map((cItem, cIdx) => (
                  <div
                    key={cItem.id}
                    draggable={true}
                    onDragStart={() => handleChecklistDragStart(cIdx)}
                    onDragEnter={() => handleChecklistDragEnter(cIdx)}
                    onDragEnd={handleChecklistDragEnd}
                    onDragOver={(e) => e.preventDefault()}
                    className={`group p-3 sm:p-4 rounded-xl border text-xs flex items-center gap-2.5 sm:gap-3 transition-all select-none ${
                      isDragging && dragItem.current === cIdx
                        ? 'opacity-40 scale-95 border-sky-400 bg-sky-50 dark:bg-sky-950/20'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/60 hover:border-neutral-300 dark:hover:border-neutral-700'
                    }`}
                  >
                    {/* Reorder controls: Drag handle + Up/Down arrows */}
                    <div className="flex items-center gap-1 shrink-0">
                      <div
                        className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-neutral-200/60 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 touch-none"
                        title={isAr ? 'اسحب لإعادة الترتيب' : 'Drag to reorder'}
                      >
                        <GripVertical className="w-4 h-4" />
                      </div>
                      <div className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => handleMoveChecklistItem(cIdx, 'up')}
                          disabled={cIdx === 0}
                          className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 disabled:opacity-20 transition-colors cursor-pointer"
                          title={isAr ? 'تحريك للأعلى' : 'Move up'}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveChecklistItem(cIdx, 'down')}
                          disabled={cIdx === checklist.length - 1}
                          className="p-0.5 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 disabled:opacity-20 transition-colors cursor-pointer"
                          title={isAr ? 'تحريك للأسفل' : 'Move down'}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Number order badge */}
                    <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center shrink-0 text-xs">
                      {cIdx + 1}
                    </span>

                    {/* Title Text */}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 leading-snug">
                        {isAr ? (cItem.title_ar || cItem.title_en) : (cItem.title_en || cItem.title_ar)}
                      </p>
                      {cItem.title_en && cItem.title_ar && cItem.title_en !== cItem.title_ar && (
                        <p className="text-[11px] text-neutral-400 mt-0.5 truncate">
                          {isAr ? cItem.title_en : cItem.title_ar}
                        </p>
                      )}
                    </div>

                    {/* Required ON/OFF Toggle Switch & Delete */}
                    <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                      {/* Interactive Toggle Switch */}
                      <div
                        className="flex items-center gap-2 cursor-pointer select-none"
                        onClick={() => handleToggleRequired(cItem.id)}
                        title={
                          cItem.is_required
                            ? (isAr ? 'معيار إلزامي — انقر لتحويله إلى اختياري' : 'Required — click to turn OFF')
                            : (isAr ? 'معيار اختياري — انقر لتحويله إلى إلزامي' : 'Optional — click to turn ON')
                        }
                      >
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cItem.is_required}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            cItem.is_required
                              ? 'bg-amber-500'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        >
                          <span
                            style={{
                              transform: cItem.is_required
                                ? (isAr ? 'translateX(-20px)' : 'translateX(20px)')
                                : 'translateX(0px)',
                            }}
                            className="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out"
                          />
                        </button>
                        <span
                          className={`text-xs font-bold transition-colors min-w-[50px] ${
                            cItem.is_required
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-neutral-400 dark:text-neutral-500'
                          }`}
                        >
                          {cItem.is_required ? (isAr ? 'إلزامي' : 'Required') : (isAr ? 'اختياري' : 'Optional')}
                        </span>
                      </div>

                      {/* Delete Button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteChecklistItem(cItem.id)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        title={isAr ? 'حذف البند' : 'Remove item'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add Checklist Criteria Form (Accessible to all authorized leaders/admins) */}
            <form onSubmit={handleAddChecklistItem} className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{isAr ? 'إضافة معيار مراجعة جديد للقائمة' : 'Add New Checklist Criterion'}</span>
                </h4>
                <span className="text-[11px] text-neutral-400">
                  {isAr ? '(يمكن تعبئة العربية أو الإنجليزية أو كلاهما)' : '(Arabic or English or both)'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'نص المعيار بالعربية (اختياري)' : 'Criterion Text (Arabic — optional)'}
                  </label>
                  <input
                    type="text"
                    value={newChecklistTextAr}
                    onChange={(e) => setNewChecklistTextAr(e.target.value)}
                    placeholder={isAr ? 'مثال: التأكد من وضوح الفيديو وسلامة الخطوات' : 'Arabic description'}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                    {isAr ? 'نص المعيار بالإنجليزية (اختياري)' : 'Criterion Text (English — optional)'}
                  </label>
                  <input
                    type="text"
                    value={newChecklistTextEn}
                    onChange={(e) => setNewChecklistTextEn(e.target.value)}
                    placeholder="e.g. Ensure clear audio and step safety"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                {/* Initial Required State Switch in Add Form */}
                <div
                  className="flex items-center gap-2.5 cursor-pointer select-none"
                  onClick={() => setNewChecklistRequired(!newChecklistRequired)}
                >
                  <button
                    type="button"
                    role="switch"
                    aria-checked={newChecklistRequired}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                      newChecklistRequired ? 'bg-amber-500' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      style={{
                        transform: newChecklistRequired
                          ? (isAr ? 'translateX(-20px)' : 'translateX(20px)')
                          : 'translateX(0px)',
                      }}
                      className="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out"
                    />
                  </button>
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    {newChecklistRequired
                      ? (isAr ? 'معيار إلزامي للاعتماد (Required)' : 'Mandatory for approval (Required)')
                      : (isAr ? 'معيار اختياري (Optional)' : 'Optional')}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isAddingChecklist || (!newChecklistTextAr.trim() && !newChecklistTextEn.trim())}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة المعيار للقائمة' : 'Add Criterion'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Categories Management Tab */}
      {!isLoading && activeTab === 'categories' && (
        <div className="space-y-6">
          {/* Add Category Card */}
          {isSuperAdmin && (
            <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <Tag className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'إضافة تصنيف كشفي جديد' : 'Add New Scoutipedia Category'}
                </h3>
              </div>
              <form onSubmit={handleAddCategory} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'الاسم بالعربية' : 'Category Name (Arabic)'}
                    </label>
                    <input
                      type="text"
                      value={newCatNameAr}
                      onChange={(e) => setNewCatNameAr(e.target.value)}
                      placeholder={isAr ? 'مثال: التخييم والريادة' : 'Arabic name'}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'الاسم بالإنجليزية' : 'Category Name (English)'}
                    </label>
                    <input
                      type="text"
                      value={newCatNameEn}
                      onChange={(e) => setNewCatNameEn(e.target.value)}
                      placeholder="e.g. Camping & Pioneering"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'أيقونة التعبير (Emoji)' : 'Emoji Icon'}
                    </label>
                    <input
                      type="text"
                      value={newCatIcon}
                      onChange={(e) => setNewCatIcon(e.target.value)}
                      placeholder="⛺, 🧭, ⚓..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'الوصف بالعربية' : 'Description (Arabic)'}
                    </label>
                    <input
                      type="text"
                      value={newCatDescAr}
                      onChange={(e) => setNewCatDescAr(e.target.value)}
                      placeholder={isAr ? 'وصف مختصر لمجال التصنيف' : 'Short description'}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      {isAr ? 'الوصف بالإنجليزية' : 'Description (English)'}
                    </label>
                    <input
                      type="text"
                      value={newCatDescEn}
                      onChange={(e) => setNewCatDescEn(e.target.value)}
                      placeholder="Short English description"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isAddingCategory || (!newCatNameAr.trim() && !newCatNameEn.trim())}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isAr ? 'إضافة التصنيف لقاعدة البيانات' : 'Add Category to Database'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Categories Table */}
          <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Tag className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'قائمة التصنيفات الكشفية المعتمدة' : 'Active Scout Categories'}
                </h3>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                  {categories.length} {isAr ? 'تصنيف' : 'categories'}
                </span>
              </div>
            </div>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/60">
              {categories.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {isAr ? 'لا توجد تصنيفات بعد' : 'No categories available'}
                </div>
              ) : (
                categories.map((cat, idx) => (
                  <div
                    key={cat.id || idx}
                    className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 flex items-center justify-center text-xl shrink-0">
                        {cat.icon || '🏕️'}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-neutral-900 dark:text-neutral-100 truncate">
                            {isAr ? (cat.name_ar || cat.name_en) : (cat.name_en || cat.name_ar)}
                          </h4>
                          {cat.name_en && cat.name_ar && (
                            <span className="text-xs text-neutral-400 font-normal">
                              ({isAr ? cat.name_en : cat.name_ar})
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                          {isAr ? (cat.description_ar || cat.description_en) : (cat.description_en || cat.description_ar)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSuperAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingCategory({ ...cat })}
                            className="p-2 rounded-xl text-neutral-400 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                            title={isAr ? 'تعديل التصنيف' : 'Edit category'}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id)}
                            className="p-2 rounded-xl text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title={isAr ? 'حذف التصنيف' : 'Delete category'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Videos Tab */}
      {!isLoading && activeTab === 'videos' && (
        <ContentTable
          title={isAr ? 'الفيديوهات التعليمية' : 'Educational Videos'}
          icon={<Play className="w-5 h-5 text-blue-600 dark:text-sky-400" />}
          items={filteredContent(videos)}
          type="content"
          isAr={isAr}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          ContentRow={ContentRow}
        />
      )}

      {/* 6. PDFs Tab */}
      {!isLoading && activeTab === 'pdfs' && (
        <ContentTable
          title={isAr ? 'ملفات وعروض PDF/PPT' : 'PDFs & Presentations'}
          icon={<FileText className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
          items={filteredContent(pdfs)}
          type="content"
          isAr={isAr}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          ContentRow={ContentRow}
        />
      )}

      {/* 7. Guides Tab */}
      {!isLoading && activeTab === 'guides' && (
        <ContentTable
          title={isAr ? 'الأدلة الإرشادية' : 'Field Guides'}
          icon={<BookOpen className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
          items={filteredGuides(allGuides) as any[]}
          type="guide"
          isAr={isAr}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          ContentRow={ContentRow}
        />
      )}

      {/* TAB RENAMING MODAL */}
      {isTabNamesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-2xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'تخصيص مسميات أقسام لوحة الإدارة' : 'Customize Admin Tab Titles'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTabNamesModalOpen(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isAr
                ? 'يمكنك تعديل أسماء كافة الأقسام المعروضة في شريط لوحة إدارة الكشافوبيديا باللغتين العربية والإنجليزية:'
                : 'Modify the display labels for all Scoutipedia admin dashboard tabs in both English and Arabic:'}
            </p>

            <div className="space-y-4">
              {Object.keys(editingTabSettings).map((tabKey) => {
                const setting = editingTabSettings[tabKey];
                return (
                  <div key={tabKey} className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 space-y-2">
                    <span className="text-xs font-bold text-purple-700 dark:text-purple-400 font-mono uppercase">
                      Tab: {tabKey}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                          {isAr ? 'الاسم بالعربية' : 'Arabic Label'}
                        </label>
                        <input
                          type="text"
                          value={setting?.ar || ''}
                          onChange={(e) =>
                            setEditingTabSettings({
                              ...editingTabSettings,
                              [tabKey]: { ...setting, ar: e.target.value },
                            })
                          }
                          className="w-full px-3 py-1.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                          {isAr ? 'الاسم بالإنجليزية' : 'English Label'}
                        </label>
                        <input
                          type="text"
                          value={setting?.en || ''}
                          onChange={(e) =>
                            setEditingTabSettings({
                              ...editingTabSettings,
                              [tabKey]: { ...setting, en: e.target.value },
                            })
                          }
                          className="w-full px-3 py-1.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setEditingTabSettings(defaultTabSettings)}
                className="text-xs text-neutral-500 hover:text-neutral-700 underline cursor-pointer"
              >
                {isAr ? 'استعادة الأسماء الافتراضية' : 'Reset to Defaults'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsTabNamesModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveTabNames}
                  disabled={isSavingTabNames}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {isSavingTabNames ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ المسميات' : 'Save Tab Names')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT CATEGORY MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'تعديل بيانات التصنيف' : 'Edit Category Details'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateCategory} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {isAr ? 'الاسم بالعربية' : 'Arabic Name'}
                  </label>
                  <input
                    type="text"
                    value={editingCategory.name_ar}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, name_ar: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {isAr ? 'الاسم بالإنجليزية' : 'English Name'}
                  </label>
                  <input
                    type="text"
                    value={editingCategory.name_en}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, name_en: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {isAr ? 'الأيقونة (Emoji)' : 'Emoji Icon'}
                  </label>
                  <input
                    type="text"
                    value={editingCategory.icon}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, icon: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    {isAr ? 'الترتيب' : 'Sort Order'}
                  </label>
                  <input
                    type="number"
                    value={editingCategory.sort_order ?? 1}
                    onChange={(e) =>
                      setEditingCategory({
                        ...editingCategory,
                        sort_order: Number(e.target.value) || 1,
                      })
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  {isAr ? 'الوصف بالعربية' : 'Description (Arabic)'}
                </label>
                <textarea
                  rows={2}
                  value={editingCategory.description_ar || ''}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      description_ar: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  {isAr ? 'الوصف بالإنجليزية' : 'Description (English)'}
                </label>
                <textarea
                  rows={2}
                  value={editingCategory.description_en || ''}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      description_en: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingCategory}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {isUpdatingCategory ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ التعديلات' : 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECTION NOTES MODAL */}
      {rejectionModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'رفض المادة وتسجيل ملاحظات المراجعة' : 'Reject Submission & Add Review Notes'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRejectionModalItem(null);
                  setRejectionNotesText('');
                }}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40 text-xs space-y-1">
              <p className="font-semibold text-rose-900 dark:text-rose-200 truncate">
                {rejectionModalItem.item.title}
              </p>
              <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                {isAr ? 'نوع المادة:' : 'Type:'} {rejectionModalItem.type.toUpperCase()}
                {rejectionModalItem.item.creator_name && ` • ${isAr ? 'المسؤول المرفق:' : 'Uploader:'} ${rejectionModalItem.item.creator_name}`}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {isAr ? 'أسباب الرفض والملاحظات المطلوبة للتعديل:' : 'Rejection Reasons & Required Corrections:'}
              </label>
              <textarea
                rows={4}
                value={rejectionNotesText}
                onChange={(e) => setRejectionNotesText(e.target.value)}
                placeholder={
                  isAr
                    ? 'اكتب هنا أسباب الرفض بالتفصيل (مثل: عدم مطابقة القالب الكشفي، نقص بعض الخطوات، جودة الفيديو غير كافية...) ليتم إشعار الرافع بها...'
                    : 'Detail why the document is rejected so the uploader receives an alert and knows what to improve...'
                }
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
              />
              <p className="text-[11px] text-neutral-500">
                {isAr
                  ? '⚡ سيتلقى المسؤول الذي رفع هذه المادة تنبيهاً فورياً يحتوي على هذه الملاحظات في حسابه.'
                  : '⚡ The leader who uploaded this material will receive an immediate notification with these notes.'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setRejectionModalItem(null);
                  setRejectionNotesText('');
                }}
                disabled={isSubmittingRejection}
                className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectionWithNotes}
                disabled={isSubmittingRejection}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmittingRejection ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                <span>{isAr ? 'تأكيد الرفض وإرسال التنبيه للرافع' : 'Confirm Rejection & Alert Uploader'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {checklistModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white dark:bg-[#111827] rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                  {isAr ? 'التحقق من قائمة معايير النشر والاعتماد' : 'Verification Checklist Before Approval'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChecklistModalItem(null)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs space-y-1">
              <p className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                {checklistModalItem.item.title}
              </p>
              <p className="text-[11px] text-neutral-500">
                {isAr ? 'نوع المادة:' : 'Type:'} {checklistModalItem.type.toUpperCase()}
              </p>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              {isAr
                ? 'يرجى مراجعة كافة المعايير التالية والتأشير عليها لتأكيد مطابقة المادة لتعليمات الفوج الكشفي قبل النشر:'
                : 'Please verify and check off all criteria before publishing this educational material:'}
            </p>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {checklist.map((criterion) => {
                const isChecked = checkedCriteria.has(String(criterion.id));
                return (
                  <label
                    key={criterion.id}
                    onClick={() => {
                      const next = new Set(checkedCriteria);
                      if (isChecked) next.delete(String(criterion.id));
                      else next.add(String(criterion.id));
                      setCheckedCriteria(next);
                    }}
                    className={`flex items-start gap-3 p-3 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                      isChecked
                        ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                        : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      readOnly
                      className="mt-0.5 w-4 h-4 rounded text-emerald-600 accent-emerald-600 pointer-events-none"
                    />
                    <div className="flex-1">
                      <span className="font-semibold block">
                        {isAr ? (criterion.title_ar || criterion.title_en) : (criterion.title_en || criterion.title_ar)}
                      </span>
                      {criterion.is_required && (
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block mt-0.5">
                          {isAr ? 'معيار إلزامي' : 'Mandatory'}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setCheckedCriteria(new Set(checklist.map((c) => String(c.id))))}
                className="text-xs text-emerald-600 hover:underline font-semibold cursor-pointer"
              >
                {isAr ? 'تحديد كافة البنود' : 'Check All Items'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChecklistModalItem(null)}
                  className="px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmApprovalWithChecklist}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isAr ? 'تأكيد النشر والاعتماد' : 'Confirm & Publish'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ContentTable({
  title,
  icon,
  items,
  type,
  isAr,
  statusFilter,
  setStatusFilter,
  ContentRow,
}: {
  title: string;
  icon: React.ReactNode;
  items: any[];
  type: 'content' | 'guide';
  isAr: boolean;
  statusFilter: ContentStatus | 'all';
  setStatusFilter: (s: ContentStatus | 'all') => void;
  ContentRow: React.ComponentType<{ item: any; type: 'content' | 'guide' }>;
}) {
  const statusOptions: { value: ContentStatus | 'all'; label: string; labelAr: string }[] = [
    { value: 'all', label: 'All', labelAr: 'الكل' },
    { value: 'draft', label: 'Pending', labelAr: 'قيد المراجعة' },
    { value: 'published', label: 'Published', labelAr: 'منشور' },
    { value: 'rejected', label: 'Rejected', labelAr: 'مرفوض' },
    { value: 'archived', label: 'Archived', labelAr: 'مؤرشف' },
  ];

  return (
    <div className="bg-white dark:bg-[#111827] rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm">
      <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {icon}
          <h2 className="text-base font-bold text-neutral-900 dark:text-neutral-100">{title}</h2>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">{items.length}</span>
        </div>
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-neutral-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ContentStatus | 'all')}
            className="text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{isAr ? opt.labelAr : opt.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="p-5">
        {items.length === 0 ? (
          <p className="text-center text-sm text-neutral-500 dark:text-neutral-400 py-8">
            {isAr ? 'لا يوجد محتوى بهذه الحالة' : 'No content with this status'}
          </p>
        ) : (
          <div>
            {items.map((item: any) => (
              <ContentRow key={item.id} item={item} type={type} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
