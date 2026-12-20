import axios from 'axios';
import api from './client';

// One panel of a job: its units, how many are complete and how many are left.
export interface JobPanel {
  jobNumber: string;
  partNumber: string;
  width: string | null;
  hgt: string | null;
  moldName: string;
  assignedUnits: number;
  completeUnits: number;
  remainingUnits: number;
  lastCompletedAt: string | null;
}

export interface JobTotals {
  assignedUnits: number;
  completeUnits: number;
  remainingUnits: number;
  lastCompletedAt: string | null;
}

// A job whose number contains what was searched, with its panels.
export interface JobSummary {
  jobNumber: string;
  panels: JobPanel[];
  totals: JobTotals;
}

export type JobResult =
  | { status: 'found'; jobs: JobSummary[]; truncated: boolean }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

// One unit waiting for Cleaning (POURED), with its pour record (Details).
// The fields after pouredByName come from a newer server; an older one
// leaves them out.
export interface WaitingUnit {
  idOk: string;
  jobNumber: string;
  partNumber: string;
  width: string | null;
  hgt: string | null;
  // The mold it was poured in (the assigned one when not recorded).
  moldName: string;
  pouredAt: string | null;
  pouredByName: string | null;
  pouredById?: number | null;
  // The shift the pour time falls in.
  pouredShift?: string | null;
  // null: marked by a Mold user in the app; CLEANER: by the cleaner.
  pouredSource?: string | null;
  assignedMoldName?: string | null;
  panel?: string | null;
  position?: string | number | null;
  panelIdentifier?: string | null;
  assignedAt?: string | null;
  // The re-pour of a piece sent to reorder.
  isReorder?: boolean;
}

export type WaitingResult =
  | { status: 'ok'; units: WaitingUnit[]; truncated: boolean }
  | { status: 'error'; message: string };

const connectionError = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) && !error.response
    ? 'No connection to the server. Check the Wi-Fi.'
    : fallback;

// GET /jobs?job= (part of a job number) — see tafco-main-doors-chk src/app/api-mobile/molds/jobs.
export async function fetchJob(job: string): Promise<JobResult> {
  try {
    const { data } = await api.get('/jobs', { params: { job } });
    return { status: 'found', jobs: data.jobs ?? [], truncated: data.truncated === true };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return { status: 'not_found' };
    return { status: 'error', message: connectionError(error, 'Could not load the job. Try again.') };
  }
}

// GET /waiting — see tafco-main src/app/api-mobile/molds/waiting.
export async function fetchWaiting(): Promise<WaitingResult> {
  try {
    const { data } = await api.get('/waiting');
    return { status: 'ok', units: data.units ?? [], truncated: data.truncated === true };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the panels. Try again.') };
  }
}

// Where a unit of a panel stands (Job Details).
export type PanelUnitState = 'COMPLETE' | 'REPAIRED' | 'REPAIR' | 'REORDER' | 'POURED' | 'PENDING';

export interface PanelUnit {
  idOk: string;
  position: string | number | null;
  state: PanelUnitState;
  status: string | null;
  defect: string | null;
  moldName: string | null;
  completedAt: string | null;
  completedByName: string | null;
  pouredAt: string | null;
  pouredByName: string | null;
}

export type PanelUnitsResult =
  | { status: 'ok'; qty: number; totals: Record<PanelUnitState, number>; units: PanelUnit[] }
  | { status: 'error'; message: string };

// GET /jobs/panel?job=&part= — every unit of one panel and where it stands.
export async function fetchPanelUnits(job: string, part: string): Promise<PanelUnitsResult> {
  try {
    const { data } = await api.get('/jobs/panel', { params: { job, part } });
    return { status: 'ok', qty: data.qty ?? 0, totals: data.totals, units: data.units ?? [] };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return {
        status: 'error',
        message: error.response.data?.error
          ? 'This panel is not in Mold Schedule.'
          : 'The server does not have this option yet. Ask to update it.',
      };
    }
    return { status: 'error', message: connectionError(error, 'Could not load the panel. Try again.') };
  }
}
