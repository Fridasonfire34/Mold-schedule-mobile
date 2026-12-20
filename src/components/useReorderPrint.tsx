import React, { useState } from 'react';

import PrinterPickerModal from './PrinterPickerModal';
import { PrintJob, ServerPrinter } from '../print';

export interface PrintNotice {
  tone: 'good' | 'danger';
  text: string;
}

// Printing a reorder paper (a Re-Order Sheet or the day's list, print.ts):
// on the assigned printer, or — when it's off — on one the operator picks
// from the list. Render `picker` somewhere on the screen; `notice` says how
// it went.
export function useReorderPrint() {
  const [printing, setPrinting] = useState(false);
  const [notice, setNotice] = useState<PrintNotice | null>(null);
  const [pick, setPick] = useState<{
    job: PrintJob;
    failedPrinter: string;
    printers: ServerPrinter[];
    // A printer picked from the list that failed too.
    error: string;
  } | null>(null);
  const [printingOn, setPrintingOn] = useState<string | null>(null);

  const print = async (job: PrintJob, printer?: string) => {
    setNotice(null);
    setPrinting(true);
    if (printer) setPrintingOn(printer);
    const result = await job.send(printer);
    setPrinting(false);
    setPrintingOn(null);

    if (result.status === 'printed') {
      setPick(null);
      setNotice({ tone: 'good', text: `${job.what} sent to ${result.printer}.` });
    } else if (result.status === 'pick') {
      setPick({
        job,
        // The first printer that failed stays the one named in the message.
        failedPrinter: pick?.failedPrinter ?? result.printer,
        printers: result.printers,
        error: printer ? `${printer} didn't print either. Pick another one.` : '',
      });
    } else {
      setPick(null);
      setNotice({ tone: 'danger', text: result.message });
    }
  };

  const picker = pick ? (
    <PrinterPickerModal
      visible
      failedPrinter={pick.failedPrinter}
      printers={pick.printers}
      error={pick.error}
      printingOn={printingOn}
      onPick={printer => print(pick.job, printer)}
      onCancel={() => setPick(null)}
    />
  ) : null;

  return { print, printing, notice, picker, clearNotice: () => setNotice(null) };
}
