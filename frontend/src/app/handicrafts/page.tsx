'use client';

import React, { useState, useMemo } from 'react';
import { useLanguage } from '../../lib/LanguageContext';
import { useAuth } from '../../lib/AuthContext';
import { INITIAL_HANDICRAFT_CATEGORIES } from '../../lib/data';
import { calculateEquipmentAvailability } from '../../lib/booking-service';
import { Booking, EquipmentItem, EquipmentCategory } from '../../lib/types';
import {
  Scissors,
  Palette,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Send,
  Shield,
  Lock,
  Trash2,
  Edit,
  Search,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';

export default function HandicraftsPage() {
  const { language, t } = useLanguage();
  const { currentUser, isSuperAdmin, can, accessibleUnits, currentUserScope } = useAuth();

  const [activeTab, setActiveTab] = useState<'catalog' | 'requests'>('catalog');
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all');
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().split('T')[0];
  });

  const defaultUnit = accessibleUnits.length > 0 ? accessibleUnits[0].id : 5;
  const [selectedUnitId, setSelectedUnitId] = useState<number>(defaultUnit);

  const canAccessHandicrafts =
    isSuperAdmin ||
    can('handicrafts.view') ||
    can('handicrafts.book') ||
    can('handicrafts.manage') ||
    can('handicrafts.approve');

  const canManageHandicrafts = isSuperAdmin || can('handicrafts.manage');
  const canApprove = isSuperAdmin || can('handicrafts.approve');
  const canBook = isSuperAdmin || can('handicrafts.book', selectedUnitId);

  React.useEffect(() => {
    if (accessibleUnits.length > 0 && !accessibleUnits.some((u) => u.id === selectedUnitId)) {
      setSelectedUnitId(accessibleUnits[0].id);
    }
  }, [accessibleUnits, selectedUnitId]);

  const [purpose, setPurpose] = useState<string>('');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [itemsList, setItemsList] = useState<EquipmentItem[]>([]);
  const [categoriesList, setCategoriesList] = useState<EquipmentCategory[]>(INITIAL_HANDICRAFT_CATEGORIES);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | 'pending' | 'approved' | 'returned'>('all');

  // Add / Edit / Delete modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCatId, setNewCatId] = useState<number>(1);
  const [newSku, setNewSku] = useState('');
  const [newQty, setNewQty] = useState<number>(10);
  const [newBay, setNewBay] = useState('مخزن الأشغال اليدوية');
  const [newCondition, setNewCondition] = useState('good');
  const [isSubmittingItem, setIsSubmittingItem] = useState(false);

  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<EquipmentItem | null>(null);

  const fetchHandicrafts = React.useCallback(() => {
    return fetch(`/api/handicrafts?startDate=${startDate}&endDate=${endDate}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          if (Array.isArray(data.equipment)) setItemsList(data.equipment);
          if (Array.isArray(data.categories) && data.categories.length > 0) {
            setCategoriesList(data.categories);
          }
        }
      })
      .catch((err) => console.error('Failed to fetch handicrafts:', err));
  }, [startDate, endDate]);

  const fetchBookings = React.useCallback(() => {
    return fetch('/api/handicrafts/bookings')
      .then((r) => r.json())
      .then((data) => {
        if (data.success && Array.isArray(data.bookings)) {
          setBookings(data.bookings);
        }
      })
      .catch((err) => console.error('Failed to fetch handicraft bookings:', err));
  }, []);

  React.useEffect(() => {
    setIsLoadingData(true);
    Promise.all([fetchHandicrafts(), fetchBookings()]).finally(() => setIsLoadingData(false));
  }, [fetchHandicrafts, fetchBookings]);

  const filteredItems = useMemo(() => {
    return itemsList.filter((item) => {
      const matchCat = selectedCategory === 'all' || item.category_id === selectedCategory;
      const q = catalogSearch.trim().toLowerCase();
      const matchSearch =
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.storage_bay && item.storage_bay.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [selectedCategory, catalogSearch, itemsList]);

  const pendingBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'pending').length,
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (bookingStatusFilter === 'all') return true;
      return b.status === bookingStatusFilter;
    });
  }, [bookings, bookingStatusFilter]);

  const handleQuantityChange = (itemId: number, qty: number) => {
    setCart((prev) => {
      const next = { ...prev };
      if (qty <= 0) {
        delete next[itemId];
      } else {
        next[itemId] = qty;
      }
      return next;
    });
  };

  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();

    if (!purpose.trim()) {
      setFeedbackMessage({
        type: 'error',
        text: language === 'ar' ? 'اكتب سبب طلب الأشغال اليدوية' : 'Please provide the activity purpose',
      });
      return;
    }

    const requestedItems = Object.entries(cart).map(([id, qty]) => ({
      equipmentId: Number(id),
      qty,
    }));

    if (requestedItems.length === 0) {
      setFeedbackMessage({
        type: 'error',
        text: language === 'ar' ? 'اختار خامة أو أداة واحدة على الأقل' : 'Select at least one item',
      });
      return;
    }

    for (const req of requestedItems) {
      const item = itemsList.find((i) => i.id === req.equipmentId);
      if (!item) continue;
      const check = calculateEquipmentAvailability(item, bookings, startDate, endDate, req.qty);
      if (!check.isAvailable) {
        setFeedbackMessage({
          type: 'error',
          text: `${t('insufficient_stock')} (${item.name}: المتاح فقط ${check.availableQuantity})`,
        });
        return;
      }
    }

    fetch('/api/handicrafts/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser?.id,
        unitId: selectedUnitId,
        startDate,
        endDate,
        purpose,
        items: requestedItems,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          fetchBookings();
          fetchHandicrafts();
          setCart({});
          setPurpose('');
          setFeedbackMessage({
            type: 'success',
            text:
              language === 'ar'
                ? 'طلب الأشغال اليدوية اتبعت ومستني موافقة قادة الأشغال اليدوية'
                : 'Handicrafts request submitted and awaiting approval',
          });
          setTimeout(() => setFeedbackMessage(null), 4000);
        } else {
          setFeedbackMessage({
            type: 'error',
            text: data.error || 'Failed to submit booking',
          });
        }
      })
      .catch((err) => {
        console.error('Handicraft booking submission error:', err);
        setFeedbackMessage({ type: 'error', text: 'Database connection error' });
      });
  };

  const handleUpdateBookingStatus = (
    bookingId: string,
    status: 'approved' | 'rejected' | 'returned'
  ) => {
    fetch('/api/handicrafts/bookings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId,
        status,
        actorUserId: currentUser?.id,
        approverId: currentUser?.id,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) {
          fetchBookings();
          fetchHandicrafts();
          const statusLabel =
            status === 'approved'
              ? language === 'ar'
                ? 'الموافقة على الطلب'
                : 'Approved'
              : status === 'rejected'
              ? language === 'ar'
                ? 'رفض الطلب'
                : 'Rejected'
              : language === 'ar'
              ? 'رجوع الخامات للمخزن'
              : 'Returned';
          setFeedbackMessage({
            type: 'success',
            text: language === 'ar' ? `تم: ${statusLabel}` : `Request marked as ${statusLabel}`,
          });
          setTimeout(() => setFeedbackMessage(null), 3500);
        } else {
          setFeedbackMessage({
            type: 'error',
            text: data.error || 'Failed to update status',
          });
        }
      })
      .catch((err) => console.error('Update handicraft booking error:', err));
  };

  const handleAddItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newQty === undefined) return;
    setIsSubmittingItem(true);
    try {
      const res = await fetch('/api/handicrafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newName.trim(),
          categoryId: newCatId,
          sku: newSku.trim() || undefined,
          totalQuantity: Number(newQty),
          storageBay: newBay.trim() || undefined,
          condition: newCondition,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsAddModalOpen(false);
        setNewName('');
        setNewSku('');
        setNewQty(10);
        setNewBay('مخزن الأشغال اليدوية');
        fetchHandicrafts();
        setFeedbackMessage({
          type: 'success',
          text: language === 'ar' ? 'الخامة اتضافت للأشغال اليدوية تمام!' : 'Handicraft item added!',
        });
        setTimeout(() => setFeedbackMessage(null), 3500);
      } else {
        setFeedbackMessage({ type: 'error', text: data.error || 'Failed to add item' });
      }
    } finally {
      setIsSubmittingItem(false);
    }
  };

  const handleEditItemSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    setIsSubmittingItem(true);
    try {
      const res = await fetch('/api/handicrafts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingItem.id,
          name: editingItem.name.trim(),
          categoryId: editingItem.category_id,
          sku: (editingItem.sku || '').trim(),
          totalQuantity: Number(editingItem.total_quantity),
          storageBay: (editingItem.storage_bay || '').trim(),
          condition: editingItem.condition,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setEditingItem(null);
        fetchHandicrafts();
        setFeedbackMessage({
          type: 'success',
          text: language === 'ar' ? 'بيانات الخامة اتعدلت تمام!' : 'Handicraft item updated!',
        });
        setTimeout(() => setFeedbackMessage(null), 3500);
      } else {
        setFeedbackMessage({ type: 'error', text: data.error || 'Failed to update item' });
      }
    } finally {
      setIsSubmittingItem(false);
    }
  };

  const handleDeleteItemSubmit = async () => {
    if (!deletingItem) return;
    setIsSubmittingItem(true);
    try {
      const res = await fetch(`/api/handicrafts?id=${deletingItem.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setDeletingItem(null);
        fetchHandicrafts();
        fetchBookings();
        setFeedbackMessage({
          type: 'success',
          text:
            language === 'ar'
              ? `(${deletingItem.name}) اتمسحت من مخزن الأشغال اليدوية!`
              : `(${deletingItem.name}) deleted permanently!`,
        });
        setTimeout(() => setFeedbackMessage(null), 3500);
      } else {
        setFeedbackMessage({ type: 'error', text: data.error || 'Failed to delete item' });
      }
    } finally {
      setIsSubmittingItem(false);
    }
  };

  if (!canAccessHandicrafts) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 text-center space-y-2 max-w-lg mx-auto mt-10">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
          {language === 'ar' ? 'مفيش صلاحية للأشغال اليدوية' : 'Handicrafts Access Restricted'}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {language === 'ar'
            ? 'اطلب من مدير النظام تفعيل صلاحية الأشغال اليدوية لحسابك.'
            : 'Ask the system administrator to enable handicrafts permissions for your account.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-[#161D1A] p-5 rounded-xl border border-[#E2DED6] dark:border-[#27342F] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2.5">
            <Scissors className="w-6 h-6 text-pink-600 dark:text-pink-400" strokeWidth={2} />
            <span>{language === 'ar' ? 'أشغال يدوية' : 'Handicrafts & Craft Supplies'}</span>
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            {language === 'ar'
              ? 'إدارة خامات وأدوات الأشغال اليدوية، تقديم طلبات الحجز، وموافقات قادة الأشغال اليدوية.'
              : 'Manage handicraft supplies, submit team booking requests, and approve/track checkouts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManageHandicrafts && (
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'ar' ? 'إضافة خامة / أداة' : 'Add Item'}</span>
            </button>
          )}

          <div className="inline-flex rounded-xl bg-stone-100 dark:bg-zinc-900 p-1 border border-stone-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'catalog'
                  ? 'bg-white dark:bg-zinc-800 text-pink-700 dark:text-pink-300 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              {language === 'ar' ? 'كتالوج الأشغال اليدوية' : 'Catalog'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-white dark:bg-zinc-800 text-pink-700 dark:text-pink-300 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900'
              }`}
            >
              <span>{language === 'ar' ? 'طلبات الحجز' : 'Requests'}</span>
              {pendingBookingsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                  {pendingBookingsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button type="button" onClick={() => setFeedbackMessage(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoadingData ? (
        <div className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-12 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <RefreshCw className="w-4 h-4 animate-spin text-pink-600" />
          <span>{language === 'ar' ? 'بنحمّل بيانات الأشغال اليدوية...' : 'Loading handicrafts...'}</span>
        </div>
      ) : activeTab === 'catalog' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left: Catalog & Filters */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white dark:bg-[#121214] p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-2.5" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder={language === 'ar' ? 'ابحث باسم الخامة أو الكود...' : 'Search item name or SKU...'}
                  className="w-full ps-9 pe-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-pink-500"
              >
                <option value="all">{language === 'ar' ? 'كل الأقسام' : 'All Categories'}</option>
                {categoriesList.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredItems.length === 0 ? (
              <div className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center space-y-2">
                <Palette className="w-8 h-8 text-pink-400 mx-auto" />
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  {language === 'ar' ? 'مفيش خامات أو أدوات متسجلة لسه' : 'No handicraft items yet'}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {canManageHandicrafts
                    ? language === 'ar'
                      ? 'دوس على "إضافة خامة / أداة" فوق عشان تبدأ تسجل الخامات.'
                      : 'Click "Add Item" above to register craft supplies.'
                    : language === 'ar'
                    ? 'قادة الأشغال اليدوية هيضيفوا الخامات المتاحة قريب.'
                    : 'Handicrafts leaders will add available items soon.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredItems.map((item) => {
                  const avail = calculateEquipmentAvailability(item, bookings, startDate, endDate, 1);
                  const currentInCart = cart[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-800">
                              {item.sku || `HC-${item.id}`}
                            </span>
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 mt-1.5">
                              {item.name}
                            </h3>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {(item as any).category_name || 'أشغال يدوية'} • {item.storage_bay || 'مخزن الأشغال اليدوية'}
                            </p>
                          </div>

                          {canManageHandicrafts && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingItem(item)}
                                title={language === 'ar' ? 'تعديل' : 'Edit'}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingItem(item)}
                                title={language === 'ar' ? 'حذف' : 'Delete'}
                                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                        <div className="text-xs">
                          <span className="text-zinc-500">{language === 'ar' ? 'المتاح:' : 'Available:'} </span>
                          <span
                            className={`font-bold ${
                              avail.availableQuantity > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {avail.availableQuantity} / {item.total_quantity}
                          </span>
                        </div>

                        {canBook && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuantityChange(item.id, Math.max(0, currentInCart - 1))}
                              disabled={currentInCart <= 0}
                              className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-bold">{currentInCart}</span>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuantityChange(
                                  item.id,
                                  Math.min(avail.availableQuantity, currentInCart + 1)
                                )
                              }
                              disabled={currentInCart >= avail.availableQuantity}
                              className="w-7 h-7 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Booking Request Form */}
          <div className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 h-fit space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <Calendar className="w-4 h-4 text-pink-600" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {language === 'ar' ? 'طلب حجز أشغال يدوية' : 'New Handicrafts Request'}
              </h2>
            </div>

            {!canBook ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                <Shield className="w-4 h-4 shrink-0" />
                <span>
                  {language === 'ar'
                    ? 'حسابك مسموح له يشوف الكتالوج بس، مش يطلب حجز.'
                    : 'Your account has view-only access and cannot submit booking requests.'}
                </span>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {language === 'ar' ? 'الفريق' : 'Unit'}
                  </label>
                  <select
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                  >
                    {accessibleUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {language === 'ar' ? u.name_ar : u.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {language === 'ar' ? 'من تاريخ' : 'Start Date'}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {language === 'ar' ? 'إلى تاريخ' : 'End Date'}
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {language === 'ar' ? 'الغرض / النشاط *' : 'Purpose *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder={language === 'ar' ? 'مثال: ورشة عمل اليوم الكشفي' : 'e.g. Troop craft workshop'}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                  <div className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                    {language === 'ar' ? 'الأصناف المختارة:' : 'Selected Items:'}
                  </div>
                  {Object.keys(cart).length === 0 ? (
                    <p className="text-[11px] text-zinc-400">
                      {language === 'ar' ? 'اختار الأصناف والكمية من الكتالوج' : 'Select items from the catalog'}
                    </p>
                  ) : (
                    Object.entries(cart).map(([id, qty]) => {
                      const it = itemsList.find((i) => i.id === Number(id));
                      return (
                        <div key={id} className="flex items-center justify-between text-xs">
                          <span className="truncate">{it?.name || `#${id}`}</span>
                          <span className="font-mono font-bold text-pink-600">x{qty}</span>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'إرسال الطلب' : 'Submit Request'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      ) : (
        /* Requests Tab */
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'pending', 'approved', 'returned'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setBookingStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  bookingStatusFilter === st
                    ? 'bg-pink-600 text-white border-pink-600'
                    : 'bg-white dark:bg-[#121214] text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                }`}
              >
                {st === 'all'
                  ? language === 'ar'
                    ? 'الكل'
                    : 'All'
                  : st === 'pending'
                  ? language === 'ar'
                    ? 'مستني موافقة'
                    : 'Pending'
                  : st === 'approved'
                  ? language === 'ar'
                    ? 'موافق عليه'
                    : 'Approved'
                  : language === 'ar'
                  ? 'رجع المخزن'
                  : 'Returned'}
              </button>
            ))}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-10 text-center text-xs text-zinc-500">
              {language === 'ar' ? 'مفيش طلبات حجز حالياً' : 'No handicraft booking requests found'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBookings.map((booking) => (
                <div
                  key={booking.id}
                  className="bg-white dark:bg-[#121214] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {booking.purpose}
                      </span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                          booking.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : booking.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : booking.status === 'returned'
                            ? 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {booking.status === 'pending'
                          ? language === 'ar'
                            ? 'مستني موافقة'
                            : 'Pending'
                          : booking.status === 'approved'
                          ? language === 'ar'
                            ? 'موافق عليه'
                            : 'Approved'
                          : booking.status === 'rejected'
                          ? language === 'ar'
                            ? 'مرفوض'
                            : 'Rejected'
                          : language === 'ar'
                          ? 'رجع المخزن'
                          : 'Returned'}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                      <span>{(booking as any).requester_name || 'قائد'}</span>
                      <span>&bull;</span>
                      <span>{language === 'ar' ? (booking as any).unit_name_ar : (booking as any).unit_name_en}</span>
                      <span>&bull;</span>
                      <span className="font-mono">
                        {booking.start_date} → {booking.end_date}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(booking.items || []).map((it: any, idx: number) => (
                        <span
                          key={idx}
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {it.equipment_name} <strong className="text-pink-600">x{it.quantity}</strong>
                        </span>
                      ))}
                    </div>

                    {(booking.reviewer_name || booking.approver_name) &&
                      (booking.user_id === currentUser?.id ||
                        canApprove ||
                        isSuperAdmin ||
                        currentUserScope?.scope_type === 'global' ||
                        can('admin.audit_logs') ||
                        can('users.manage_roles')) && (
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5 pt-1 flex-wrap">
                          <Shield className={`w-3.5 h-3.5 ${booking.status === 'rejected' ? 'text-rose-600' : 'text-emerald-600'}`} />
                          <span>
                            {booking.status === 'rejected'
                              ? language === 'ar'
                                ? `تم الرفض بواسطة: ${booking.reviewer_name || booking.approver_name}`
                                : `Rejected by: ${booking.reviewer_name || booking.approver_name}`
                              : language === 'ar'
                              ? `تم الاعتماد بواسطة: ${booking.reviewer_name || booking.approver_name}`
                              : `Approved by: ${booking.reviewer_name || booking.approver_name}`}
                          </span>
                          {booking.reviewed_at && (
                            <span className="font-mono text-[10px] text-zinc-400">
                              ({new Date(booking.reviewed_at).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })})
                            </span>
                          )}
                        </div>
                      )}
                  </div>

                  {canApprove && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {booking.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUpdateBookingStatus(booking.id, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{language === 'ar' ? 'موافقة' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateBookingStatus(booking.id, 'rejected')}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{language === 'ar' ? 'رفض' : 'Reject'}</span>
                          </button>
                        </>
                      )}
                      {booking.status === 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateBookingStatus(booking.id, 'returned')}
                          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-900 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'تأكيد الاسترجاع' : 'Mark Returned'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Item Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-md w-full max-h-[88dvh] overflow-y-auto p-5 pb-modal-safe sm:pb-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {language === 'ar' ? 'إضافة خامة / أداة أشغال يدوية' : 'Add Handicraft Item'}
              </h3>
              <button type="button" onClick={() => setIsAddModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <form onSubmit={handleAddItemSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الاسم *' : 'Name *'}</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'القسم' : 'Category'}</label>
                <select
                  value={newCatId}
                  onChange={(e) => setNewCatId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                >
                  {categoriesList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الكمية *' : 'Quantity *'}</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newQty}
                    onChange={(e) => setNewQty(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الكود (اختياري)' : 'SKU'}</label>
                  <input
                    type="text"
                    value={newSku}
                    onChange={(e) => setNewSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'مكان التخزين' : 'Storage Bay'}</label>
                <input
                  type="text"
                  value={newBay}
                  onChange={(e) => setNewBay(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingItem}
                  className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {language === 'ar' ? 'حفظ' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Item Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-md w-full max-h-[88dvh] overflow-y-auto p-5 pb-modal-safe sm:pb-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {language === 'ar' ? 'تعديل خامة / أداة' : 'Edit Handicraft Item'}
              </h3>
              <button type="button" onClick={() => setEditingItem(null)} className="cursor-pointer">
                <X className="w-4 h-4 text-zinc-400" />
              </button>
            </div>
            <form onSubmit={handleEditItemSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الاسم *' : 'Name *'}</label>
                <input
                  type="text"
                  required
                  value={editingItem.name}
                  onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'القسم' : 'Category'}</label>
                <select
                  value={editingItem.category_id}
                  onChange={(e) => setEditingItem({ ...editingItem, category_id: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                >
                  {categoriesList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الكمية *' : 'Quantity *'}</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingItem.total_quantity}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, total_quantity: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'الكود' : 'SKU'}</label>
                  <input
                    type="text"
                    value={editingItem.sku}
                    onChange={(e) => setEditingItem({ ...editingItem, sku: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{language === 'ar' ? 'مكان التخزين' : 'Storage Bay'}</label>
                <input
                  type="text"
                  value={editingItem.storage_bay}
                  onChange={(e) => setEditingItem({ ...editingItem, storage_bay: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  {language === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingItem}
                  className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {language === 'ar' ? 'حفظ التعديل' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Item Modal */}
      {deletingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white dark:bg-[#111827] border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-2xl shadow-2xl max-w-sm w-full max-h-[88dvh] overflow-y-auto p-5 pb-modal-safe sm:pb-5 space-y-4">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {language === 'ar' ? 'حذف خامة الأشغال اليدوية' : 'Delete Handicraft Item'}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {language === 'ar'
                ? `متأكد إنك عايز تمسح (${deletingItem.name}) نهائياً؟`
                : `Are you sure you want to permanently delete (${deletingItem.name})?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeleteItemSubmit}
                disabled={isSubmittingItem}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {language === 'ar' ? 'حذف' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
