import { INITIAL_UNITS } from './data';
import { Unit } from './types';

export function matchFolderToUnitId(
  folderName: string,
  folderId?: string | null,
  units: Unit[] = INITIAL_UNITS
): number | null {
  if (folderId) {
    const idMatch = String(folderId).match(/^unit-(\d+)$/);
    if (idMatch) return Number(idMatch[1]);
  }

  const f = (folderName || '').trim().toLowerCase();
  if (!f) return null;
  const fClean = f.replace(/[^a-z0-9]/g, '');

  for (const unit of units) {
    const en = unit.name_en.trim().toLowerCase();
    const ar = unit.name_ar.trim().toLowerCase();
    if (f === en || f === ar) return unit.id;
    const enClean = en.replace(/[^a-z0-9]/g, '');
    if (fClean && enClean && fClean === enClean) return unit.id;

    if (unit.id === 1 && (fClean === 'ashbala' || fClean === 'cubsa')) return 1;
    if (unit.id === 2 && (fClean === 'ashbalb' || fClean === 'cubsb')) return 2;
    if (unit.id === 3 && (fClean === 'zahrata' || fClean === 'browniesa')) return 3;
    if (unit.id === 4 && (fClean === 'zahratb' || fClean === 'browniesb')) return 4;
    if (unit.id === 5 && (fClean === 'kashafaa' || fClean === 'scoutsa')) return 5;
    if (unit.id === 6 && (fClean === 'kashafab' || fClean === 'scoutsb')) return 6;
    if (unit.id === 7 && (fClean === 'morshdata' || fClean === 'guidesa')) return 7;
    if (unit.id === 8 && (fClean === 'morshdatb' || fClean === 'guidesb')) return 8;
    if (unit.id === 9 && (fClean === 'motakadem' || fClean === 'advanced' || fClean === 'advancedscouts')) return 9;
    if (unit.id === 10 && (fClean === 'ra2edat' || fClean === 'raedat' || fClean === 'seniorguides')) return 10;
    if (unit.id === 11 && (fClean === 'gawala' || fClean === 'rovers')) return 11;
    if (unit.id === 12 && (fClean === 'leaders' || fClean === 'leadership' || fClean === 'leadershipstaff')) return 12;
  }

  return null;
}

export function normalizeEventSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'event';
}

export function matchesAssignedEvent(
  folder: { id?: string | null; name?: string | null; eventId?: string | null },
  assignedEventIds: string[]
): boolean {
  if (!assignedEventIds || assignedEventIds.length === 0) return false;
  const assignedNorm = assignedEventIds.map((e) => e.trim().toLowerCase());
  const candidates = [
    folder.eventId,
    folder.id,
    folder.name,
    folder.name ? normalizeEventSlug(folder.name) : null,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  return candidates.some((c) => assignedNorm.includes(c));
}
