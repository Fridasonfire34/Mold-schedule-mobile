import axios from 'axios';

import api from './api/client';

// Reorder papers print on the server (tafco-main
// api-mobile/molds/repairs/reorder-sheet/print and …/print-day), on the
// printer assigned to them. When that one is off or fails, the server lists
// the printers installed there so the operator can pick another.

export interface ServerPrinter {
  name: string;
  // false = off / unreachable; null = can't tell.
  online: boolean | null;
}

export type PrintResult =
  | { status: 'printed'; printer: string }
  // The printer didn't answer (or failed, or none is assigned): pick another.
  | { status: 'pick'; printer: string; printers: ServerPrinter[] }
  | { status: 'error'; message: string };

// Something to print: what it is (for the messages) and how to send it, on
// the assigned printer or on `printer` when the operator picked one.
export interface PrintJob {
  what: string;
  send: (printer?: string) => Promise<PrintResult>;
}

async function post(path: string, body: object, failed: string): Promise<PrintResult> {
  try {
    const { data } = await api.post(path, body, { timeout: 90000 });
    return { status: 'printed', printer: data?.printer ?? '' };
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 503) {
      const data = error.response.data ?? {};
      return { status: 'pick', printer: data.printer ?? '', printers: data.printers ?? [] };
    }
    if (axios.isAxiosError(error) && error.response?.data?.reason === 'NO_REORDERS') {
      return { status: 'error', message: 'No panels were sent to reorder that day.' };
    }
    if (axios.isAxiosError(error) && !error.response) {
      return { status: 'error', message: 'No connection to the server. Check the Wi-Fi.' };
    }
    return { status: 'error', message: failed };
  }
}

// ONE Re-Order Sheet for these reorder cases (same panel; Qty = how many).
export const reorderSheetJob = (caseIds: string[]): PrintJob => ({
  what: 'Reorder sheet',
  send: printer =>
    post('/repairs/reorder-sheet/print', { ids: caseIds, printer }, 'Could not print the reorder sheet. Try again.'),
});

// The list of every panel sent to reorder that day (YYYY-MM-DD).
export const dayReordersJob = (date: string): PrintJob => ({
  what: 'Reorder list',
  send: printer =>
    post('/repairs/reorder-sheet/print-day', { date, printer }, 'Could not print the reorder list. Try again.'),
});
