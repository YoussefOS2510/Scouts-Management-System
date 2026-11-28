export interface SubdivisionTerms {
  singularAr: string;      // سداسي / طليعة / رهط
  pluralAr: string;        // سداسيات / طلائع / رهوط
  singularEn: string;      // Six / Patrol / Clan
  pluralEn: string;        // Sixes / Patrols / Clans
  unassignedAr: string;    // بدون سداسي محدد / بدون طليعة محددة / بدون رهط محدد
  unassignedEn: string;    // Unassigned to Six / Unassigned to Patrol / Unassigned to Clan
  boardTitleAr: string;    // لوحة توزيع سداسيات مرحلة: / لوحة توزيع طلائع مرحلة: / لوحة توزيع رهوط مرحلة:
  boardTitleEn: string;    // Sixes Distribution Board: / Patrol Distribution Board: / Clan Distribution Board:
  addNewAr: string;        // إضافة سداسي جديد / إضافة طليعة جديدة / إضافة رهط جديد
  addNewEn: string;        // + Add New Six / + Add New Patrol / + Add New Clan
  editTitleAr: string;     // تعديل اسم السداسي / تعديل اسم الطليعة / تعديل اسم الرهط
  editTitleEn: string;     // Edit Six Name / Edit Patrol Name / Edit Clan Name
  deleteTitleAr: string;   // حذف السداسي / حذف الطليعة / حذف الرهط
  deleteTitleEn: string;   // Delete Six / Delete Patrol / Delete Clan
  placeholderAr: string;   // مثال: سداسي الفل الأبيض / مثال: طليعة الفهد / مثال: رهط القديس مارمرقس
  placeholderEn: string;   // e.g. White Jasmine Six / e.g. Panther Patrol / e.g. St. Mark Clan
  isApplicable: boolean;   // false for leadership
}

/**
 * Returns accurate scouting subdivision terminology depending on the scout unit or stage group.
 * In Scouting traditions:
 * - Cubs & Brownies (Ashbal & Zahrat): "سداسيات" (Sixes)
 * - Scouts, Guides, Advanced, Senior Guides: "طلائع" (Patrols)
 * - Rovers (Gawala): "رهوط" (Clans)
 * - Leadership: Not applicable
 */
export function getSubdivisionTerms(unitIdOrStageGroup?: number | string | null): SubdivisionTerms {
  let stage = '';
  if (typeof unitIdOrStageGroup === 'number') {
    if (unitIdOrStageGroup === 1 || unitIdOrStageGroup === 2) stage = 'cubs';
    else if (unitIdOrStageGroup === 3 || unitIdOrStageGroup === 4) stage = 'brownies';
    else if (unitIdOrStageGroup === 5 || unitIdOrStageGroup === 6) stage = 'scouts';
    else if (unitIdOrStageGroup === 7 || unitIdOrStageGroup === 8) stage = 'guides';
    else if (unitIdOrStageGroup === 9) stage = 'advanced_scouts';
    else if (unitIdOrStageGroup === 10) stage = 'senior_guides';
    else if (unitIdOrStageGroup === 11) stage = 'rovers';
    else if (unitIdOrStageGroup === 12) stage = 'leadership';
  } else if (typeof unitIdOrStageGroup === 'string') {
    stage = unitIdOrStageGroup.toLowerCase().trim();
  }

  // 1. Cubs & Brownies (أشبال وزهرات -> سداسيات)
  if (stage === 'cubs' || stage === 'brownies' || stage.includes('شبال') || stage.includes('زهرات')) {
    return {
      singularAr: 'سداسي',
      pluralAr: 'سداسيات',
      singularEn: 'Six',
      pluralEn: 'Sixes',
      unassignedAr: 'من غير سداسي',
      unassignedEn: 'Unassigned to Six',
      boardTitleAr: 'توزيع سداسيات:',
      boardTitleEn: 'Sixes Distribution Board:',
      addNewAr: 'سداسي جديد',
      addNewEn: 'Add New Six',
      editTitleAr: 'تعديل اسم السداسي',
      editTitleEn: 'Edit Six Name',
      deleteTitleAr: 'مسح السداسي',
      deleteTitleEn: 'Confirm Six Deletion',
      placeholderAr: 'زي: سداسي الفل الأبيض أو النسر',
      placeholderEn: 'e.g. White Jasmine Six',
      isApplicable: true,
    };
  }

  // 2. Rovers (جوالة -> رهوط)
  if (stage === 'rovers' || stage.includes('جوالة') || stage.includes('جواله')) {
    return {
      singularAr: 'رهط',
      pluralAr: 'رهوط',
      singularEn: 'Clan',
      pluralEn: 'Clans',
      unassignedAr: 'من غير رهط',
      unassignedEn: 'Unassigned to Clan',
      boardTitleAr: 'توزيع رهوط:',
      boardTitleEn: 'Clan Distribution Board:',
      addNewAr: 'رهط جديد',
      addNewEn: 'Add New Clan',
      editTitleAr: 'تعديل اسم الرهط',
      editTitleEn: 'Edit Clan Name',
      deleteTitleAr: 'مسح الرهط',
      deleteTitleEn: 'Confirm Clan Deletion',
      placeholderAr: 'زي: رهط القديس مارمرقس',
      placeholderEn: 'e.g. St. Mark Clan',
      isApplicable: true,
    };
  }

  // 3. Leadership (قادة)
  if (stage === 'leadership' || stage === 'leaders' || stage.includes('قادة') || stage.includes('قاده')) {
    return {
      singularAr: 'قيادة',
      pluralAr: 'قيادات',
      singularEn: 'Leadership',
      pluralEn: 'Leadership',
      unassignedAr: '—',
      unassignedEn: 'N/A',
      boardTitleAr: 'هيئة القيادة والتدريب',
      boardTitleEn: 'Leadership & Staff Board',
      addNewAr: '—',
      addNewEn: 'N/A',
      editTitleAr: '—',
      editTitleEn: 'N/A',
      deleteTitleAr: '—',
      deleteTitleEn: 'N/A',
      placeholderAr: '',
      placeholderEn: '',
      isApplicable: false,
    };
  }

  // 4. Scouts, Guides, Motakadem, Raedat (كشافة، مرشدات، متقدم، رائدات -> طلائع)
  return {
    singularAr: 'طليعة',
    pluralAr: 'طلائع',
    singularEn: 'Patrol',
    pluralEn: 'Patrols',
    unassignedAr: 'من غير طليعة',
    unassignedEn: 'Unassigned to Patrol',
    boardTitleAr: 'توزيع طلائع:',
    boardTitleEn: 'Patrol Distribution Board:',
    addNewAr: 'طليعة جديدة',
    addNewEn: 'Add New Patrol',
    editTitleAr: 'تعديل اسم الطليعة',
    editTitleEn: 'Edit Patrol Name',
    deleteTitleAr: 'مسح الطليعة',
    deleteTitleEn: 'Confirm Patrol Deletion',
    placeholderAr: 'زي: طليعة الفهد أو النسر',
    placeholderEn: 'e.g. Panther Patrol',
    isApplicable: true,
  };
}

