import axios from 'axios';
import api from './client';
import { PanelLabel } from '../labels';

// A unit still to pour (pending, or sent to reorder), the one marking the
// panel poured would take.
export interface PourUnit {
  idOk: string;
  jobNumber: string;
  partNumber: string;
  panel: string;
  width: string | null;
  hgt: string | null;
  mold: string;
  moldName: string;
  position: string | null;
  panelIdentifier: string | null;
  // The new piece of a unit Repairs sent to reorder.
  reorder: boolean;
}

export interface PourCounts {
  assignedUnits: number;
  // Still on the pour sheet.
  toPourUnits: number;
  // Poured, waiting on Cleaning.
  pouredUnits: number;
  completeUnits: number;
}

export type PourLookupResult =
  | ({ status: 'found'; unit: PourUnit } & PourCounts)
  | { status: 'not_found' }
  | { status: 'not_assigned' }
  // Every unit is already poured or complete.
  | ({ status: 'none_to_pour'; unit: PourUnit | null } & PourCounts)
  | { status: 'error'; message: string };

export type PourSaveResult =
  | ({ status: 'saved'; unit: PourUnit; moldName: string } & PourCounts)
  | { status: 'error'; message: string };

export type UndoPourResult = { status: 'undone' } | { status: 'error'; message: string };

const connectionError = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) && !error.response
    ? 'No connection to the server. Check the Wi-Fi.'
    : fallback;

const countsOf = (data: Partial<PourCounts>): PourCounts => ({
  assignedUnits: data.assignedUnits ?? 0,
  toPourUnits: data.toPourUnits ?? 0,
  pouredUnits: data.pouredUnits ?? 0,
  completeUnits: data.completeUnits ?? 0,
});

// GET /poured — see tafco-main src/app/api-mobile/molds/poured.
export async function lookupPour(label: PanelLabel): Promise<PourLookupResult> {
  try {
    const { data } = await api.get('/poured', {
      params: { job: label.jobNumber, part: label.panel },
    });
    return { status: 'found', unit: data.panel, ...countsOf(data) };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      const { data } = error.response;
      if (data?.reason === 'NOT_FOUND') return { status: 'not_found' };
      if (data?.reason === 'NOT_ASSIGNED') return { status: 'not_assigned' };
      if (data?.reason === 'NONE_TO_POUR') {
        return { status: 'none_to_pour', unit: data.panel ?? null, ...countsOf(data) };
      }
    }
    return { status: 'error', message: connectionError(error, 'Server error. Try again in a moment.') };
  }
}

// POST /poured — takes the panel off the pour sheet (POURED) without
// completing it: Cleaning still scans it. `mold` is the mold it ran in.
export async function markPoured(
  label: PanelLabel,
  userId: number,
  mold: string,
): Promise<PourSaveResult> {
  try {
    const { data } = await api.post('/poured', {
      job: label.jobNumber,
      part: label.panel,
      userId,
      mold,
    });
    return { status: 'saved', unit: data.unit, moldName: data.pouredMoldName, ...countsOf(data) };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NONE_TO_POUR') {
      return { status: 'error', message: 'Every piece of this panel is already poured or complete.' };
    }
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if (axios.isAxiosError(error) && (status === 400 || status === 403)) {
      return { status: 'error', message: error.response?.data?.error ?? 'Could not save. Try again.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}

// POST /poured/undo — puts a unit just marked by mistake back on the pour sheet.
export async function undoPoured(idOk: string, userId: number): Promise<UndoPourResult> {
  try {
    await api.post('/poured/undo', { idOk, userId });
    return { status: 'undone' };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 409) {
      return { status: 'error', message: error.response.data?.error ?? 'Could not undo.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not undo. Try again.') };
  }
}

// "Find the panel manually" by hand: a mold that has units to pour…
export interface PourMold {
  mold: string;
  moldName: string;
  // [All Molds].[Mold Name]: Walls, Corners, … ("Other" when unknown).
  type: string;
  toPourUnits: number;
  // Marked poured, waiting on Cleaning (can be put back).
  pouredUnits: number;
}

// …and each of its units, in mold board order.
export interface PourBoardUnit {
  idOk: string;
  jobNumber: string;
  partNumber: string;
  panel: string;
  width: string | null;
  hgt: string | null;
  position: string | null;
  reorder: boolean;
  // Poured tab only: when, by whom, and the mold it ran in.
  pouredAt?: string | null;
  pouredByName?: string | null;
  pouredMoldName?: string | null;
  // Mark as Poured's answers (none when it was marked by scanning).
  operator?: string | null;
  shift?: string | null;
  setUp?: boolean | null;
  change?: boolean | null;
  hour?: string | null;
  station?: string | null;
  comments?: string | null;
}

export type PourMoldsResult =
  | { status: 'ok'; molds: PourMold[] }
  | { status: 'error'; message: string };

export type PourBoardResult =
  | { status: 'ok'; units: PourBoardUnit[] }
  | { status: 'error'; message: string };

export type MarkManyResult =
  // skipped: no longer on the pour sheet (someone else got there first).
  | { status: 'saved'; marked: string[]; skipped: number }
  | { status: 'error'; message: string };

// GET /poured/board — see tafco-main src/app/api-mobile/molds/poured/board.
export async function fetchPourMolds(): Promise<PourMoldsResult> {
  try {
    const { data } = await api.get('/poured/board');
    return { status: 'ok', molds: data.molds ?? [] };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the molds. Try again.') };
  }
}

// GET /poured/board?mold= — that mold's units still on the pour sheet, or
// (poured) the ones already marked poured.
export async function fetchPourUnits(mold: string, poured = false): Promise<PourBoardResult> {
  try {
    const { data } = await api.get('/poured/board', { params: { mold, poured: poured ? 1 : undefined } });
    return { status: 'ok', units: data.units ?? [] };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the panels. Try again.') };
  }
}


// What Mark as Poured asks for each panel — the same as the web
// (tafco-main src/lib/pourRecords.ts, [Panel Pour Records]).
export type PourShift = 'First' | 'Second';

export interface PourPanelAnswers {
  idOk: string;
  operator: string;
  shift: PourShift;
  setUp: boolean;
  change: boolean;
  hour: string; // HH:MM
  station: string;
  // [All Molds].[Mold Number] it ran in; undefined = its assigned mold.
  mold?: string;
  comments?: string;
}

const saveError = (error: unknown) => {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  if (axios.isAxiosError(error) && (status === 400 || status === 403)) {
    return error.response?.data?.error ?? 'Could not save. Try again.';
  }
  return connectionError(error, 'Could not save. Try again.');
};

// POST /poured/board — marks the checked units POURED with their answers.
export async function markPouredMany(panels: PourPanelAnswers[], userId: number): Promise<MarkManyResult> {
  try {
    const { data } = await api.post('/poured/board', { panels, userId });
    return { status: 'saved', marked: data.marked ?? [], skipped: data.skipped ?? 0 };
  } catch (error) {
    return { status: 'error', message: saveError(error) };
  }
}

// POST /poured/board (undo) — puts POURED units back on the pour sheet.
export async function undoPouredMany(idOks: string[], userId: number): Promise<MarkManyResult> {
  try {
    const { data } = await api.post('/poured/board', { idOks, userId, undo: true });
    return { status: 'saved', marked: data.marked ?? [], skipped: data.skipped ?? 0 };
  } catch (error) {
    return { status: 'error', message: saveError(error) };
  }
}
