import axios from 'axios';
import api from './client';
import { PanelLabel } from '../labels';
import { ServerPrinter } from '../print';

export interface PendingPanel {
  idOk: string;
  jobNumber: string;
  partNumber: string;
  panel: string;
  width: string | null;
  hgt: string | null;
  mold: string;
  moldName: string;
  position: string | null;
  // Set when this unit was marked DEFECTIVE earlier and is being re-checked.
  defect: string | null;
  // Kind of panel (Wall, Ceiling, TGC, Corner, 2R Panel…); decides which
  // molds it can come out of.
  panelIdentifier: string | null;
}

// A label the already inspected units of a scanned panel carry, to print
// again: QC PASS (good) or REPAIR with its defects.
export interface ReprintLabel {
  good: boolean;
  // Complete and sent to Kroger: the KROGER label instead of QC PASS.
  // Missing with an older server.
  kroger?: boolean;
  // How many units of the panel carry it.
  units: number;
  // Who inspected it (the label shows the initials); null if unknown.
  cleanerName: string | null;
  defect: string | null;
}

export type LookupResult =
  | {
      status: 'found';
      panel: PendingPanel;
      assignedUnits: number;
      completeUnits: number;
      defectUnits: number;
      // Of the units already inspected (empty when none is, or with an older server).
      labels: ReprintLabel[];
    }
  | { status: 'not_found' }
  | { status: 'not_assigned' }
  | { status: 'all_complete'; assignedUnits: number; labels: ReprintLabel[] }
  // The units not complete are with Repairs, which completes them itself.
  | { status: 'in_repair'; repairUnits: number; labels: ReprintLabel[] }
  | { status: 'error'; message: string };

export interface DefectType {
  id: number;
  name: string;
  requiresNote: boolean;
}

export type Verdict =
  | { result: 'GOOD' }
  // Complete like GOOD, but the panel goes to Kroger (KROGER label).
  | { result: 'KROGER' }
  | { result: 'DEFECT'; defectTypeIds: number[]; note?: string; photoBase64?: string };

// Which shift poured the panel — asked first, before the mold. Same values
// as the [Shift] the server records for the inspection itself.
export type PouredShift = 'First' | 'Second';

// What the cleaner answers after confirming the mold, before the verdict.
export interface InspectionChecks {
  goNoGo: 'GO' | 'NO-GO' | 'N/A';
  // T&G BAR: true = YES.
  tgBar: boolean;
  // Squareness: true = YES.
  squareness: boolean;
}

// Typed before the verdict: the machine and head the panel was made on ('N/A'
// when there's none), and its actual weight — or unableToWeigh (and no
// weight) when it couldn't be weighed.
export interface PanelMeasures {
  machine: string;
  head: string;
  actualWeight: number | null;
  unableToWeigh: boolean;
}

export type InspectResult =
  | {
      status: 'saved';
      // For the comments (saveInspectionComments).
      inspectionId: number;
      result: InspectionResult;
      defect: string | null;
      photoSaved: boolean;
      moldName: string;
      assignedUnits: number;
      completeUnits: number;
    }
  | { status: 'error'; message: string };

const connectionError = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) && !error.response
    ? 'No connection to the server. Check the Wi-Fi.'
    : fallback;

// GET /cleaning/lookup — see tafco-main src/app/api-mobile/molds/cleaning/lookup.
// Finds the unit of the scanned panel that an inspection would apply to.
export async function lookupPanel(label: PanelLabel): Promise<LookupResult> {
  try {
    const { data } = await api.get('/cleaning/lookup', {
      params: { job: label.jobNumber, part: label.panel },
    });
    return {
      status: 'found',
      panel: data.panel,
      assignedUnits: data.assignedUnits,
      completeUnits: data.completeUnits,
      defectUnits: data.defectUnits ?? 0,
      labels: data.labels ?? [],
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      const { data } = error.response;
      if (data?.reason === 'NOT_FOUND') return { status: 'not_found' };
      if (data?.reason === 'NOT_ASSIGNED') return { status: 'not_assigned' };
      if (data?.reason === 'ALL_COMPLETE') {
        return { status: 'all_complete', assignedUnits: data.assignedUnits, labels: data.labels ?? [] };
      }
      if (data?.reason === 'IN_REPAIR') {
        return { status: 'in_repair', repairUnits: data.repairUnits ?? 0, labels: data.labels ?? [] };
      }
    }
    return { status: 'error', message: connectionError(error, 'Server error. Try again in a moment.') };
  }
}

export interface Mold {
  code: string; // [All Molds].[Mold Number], e.g. DGV_M2AB_W
  name: string; // e.g. Mold 2 A&B
  group: string; // e.g. Walls
}

// GET /molds?all=1 — every mold, under each of its types (a mold of two types
// comes twice), for "Completed in".
export async function fetchMolds(): Promise<Mold[]> {
  const { data } = await api.get<{ molds: Mold[] }>('/molds', { params: { all: 1 } });
  return data.molds;
}

// A–Z, with the ones that ask for a note ("Other") last.
export const sortDefectTypes = (types: DefectType[]): DefectType[] =>
  [...types].sort(
    (a, b) =>
      Number(a.requiresNote) - Number(b.requiresNote) ||
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  );

// GET /defect-types — the list the operator picks from, sorted A–Z.
export async function fetchDefectTypes(): Promise<DefectType[]> {
  const { data } = await api.get<{ defectTypes: DefectType[] }>('/defect-types');
  return sortDefectTypes(data.defectTypes);
}

