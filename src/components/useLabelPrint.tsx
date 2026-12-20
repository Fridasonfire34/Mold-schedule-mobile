import React, { useState } from 'react';

import PrinterPickerModal from './PrinterPickerModal';
import { PrintLabelData, PrintLabelResult, getLabelPrinters, printLabel } from '../api/panels';
import { ServerPrinter } from '../print';

// Printing a panel label (QC PASS, KROGER, REPAIR, NCM): Print label opens
// the list of label printers installed on the server (Color Label 3000,
// Color Label 900…), like the reorder sheet's, and it prints on the one the
// operator taps. Render `picker` somewhere on the screen; `printed` says how
// it went.
export function useLabelPrint() {
  const [printed, setPrinted] = useState<PrintLabelResult | null>(null);
  const [pick, setPick] = useState<{
    data: PrintLabelData;
    // null while the list loads.
    printers: ServerPrinter[] | null;
    // The picked printer failed: pick again.
    error: string;
  } | null>(null);
  const [printingOn, setPrintingOn] = useState<string | null>(null);

  const print = async (data: PrintLabelData) => {
    setPick({ data, printers: null, error: '' });
    const printers = await getLabelPrinters();
    if (printers === null) {
      setPick(null);
      setPrinted({ status: 'error', message: 'Could not get the printers from the server. Check the Wi-Fi and try again.' });
      return;
    }
    setPick(current => (current ? { ...current, printers } : current));
  };

  const printOn = async (printer: string) => {
    if (!pick) return;
    setPrintingOn(printer);
    const result = await printLabel(pick.data, printer);
    setPrintingOn(null);
    if (result.status === 'printed') {
      setPick(null);
      setPrinted(result);
    } else {
      setPick(current => (current ? { ...current, error: result.message } : current));
    }
  };

  const picker = pick ? (
    <PrinterPickerModal
      visible
      title="Print label"
      message="Pick the printer:"
      failedPrinter=""
      printers={pick.printers ?? []}
      loading={pick.printers === null}
      error={pick.error}
      printingOn={printingOn}
      onPick={printOn}
      onCancel={() => printingOn === null && setPick(null)}
    />
  ) : null;

  return {
    print,
    // The list is open, or a label is printing.
    printing: pick !== null,
    printed,
    reset: () => setPrinted(null),
    picker,
  };
}
