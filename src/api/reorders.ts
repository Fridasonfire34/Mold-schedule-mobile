import axios from 'axios';
import api from './client';

// WAITING = sent to reorder, Metal Room hasn't run it yet; RAN = Metal Room
// ran it (or Cleaning already has the new piece).
export type ReorderState = 'WAITING' | 'RAN';

// One reorder sheet: the pieces of a panel sent to reorder the same day.
export interface Reorder {
  id: string;
  jobNumber: string | null;
  partNumber: string | null;
  moldName: string;
  state: ReorderState;
  qty: number;
  // Its [Panel Repairs] cases (what "Mark ran" marks).
  caseIds: string[];
  defect: string | null;
  // Sent to reorder.
  issuedAt: string | null;
  issuedByName: string | null;
  // Metal Room (at, only once every piece ran).
  ranQty: number;
  ranAt: string | null;
  ranByName: string | null;
}

export type ReorderListResult =
  | {
      status: 'ok';
      reorders: Reorder[];
      // Pieces per state; only on the first page (offset 0).
      counts?: Partial<Record<ReorderState, number>>;
      hasMore: boolean;
    }
  | { status: 'error'; message: string };

export type MarkRanResult =
  | { status: 'saved'; ranByName: string | null }
  | { status: 'error'; message: string };

const connectionError = (error: unknown, fallback: string) =>
  axios.isAxiosError(error) && !error.response
    ? 'No connection to the server. Check the Wi-Fi.'
    : fallback;

// GET /reorders — see tafco-main src/app/api-mobile/molds/reorders.
// One page at a time: offset = how many sheets the list already has.
export async function fetchReorders(
  filter: { state?: ReorderState; search?: string } = {},
  page: { offset?: number; limit?: number } = {},
): Promise<ReorderListResult> {
  try {
    const { data } = await api.get('/reorders', {
      params: {
        state: filter.state || undefined,
        search: filter.search?.trim() || undefined,
        offset: page.offset || undefined,
        limit: page.limit || undefined,
      },
    });
    return {
      status: 'ok',
      reorders: data.reorders ?? [],
      counts: data.counts,
      hasMore: data.hasMore === true,
    };
  } catch (error) {
    return { status: 'error', message: connectionError(error, 'Could not load the reorders. Try again.') };
  }
}

// POST /reorders/ran — Metal Room ran the sheet (undo: tapped by mistake).
export async function markReorderRan(
  caseIds: string[],
  userId: number,
  undo = false,
): Promise<MarkRanResult> {
  try {
    const { data } = await api.post('/reorders/ran', { caseIds, userId, undo });
    return { status: 'saved', ranByName: data?.ranByName ?? null };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NOTHING_TO_CHANGE') {
      return {
        status: 'error',
        message: undo ? 'This reorder is not marked as ran.' : 'Someone already marked this reorder as ran.',
      };
    }
    if (axios.isAxiosError(error) && error.response?.status === 403) {
      return { status: 'error', message: 'Only Metal Room can mark a reorder as ran.' };
    }
    return { status: 'error', message: connectionError(error, 'Could not save. Try again.') };
  }
}