// POST /defect-types — saves a defect typed under "Other" to the list, for
// everyone. Returns the entry to select, or a message to show.
export async function addDefectType(
  name: string,
): Promise<{ ok: true; defectType: DefectType } | { ok: false; message: string }> {
  try {
    const { data } = await api.post<{ defectType: DefectType }>('/defect-types', { name });
    return { ok: true, defectType: data.defectType };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 400) {
      return { ok: false, message: error.response.data?.error ?? 'Check the defect name.' };
    }
    return { ok: false, message: connectionError(error, 'Could not add it. Try again.') };
  }
}

// POST /cleaning/inspect — GOOD completes the unit, DEFECT sends it to
// REPAIR; both are kept in the inspection history, with the checks
// (Go / NO-GO, T&G BAR). `completedMold` is the
// mold the operator says the panel came out of (it can differ from the one
// it was assigned to). `measures` is what's typed right before the verdict.
export async function inspectPanel(
  label: PanelLabel,
  verdict: Verdict,
  userId: number,
  completedMold: string,
  checks: InspectionChecks,
  pouredShift: PouredShift,
  measures: PanelMeasures,
): Promise<InspectResult> {
  try {
    const { data } = await api.post('/cleaning/inspect', {
      job: label.jobNumber,
      part: label.panel,
      userId,
      completedMold,
      ...checks,
      pouredShift,
      ...measures,
      ...verdict,
    });
    return {
      status: 'saved',
      inspectionId: data.inspectionId,
      result: data.result,
      defect: data.defect,
      photoSaved: !!data.photoSaved,
      moldName: data.completedMoldName ?? data.unit.moldName,
      assignedUnits: data.assignedUnits,
      completeUnits: data.completeUnits,
    };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'ALL_COMPLETE') {
      return { status: 'error', message: 'Every unit of this panel is already complete.' };
    }
    // Rejections the operator can act on (a missing description, a photo
    // too large, a unit marked defective today) come with a readable message.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (axios.isAxiosError(error) && (status === 400 || status === 409)) {
      return { status: 'error', message: error.response?.data?.error ?? 'Check the form.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

export interface PrintLabelData {
  jobNumber: string;
  partNumber: string;
  initials: string;
  good: boolean;
  // Not good, and sent to reorder: NCM (Non Conforming Material) instead of
  // REPAIR.
  ncm?: boolean;
  // Good, and sent to Kroger: KROGER instead of QC PASS.
  kroger?: boolean;
  // NO BUENO only: the defects as saved, e.g. "Shallow groove, Soft foam".
  defect?: string | null;
}

export type PrintLabelResult = { status: 'printed'; printer: string } | { status: 'error'; message: string };

// GET /cleaning/label-printers — the label printers installed on the server
// (Color Label 900, 3000…), for the operator to pick where a label prints.
export async function getLabelPrinters(): Promise<ServerPrinter[] | null> {
  try {
    const { data } = await api.get('/cleaning/label-printers', { timeout: 30000 });
    return data?.printers ?? [];
  } catch {
    return null;
  }
}

// POST /cleaning/print-label — the server prints the 6" x 2.01" label on
// `printer`, one of getLabelPrinters() the operator picked (see tafco-main
// src/app/api-mobile/molds/cleaning/print-label).
export async function printLabel(data: PrintLabelData, printer: string): Promise<PrintLabelResult> {
  try {
    const { data: answer } = await api.post('/cleaning/print-label', { ...data, printer }, { timeout: 40000 });
    return { status: 'printed', printer: answer?.printer ?? printer };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'PRINTER_NOT_FOUND') {
      return { status: 'error', message: `Printer not found: ${error.response.data.printer}. Ask the supervisor.` };
    }
    return { status: 'error', message: connectionError(error, 'Could not print the label. Try again.') };
  }
}

export type SaveCommentsResult = { status: 'saved' } | { status: 'error'; message: string };

// POST /cleaning/comments — the comments written next to the label, saved on
// that inspection (saving again replaces them).
export async function saveInspectionComments(
  inspectionId: number,
  userId: number,
  comments: string,
): Promise<SaveCommentsResult> {
  try {
    await api.post('/cleaning/comments', { inspectionId, userId, comments });
    return { status: 'saved' };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 400) {
      return { status: 'error', message: error.response.data?.error ?? 'Check the comments.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save the comments. Try again.') };
  }
}

export type InspectionResult = 'GOOD' | 'DEFECT' | 'KROGER';

// One Cleaning inspection: GOOD = QC PASS, DEFECT = sent to Repairs.
export interface CleaningInspection {
  id: string;
  idOk: string;
  jobNumber: string;
  partNumber: string;
  result: InspectionResult;
  moldName: string;
  cleanerName: string | null;
  at: string;
  // DEFECT only: the defects as its label printed them.
  defect: string | null;
}

export type CleaningLogResult =
  | {
      status: 'ok';
      inspections: CleaningInspection[];
      // Only on the first page (offset 0).
      counts?: Partial<Record<InspectionResult, number>>;
      hasMore: boolean;
    }
  | { status: 'error'; message: string };

// GET /cleaning/log — see tafco-main src/app/api-mobile/molds/cleaning/log.
// One page at a time: offset = how many the list already has.
export async function fetchCleaningLog(
  filter: { result?: InspectionResult; search?: string; date?: string } = {},
  page: { offset?: number; limit?: number } = {},
): Promise<CleaningLogResult> {
  try {
    const { data } = await api.get('/cleaning/log', {
      params: {
        result: filter.result || undefined,
        search: filter.search?.trim() || undefined,
        date: filter.date || undefined,
        offset: page.offset || undefined,
        limit: page.limit || undefined,
      },
    });
    return {
      status: 'ok',
      inspections: data.inspections ?? [],
      counts: data.counts,
      hasMore: data.hasMore === true,
    };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the log. Try again.') };
  }
}
