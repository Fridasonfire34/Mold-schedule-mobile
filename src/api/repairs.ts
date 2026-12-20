import axios from 'axios';
import api, { API_BASE_URL } from './client';
import { PanelLabel } from '../labels';
import { PendingPanel } from './panels';

// REPAIRED = fixed (the unit becomes REPAIRED, finished); REORDER = can't be fixed,
// it's made again.
export type RepairDecision = 'REPAIRED' | 'REORDER';

// A unit Cleaning marked defective, now in Repairs (REPAIR status).
export interface RepairUnit extends PendingPanel {
  // What Cleaning checked (the starting point to confirm or change).
  defectTypeIds: number[];
  defectNote: string | null;
  // Cleaning took a photo of the defect (see defectPhotoUrl).
  hasPhoto: boolean;
  // When and by whom it was marked defective.
  markedAt: string | null;
  markedByName: string | null;
}

// A unit Cleaning marked GOOD: Repairs (or an administrator) can send it to
// reorder if it turns out to be defective (reorderGoodUnit).
export interface GoodUnit {
  idOk: string;
  completedAt: string | null;
  completedByName: string | null;
  moldName: string;
}

// A complete unit (Good, in repair or repaired): once every unit of the panel
// is, Repairs, Mold users and administrators can put it back to not complete
// (uncompleteUnits).
export interface DoneUnit {
  idOk: string;
  status: 'GOOD' | 'REPAIR' | 'REPAIRED';
  completedAt: string | null;
  completedByName: string | null;
  defect: string | null;
  moldName: string;
}

// A piece sent to reorder and not poured again yet: one sent by mistake goes
// back (undoReorder) until Metal Room runs it (ranAt).
export interface ReorderedUnit {
  idOk: string;
  caseId: number | null;
  reorderedAt: string | null;
  reorderedByName: string | null;
  ranAt: string | null;
  defect: string | null;
  moldName: string;
}

// What both kinds of panel found have in common. allComplete: every
// assigned unit is complete (none left for Cleaning to scan).
interface PanelUnits {
  assignedUnits: number;
  reorderUnits: number;
  goodUnits: GoodUnit[];
  // Missing (empty) with an older server.
  doneUnits: DoneUnit[];
  // Not complete yet, or poured: can go to reorder without a Cleaning defect.
  pendingUnits: RepairUnit[];
  // Missing (empty) with an older server.
  reorderedUnits: ReorderedUnit[];
  allComplete: boolean;
}

export type RepairLookupResult =
  | ({
      status: 'found';
      // Every unit of the panel in repair, oldest first. A label can't tell
      // identical units apart, so with more than one the operator picks the
      // piece in front of them.
      units: RepairUnit[];
      // Units in repair.
      defectUnits: number;
    } & PanelUnits)
  | { status: 'not_found' }
  | { status: 'not_assigned' }
  // No unit of the panel is in repair (none marked defective by Cleaning,
  // or all of them already repaired / sent to reorder).
  | ({ status: 'none_pending'; panel: PendingPanel | null } & PanelUnits)
  | { status: 'error'; message: string };

const panelUnits = (data: any): PanelUnits => {
  const doneUnits: DoneUnit[] = data.doneUnits ?? [];
  return {
    assignedUnits: data.assignedUnits ?? 0,
    reorderUnits: data.reorderUnits ?? 0,
    goodUnits: data.goodUnits ?? [],
    doneUnits,
    pendingUnits: data.pendingUnits ?? [],
    reorderedUnits: data.reorderedUnits ?? [],
    allComplete: doneUnits.length > 0 && (data.completeUnits ?? 0) >= (data.assignedUnits ?? 0),
  };
};

export type RepairSaveResult =
  // caseId: its [Panel Repairs] case, to print a REORDER's Re-Order Sheet
  // (null with an older server).
  // defect: as saved (Repairs' confirmed or changed one), for its label.
  | { status: 'saved'; decision: RepairDecision; caseId: string | null; defect: string | null }
  | { status: 'error'; message: string };

const connectionError = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) && !error.response
    ? 'No connection to the server. Check the Wi-Fi.'
    : fallback;

// GET /repairs/lookup — see tafco-main src/app/api-mobile/molds/repairs/lookup.
export async function lookupRepair(label: PanelLabel): Promise<RepairLookupResult> {
  try {
    const { data } = await api.get('/repairs/lookup', {
      params: { job: label.jobNumber, part: label.panel },
    });
    return {
      status: 'found',
      units: data.units ?? [],
      defectUnits: data.defectUnits ?? 0,
      ...panelUnits(data),
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      const { data } = error.response;
      if (data?.reason === 'NOT_FOUND') return { status: 'not_found' };
      if (data?.reason === 'NOT_ASSIGNED') return { status: 'not_assigned' };
      if (data?.reason === 'NONE_PENDING') {
        return { status: 'none_pending', panel: data.panel ?? null, ...panelUnits(data) };
      }
    }
    return { status: 'error', message: connectionError(error, 'Server error. Try again in a moment.') };
  }
}

// GET /repairs/photo — the photo Cleaning took when it marked the unit
// defective, as an image URL for <Image>.
export const defectPhotoUrl = (idOk: string) =>
  `${API_BASE_URL}/repairs/photo?idOk=${encodeURIComponent(idOk)}`;

export interface DefectSelection {
  defectTypeIds: number[];
  // Text for "Other".
  note: string;
}

// POST /repairs/status — the unit was repaired (REPAIRED) or has to be
// reordered, with the defect as the operator confirmed or changed it.
export async function saveRepairDecision(
  idOk: string,
  decision: RepairDecision,
  userId: number,
  defect: DefectSelection,
): Promise<RepairSaveResult> {
  try {
    const { data } = await api.post('/repairs/status', {
      idOk,
      status: decision,
      userId,
      defectTypeIds: defect.defectTypeIds,
      defectNote: defect.note,
    });
    return {
      status: 'saved',
      decision,
      caseId: data?.repairCaseId != null ? String(data.repairCaseId) : null,
      defect: data?.defect ?? null,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_IN_REPAIR') {
      return { status: 'error', message: 'Someone already finished this panel.' };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'REORDER_ONLY') {
      return { status: 'error', message: 'You can only send panels to reorder.' };
    }
    if (axios.isAxiosError(error) && error.response?.status === 400) {
      return { status: 'error', message: error.response.data?.error ?? 'Check the defect.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// POST /repairs/undo — a unit marked REPAIRED by mistake goes back to repair
// (REPAIR), so it can be scanned again and sent to reorder.
export async function undoRepair(
  idOk: string,
  userId: number,
): Promise<{ status: 'undone' } | { status: 'error'; message: string }> {
  try {
    await api.post('/repairs/undo', { idOk, userId });
    return { status: 'undone' };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_REPAIRED') {
      return { status: 'error', message: 'This piece is not marked repaired anymore.' };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs or Mold can undo a repair.' };
    }
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      // A server without this endpoint answers with its HTML 404 page.
      return {
        status: 'error',
        message: error.response.data?.error
          ? 'This piece is not in Mold Schedule.'
          : 'The server does not have this option yet. Ask to update it.',
      };
    }
    return { status: 'error', message: connectionError(error, 'Could not undo. Try again.') };
  }
}

// Where an undone reorder went back to (repairs/undo-reorder).
export type ReorderBack = 'REPAIR' | 'GOOD' | 'PENDING' | 'POURED';

// POST /repairs/undo-reorder — a piece sent to reorder by mistake goes back to
// where it was (in repair, Good, not complete or poured), until Metal Room
// runs its reorder.
export async function undoReorder(
  idOk: string,
  userId: number,
): Promise<{ status: 'undone'; back: ReorderBack } | { status: 'error'; message: string }> {
  try {
    const { data } = await api.post('/repairs/undo-reorder', { idOk, userId });
    return { status: 'undone', back: data?.back ?? 'REPAIR' };
  } catch (error) {
    const reason = axios.isAxiosError(error) ? error.response?.data?.reason : undefined;
    if (reason === 'NOT_REORDERED') {
      return { status: 'error', message: 'This piece is not waiting for reorder anymore.' };
    }
    if (reason === 'ALREADY_RAN') {
      return {
        status: 'error',
        message: 'Metal Room already ran this reorder. Ask them to undo Ran first.',
      };
    }
    if (reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs or Mold can undo a reorder.' };
    }
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return {
        status: 'error',
        message: error.response.data?.error
          ? 'This piece is not in Mold Schedule.'
          : 'The server does not have this option yet. Ask to update it.',
      };
    }
    return { status: 'error', message: connectionError(error, 'Could not undo. Try again.') };
  }
}

// A server without the endpoint answers with its HTML 404 page (no `error`).
const missingEndpoint = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 404 && !error.response.data?.error;

// POST /repairs/reorder-good — a unit Cleaning marked GOOD is defective after
// all: straight to reorder with the defect Repairs found (like a REORDER of
// saveRepairDecision).
export async function reorderGoodUnit(
  idOk: string,
  userId: number,
  defect: DefectSelection,
): Promise<RepairSaveResult> {
  try {
    const { data } = await api.post('/repairs/reorder-good', {
      idOk,
      userId,
      defectTypeIds: defect.defectTypeIds,
      defectNote: defect.note,
    });
    return {
      status: 'saved',
      decision: 'REORDER',
      caseId: data?.repairCaseId != null ? String(data.repairCaseId) : null,
      defect: data?.defect ?? null,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_GOOD') {
      return { status: 'error', message: 'This piece is not marked good anymore.' };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs or Mold can reorder a good panel.' };
    }
    if (missingEndpoint(error)) {
      return { status: 'error', message: 'The server does not have this option yet. Ask to update it.' };
    }
    if (axios.isAxiosError(error) && error.response?.status === 400) {
      return { status: 'error', message: error.response.data?.error ?? 'Check the defect.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// POST /repairs/good-to-repair — a unit Cleaning marked GOOD by mistake has a
// defect that can be fixed: it goes to REPAIR with the defect Repairs found
// (like Cleaning's DEFECT), even when the rest of the panel isn't complete.
export async function sendGoodToRepair(
  idOk: string,
  userId: number,
  defect: DefectSelection,
): Promise<{ status: 'done'; defect: string | null } | { status: 'error'; message: string }> {
  try {
    const { data } = await api.post('/repairs/good-to-repair', {
      idOk,
      userId,
      defectTypeIds: defect.defectTypeIds,
      defectNote: defect.note,
    });
    return { status: 'done', defect: data?.defect ?? null };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_GOOD') {
      return { status: 'error', message: 'This piece is not marked good anymore.' };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs can send a good panel to repair.' };
    }
    if (missingEndpoint(error)) {
      return { status: 'error', message: 'The server does not have this option yet. Ask to update it.' };
    }
    if (axios.isAxiosError(error) && error.response?.status === 400) {
      return { status: 'error', message: error.response.data?.error ?? 'Check the defect.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// POST /repairs/mark-good — a unit Cleaning marked defective by mistake goes
// back to GOOD (its repair case is cancelled).
export async function markUnitGood(
  idOk: string,
  userId: number,
): Promise<{ status: 'done' } | { status: 'error'; message: string }> {
  try {
    await api.post('/repairs/mark-good', { idOk, userId });
    return { status: 'done' };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_IN_REPAIR') {
      return { status: 'error', message: 'Someone already finished this panel.' };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs can mark a panel good.' };
    }
    if (missingEndpoint(error)) {
      return { status: 'error', message: 'The server does not have this option yet. Ask to update it.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// POST /repairs/uncomplete — every unit of the panel is complete and some
// shouldn't be: back to not complete, so Cleaning scans them again.
export async function uncompleteUnits(
  idOks: string[],
  userId: number,
): Promise<{ status: 'done' } | { status: 'error'; message: string }> {
  try {
    await api.post('/repairs/uncomplete', { idOks, userId });
    return { status: 'done' };
  } catch (error) {
    const reason = axios.isAxiosError(error) ? error.response?.data?.reason : undefined;
    if (reason === 'NOT_COMPLETE') {
      return { status: 'error', message: 'A piece is not complete anymore. Scan the panel again.' };
    }
    if (reason === 'NOT_ALL_COMPLETE') {
      return { status: 'error', message: 'Not every piece of this panel is complete. Cleaning can still scan one.' };
    }
    if (reason === 'NOT_ALLOWED') {
      return { status: 'error', message: 'Only Repairs or Mold can do this.' };
    }
    if (missingEndpoint(error)) {
      return { status: 'error', message: 'The server does not have this option yet. Ask to update it.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// The server stores its local time, and the driver hands it over labeled as
// UTC — formatting in UTC shows it as it was stored.
export const formatServerTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
      })
    : null;

export type RepairCaseStatus = 'IN REPAIR' | 'REPAIRED' | 'REORDER' | 'CANCELLED';

// One row of [Panel Repairs]: a unit Cleaning marked defective and what
// became of it.
export interface RepairCase {
  id: string;
  idOk: string;
  jobNumber: string | null;
  partNumber: string | null;
  moldName: string;
  status: RepairCaseStatus;
  // What Cleaning marked…
  defect: string | null;
  markedAt: string | null;
  markedByName: string | null;
  // …and what Repairs confirmed or changed it to.
  finalDefect: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  // REORDER only: the new piece was cleaned and marked Good (with several
  // pieces, once all of them were).
  reorderCompletedAt: string | null;
  reorderCompletedByName: string | null;
  // Pieces of the same panel sent to reorder the same day are one row: how
  // many, their cases (one Re-Order Sheet), and how many new ones are done.
  // Every other row is a single case. Missing with an older server.
  qty?: number;
  caseIds?: string[];
  reorderCompletedQty?: number;
}

export type RepairLogResult =
  | {
      status: 'ok';
      cases: RepairCase[];
      // Only on the first page (offset 0).
      counts?: Partial<Record<RepairCaseStatus, number>>;
      // There are older cases after this page.
      hasMore: boolean;
    }
  | { status: 'error'; message: string };

// GET /repairs/log — see tafco-main src/app/api-mobile/molds/repairs/log.
// One page at a time: offset = how many cases the list already has.
export async function fetchRepairLog(
  filter: { status?: RepairCaseStatus; search?: string; date?: string } = {},
  page: { offset?: number; limit?: number } = {},
): Promise<RepairLogResult> {
  try {
    const { data } = await api.get('/repairs/log', {
      params: {
        status: filter.status || undefined,
        search: filter.search?.trim() || undefined,
        // YYYY-MM-DD: anything marked, resolved or reorder-completed that day.
        date: filter.date || undefined,
        offset: page.offset || undefined,
        limit: page.limit || undefined,
      },
    });
    return {
      status: 'ok',
      cases: data.cases ?? [],
      counts: data.counts,
      hasMore: data.hasMore === true,
    };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the log. Try again.') };
  }
}
