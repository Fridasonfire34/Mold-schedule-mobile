import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import ScanFrame, { ScannedCode } from './ScanFrame';
import PanelInfo from './PanelInfo';
import { BigButton, Card, Divider, GOOD_COLOR, Notice, Row } from './ui';
import LabelPreview, { initialsOf } from './LabelPreview';
import { Operator } from '../api/auth';
import DefectPicker from './DefectPicker';
import DefectPhotoCard from './DefectPhotoCard';
import UnitChooser from './UnitChooser';
import {
  DefectSelection,
  DoneUnit,
  GoodUnit,
  ReorderBack,
  ReorderedUnit,
  RepairDecision,
  RepairLookupResult,
  RepairSaveResult,
  RepairCase,
  RepairUnit,
  defectPhotoUrl,
  fetchRepairLog,
  formatServerTime,
  lookupRepair,
  markUnitGood,
  reorderGoodUnit,
  saveRepairDecision,
  sendGoodToRepair,
  uncompleteUnits,
  undoRepair,
  undoReorder,
} from '../api/repairs';
import { PanelLabel, parsePanelLabel } from '../labels';
import { reorderSheetJob } from '../print';
import { useReorderPrint } from './useReorderPrint';
import LabelPrintModal, { LabelToPrint } from './LabelPrintModal';
import { useLabelPrint } from './useLabelPrint';
import { SpotTarget, useTourChapter, useTourScroll } from './Spotlight';
import { colors, fonts } from '../theme';

interface Props {
  operator: Operator;
  // Mold users: they can only send a panel to reorder, not mark it repaired.
  reorderOnly?: boolean;
  // Back to the Repairs menu.
  onExit: () => void;
}

const DECISION_TEXT: Record<RepairDecision, { done: string; icon: string }> = {
  REPAIRED: {
    done: 'Repaired · marked complete',
    icon: 'checkmark-done-circle',
  },
  REORDER: { done: 'Sent to reorder', icon: 'refresh-circle' },
};

// A piece in repair Cleaning marked defective by mistake, put back to GOOD.
const MARKED_GOOD_TEXT = {
  done: 'Marked Good · defect removed',
  icon: 'checkmark-circle',
};

// Where an undone reorder went back to.
const REORDER_BACK_TEXT: Record<ReorderBack, string> = {
  REPAIR: 'back in repair',
  GOOD: 'back to Good (complete)',
  PENDING: 'back to not complete',
  POURED: 'back to poured · Cleaning scans it',
};

// Which piece it is (only when several units of the panel are in repair),
// then confirm (or change) its defect — which saves it. 'good': which of the
// pieces Cleaning marked GOOD is the defective one (only when several).
// 'revert': every piece is complete; which ones go back to not complete.
// 'pending': which of the pieces not complete yet (or poured) goes straight to
// reorder, without a Cleaning defect.
type Step = 'unit' | 'defect' | 'good' | 'revert' | 'pending';

const DONE_LOOK: Record<
  DoneUnit['status'],
  { title: string; icon: string; color: string }
> = {
  GOOD: { title: 'Good', icon: 'checkmark-circle', color: GOOD_COLOR },
  REPAIR: { title: 'In repair', icon: 'construct', color: colors.orange },
  REPAIRED: {
    title: 'Repaired',
    icon: 'checkmark-done-circle',
    color: GOOD_COLOR,
  },
};

const NO_DEFECT: DefectSelection = { defectTypeIds: [], note: '' };

// Body of the Repairs screen. A panel Cleaning marks defective goes straight
// to REPAIR; the Repairs operator scans it once they've fixed it — confirming
// or correcting its defect completes it — or once they've decided it can't be
// fixed (Reorder). Unlike Cleaning it stays signed in: after each one it
// offers the rest of that panel's units in repair, or scanning a new panel.
const RepairScanner: React.FC<Props> = ({
  operator,
  reorderOnly = false,
  onExit,
}) => {
  const [scan, setScan] = useState<ScannedCode | null>(null);
  const [label, setLabel] = useState<PanelLabel | null>(null);
  // undefined while the lookup is running (or for codes that aren't labels).
  const [lookup, setLookup] = useState<RepairLookupResult | undefined>(
    undefined,
  );
  const [step, setStep] = useState<Step>('defect');
  // The unit in repair being finished.
  const [unit, setUnit] = useState<RepairUnit | null>(null);
  // The piece is sent to reorder straight from a not-complete or poured piece
  // (no Cleaning defect): no repair, no mark good.
  const [directReorder, setDirectReorder] = useState(false);
  const [defect, setDefect] = useState<DefectSelection>(NO_DEFECT);
  const [defectValid, setDefectValid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<RepairSaveResult | null>(null);
  // Repairs and administrators (not Mold users) can take back Cleaning's
  // verdict: a GOOD piece that is defective goes to reorder, a piece marked
  // defective by mistake goes back to GOOD.
  const canRevert = !reorderOnly;
  // Everyone here (Repairs and Mold) can send a piece marked GOOD to reorder;
  // only Repairs can send it to repair instead.
  const canReorderGood = true;
  // The GOOD piece being sent to reorder (instead of `unit`).
  const [goodUnit, setGoodUnit] = useState<GoodUnit | null>(null);
  // The piece in repair was put back to GOOD.
  const [markedGood, setMarkedGood] = useState(false);
  const [markingGood, setMarkingGood] = useState(false);
  const [markGoodError, setMarkGoodError] = useState<string | null>(null);
  // A GOOD piece just sent to repair (it opens as a piece in repair).
  const [sentToRepair, setSentToRepair] = useState(false);
  const done = saved?.status === 'saved' || markedGood;
  // The same panel looked up again right after saving: its units still
  // DEFECTIVE ("Back to the list").
  const [afterSave, setAfterSave] = useState<RepairLookupResult | null>(null);
  const remaining = afterSave?.status === 'found' ? afterSave.units.length : 0;
  // A reorder just saved: "Print reorder sheet" prints its Re-Order Sheet
  // (this piece only; the day's list prints from the log).
  const reorderCaseId =
    saved?.status === 'saved' && saved.decision === 'REORDER'
      ? saved.caseId
      : null;
  // Prints on the server's reorder printer, or one picked when it's off.
  const reorderPrint = useReorderPrint();
  // A repair just saved: its QC PASS label (signed by the Repairs operator),
  // printed on the label printer like Cleaning's.
  const repaired = saved?.status === 'saved' && saved.decision === 'REPAIRED';
  // QC PASS too for a piece put back to GOOD.
  const passLabel = repaired || markedGood;
  // A reorder just saved: its NCM label (Non Conforming Material, with the
  // defects), printed on the label printer too.
  const reordered = saved?.status === 'saved' && saved.decision === 'REORDER';
  // Print opens the list of label printers (useLabelPrint).
  const {
    print: printOnPicked,
    printing,
    printed,
    reset: resetPrinted,
    picker: labelPicker,
  } = useLabelPrint();
  // Its label still to print: the next buttons step back until it is.
  const labelPending =
    (passLabel || reordered) && printed?.status !== 'printed';
  // A panel with nothing left in repair: its pieces already repaired, whose
  // QC PASS label can be printed again.
  const [repairedCases, setRepairedCases] = useState<RepairCase[]>([]);
  const [reprint, setReprint] = useState<LabelToPrint | null>(null);
  // Undoing a Repaired (marked by mistake): back to repair, to reorder it.
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  // Every piece complete: the ones checked to go back to not complete (so
  // Cleaning scans them again), and how many just did.
  const [revertPicked, setRevertPicked] = useState<string[]>([]);
  const [reverting, setReverting] = useState(false);
  const [revertError, setRevertError] = useState<string | null>(null);
  const [revertedCount, setRevertedCount] = useState(0);
  // Undoing a reorder (sent by mistake): back to where it was, and where.
  const [undoingReorder, setUndoingReorder] = useState(false);
  const [undoReorderError, setUndoReorderError] = useState<string | null>(
    null,
  );
  const [reorderUndone, setReorderUndone] = useState<ReorderBack | null>(null);

  // Tips for each step (tour.ts).
  useTourChapter('repairs.scan', !scan);
  useTourChapter('repairs.units', !!label && step === 'unit' && !done);
  useTourChapter(
    reorderOnly ? 'reorders.decide' : 'repairs.decide',
    !!unit && !done && step !== 'unit',
  );
  useTourChapter('repairs.next', done);
  const tourScroll = useTourScroll();

  const reset = () => {
    setLookup(undefined);
    setStep('defect');
    setUnit(null);
    setDirectReorder(false);
    setDefect(NO_DEFECT);
    setDefectValid(false);
    setSaved(null);
    setAfterSave(null);
    resetPrinted();
    setRepairedCases([]);
    setUndoError(null);
    setGoodUnit(null);
    setMarkedGood(false);
    setMarkGoodError(null);
    setSentToRepair(false);
    setRevertPicked([]);
    setRevertError(null);
    setRevertedCount(0);
    setUndoReorderError(null);
    setReorderUndone(null);
    reorderPrint.clearNotice();
  };

  // The panel's repaired pieces, from the log (searched by job number).
  const loadRepaired = async (parsed: PanelLabel) => {
    const log = await fetchRepairLog({
      status: 'REPAIRED',
      search: parsed.jobNumber,
    });
    if (log.status !== 'ok') return;
    setRepairedCases(
      log.cases.filter(
        c => c.jobNumber === parsed.jobNumber && c.partNumber === parsed.panel,
      ),
    );
  };

  // QC PASS for a repair, NCM for a reorder.
  const printDoneLabel = async () => {
    if (!label || !done) return;
    const ncm = reordered;
    await printOnPicked({
      jobNumber: label.jobNumber,
      partNumber: label.panel,
      initials: initialsOf(operator.name),
      good: !ncm,
      ncm,
      defect: ncm && saved?.status === 'saved' ? saved.defect : null,
    });
  };

  // Shows a lookup: straight to the defect when there's a single DEFECTIVE
  // unit, the list to pick from when there are more.
  const showLookup = (found: RepairLookupResult) => {
    if (found.status === 'found') {
      if (found.units.length === 1) pickUnit(found.units[0]);
      else setStep('unit');
    }
    setLookup(found);
  };

  // Starts the defect step from what Cleaning checked on that unit.
  const pickUnit = (picked: RepairUnit) => {
    setGoodUnit(null);
    setMarkGoodError(null);
    setUnit(picked);
    setDirectReorder(false);
    setDefect({
      defectTypeIds: picked.defectTypeIds,
      note: picked.defectNote ?? '',
    });
    setSaved(null);
    setStep('defect');
  };

  // A piece not complete yet (or poured): its defect starts empty, Repairs picks it.
  const pickPending = (picked: RepairUnit) => {
    setGoodUnit(null);
    setMarkGoodError(null);
    setUnit(picked);
    setDirectReorder(true);
    setDefect(NO_DEFECT);
    setDefectValid(false);
    setSaved(null);
    setStep('defect');
  };

  // One piece: straight to its defect. More: the list to pick from.
  const startPending = (pendingUnits: RepairUnit[]) => {
    if (pendingUnits.length === 1) pickPending(pendingUnits[0]);
    else setStep('pending');
  };

  const handleScan = async (code: ScannedCode) => {
    const parsed = parsePanelLabel(code.value);
    setScan(code);
    setLabel(parsed);
    reset();
    if (!parsed) return;
    const found = await lookupRepair(parsed);
    showLookup(found);
    if (found.status === 'none_pending') loadRepaired(parsed);
  };

  const backToList = () => {
    if (!afterSave) return;
    const next = afterSave;
    reset();
    showLookup(next);
  };

  const scanNext = () => {
    setScan(null);
    setLabel(null);
    reset();
  };

  const save = async (decision: RepairDecision) => {
    if (!unit) return;
    setSaving(true);
    const result = await saveRepairDecision(unit.idOk, decision, operator.id, {
      defectTypeIds: defect.defectTypeIds,
      note: defect.note.trim(),
    });
    if (result.status === 'saved' && label)
      setAfterSave(await lookupRepair(label));
    setSaving(false);
    setSaved(result);
  };

  // "Marked Good by mistake?": the piece in front of them is one of the GOOD
  // ones — straight to it when there's one, the list when there are more.
  const startGood = (goodUnits: GoodUnit[]) => {
    if (goodUnits.length === 1) pickGood(goodUnits[0]);
    else setStep('good');
  };

  // Its defect starts empty: Cleaning didn't record one.
  const pickGood = (picked: GoodUnit) => {
    setUnit(null);
    setGoodUnit(picked);
    setDefect(NO_DEFECT);
    setDefectValid(false);
    setSaved(null);
    setStep('defect');
  };

  const saveGoodReorder = async () => {
    if (!goodUnit) return;
    setSaving(true);
    const result = await reorderGoodUnit(goodUnit.idOk, operator.id, {
      defectTypeIds: defect.defectTypeIds,
      note: defect.note.trim(),
    });
    if (result.status === 'saved' && label)
      setAfterSave(await lookupRepair(label));
    setSaving(false);
    setSaved(result);
  };

  // Marked Good by mistake, but it can be fixed: to REPAIR with this defect,
  // then it opens right here as a piece in repair (Repaired or Reorder).
  const saveGoodRepair = async () => {
    if (!goodUnit || !label) return;
    const idOk = goodUnit.idOk;
    setSaving(true);
    const result = await sendGoodToRepair(idOk, operator.id, {
      defectTypeIds: defect.defectTypeIds,
      note: defect.note.trim(),
    });
    if (result.status === 'error') {
      setSaving(false);
      setSaved(result);
      return;
    }
    const found = await lookupRepair(label);
    setSaving(false);
    reset();
    setSentToRepair(true);
    const sent =
      found.status === 'found'
        ? found.units.find(u => u.idOk === idOk)
        : undefined;
    setLookup(found);
    if (sent) pickUnit(sent);
    else showLookup(found);
  };

  const confirmGoodRepair = () =>
    Alert.alert(
      'Send to repair?',
      'This piece was marked Good. It goes to Repairs with this defect.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send to repair', onPress: saveGoodRepair },
      ],
    );

  const confirmGoodReorder = () =>
    Alert.alert(
      'Send to reorder?',
      'This piece was marked Good. It stops counting as complete.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send to reorder',
          style: 'destructive',
          onPress: saveGoodReorder,
        },
      ],
    );

  // Cleaning marked it defective by mistake: back to GOOD.
  const markGood = async () => {
    if (!unit) return;
    setMarkGoodError(null);
    setMarkingGood(true);
    const result = await markUnitGood(unit.idOk, operator.id);
    if (result.status === 'error') {
      setMarkingGood(false);
      setMarkGoodError(result.message);
      return;
    }
    if (label) setAfterSave(await lookupRepair(label));
    setMarkingGood(false);
    setMarkedGood(true);
  };

  const confirmMarkGood = () =>
    Alert.alert(
      'Not defective?',
      'This piece goes back to Good (complete) and leaves Repairs.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark Good', onPress: markGood },
      ],
    );

  // A piece marked Repaired by mistake goes back to repair, and opens right
  // away so it can be sent to reorder.
  const undo = async (idOk: string) => {
    if (!label) return;
    setUndoError(null);
    setUndoing(true);
    const result = await undoRepair(idOk, operator.id);
    if (result.status === 'error') {
      setUndoing(false);
      setUndoError(result.message);
      return;
    }
    const found = await lookupRepair(label);
    setUndoing(false);
    reset();
    const reopened =
      found.status === 'found'
        ? found.units.find(u => u.idOk === idOk)
        : undefined;
    if (reopened) {
      setLookup(found);
      pickUnit(reopened);
    } else {
      showLookup(found);
      if (found.status === 'none_pending') loadRepaired(label);
    }
  };

  const confirmUndo = (idOk: string) =>
    Alert.alert(
      'Undo Repaired?',
      'This piece goes back to repair, so you can send it to reorder instead.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Back to repair',
          style: 'destructive',
          onPress: () => undo(idOk),
        },
      ],
    );

  // A piece sent to reorder by mistake goes back to where it was; back in
  // repair, it opens right away.
  const undoReorderOf = async (idOk: string) => {
    if (!label) return;
    setUndoReorderError(null);
    setUndoingReorder(true);
    const result = await undoReorder(idOk, operator.id);
    if (result.status === 'error') {
      setUndoingReorder(false);
      setUndoReorderError(result.message);
      return;
    }
    const found = await lookupRepair(label);
    setUndoingReorder(false);
    reset();
    const reopened =
      result.back === 'REPAIR' && found.status === 'found'
        ? found.units.find(u => u.idOk === idOk)
        : undefined;
    if (reopened) {
      setLookup(found);
      pickUnit(reopened);
    } else {
      showLookup(found);
      if (found.status === 'none_pending') loadRepaired(label);
    }
    setReorderUndone(result.back);
  };

  const confirmUndoReorder = (idOk: string) =>
    Alert.alert(
      'Undo Reorder?',
      'This piece goes back to where it was before (in repair, Good or not complete). Throw away its NCM label and Re-Order Sheet if they were printed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Undo Reorder',
          style: 'destructive',
          onPress: () => undoReorderOf(idOk),
        },
      ],
    );

  // Every piece is complete: pick which go back to not complete (the only
  // one already checked).
  const startRevert = (doneUnits: DoneUnit[]) => {
    setRevertPicked(doneUnits.length === 1 ? [doneUnits[0].idOk] : []);
    setRevertError(null);
    setStep('revert');
  };

  const toggleRevert = (idOk: string) =>
    setRevertPicked(picked =>
      picked.includes(idOk)
        ? picked.filter(id => id !== idOk)
        : [...picked, idOk],
    );

  const revert = async (ids: string[] = revertPicked) => {
    if (!label || ids.length === 0) return;
    setRevertError(null);
    setReverting(true);
    const result = await uncompleteUnits(ids, operator.id);
    if (result.status === 'error') {
      setReverting(false);
      setRevertError(result.message);
      return;
    }
    const count = ids.length;
    const found = await lookupRepair(label);
    setReverting(false);
    reset();
    showLookup(found);
    if (found.status === 'none_pending') loadRepaired(label);
    setRevertedCount(count);
  };

  const confirmRevert = () => {
    const n = revertPicked.length;
    const them = n === 1 ? 'it' : 'them';
    Alert.alert(
      'Back to not complete?',
      `${
        n === 1 ? 'This piece stops' : `These ${n} pieces stop`
      } counting as complete. Cleaning scans ${them} again and marks ${them} Good or defective.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Not complete', style: 'destructive', onPress: () => revert() },
      ],
    );
  };

  if (!scan) {
    return (
      <SpotTarget id="repairs.camera" style={styles.camera}>
        <ScanFrame
          hint="Point at the defective panel's label"
          onScan={handleScan}
        />
      </SpotTarget>
    );
  }

  const renderLookup = () => {
    if (!label) return null;
    if (!lookup) {
      return (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.navy} />
          <Text style={styles.loadingText}>Looking up the panel…</Text>
        </View>
      );
    }
    switch (lookup.status) {
      case 'found': {
        // The defect itself is confirmed in the Defect card below.
        return (
          <Row
            label="In repair"
            value={`${lookup.defectUnits} of ${lookup.assignedUnits}`}
          />
        );
      }
      case 'not_found':
        return (
          <Notice
            icon="help-circle-outline"
            text="This panel isn't in Mold Schedule. Check the job number on the label."
          />
        );
      case 'not_assigned':
        return (
          <Notice
            icon="alert-circle-outline"
            text="This panel isn't assigned to a mold yet."
          />
        );
      // Repairs only works on panels Cleaning marked defective.
      case 'none_pending':
        return (
          <Notice
            icon="alert-circle-outline"
            text={
              repairedPieces.length > 0
                ? `No piece of this panel is in repair (${
                    repairedPieces.length
                  } already repaired). You can print its QC PASS label below, or undo Repaired if it has to be reordered.`
                : canReorderGood && lookup.goodUnits.length > 0
                ? `No piece of this panel is in repair (${
                    lookup.goodUnits.length
                  } marked Good). If this one is defective, you can send it to ${
                    reorderOnly ? 'reorder' : 'repair or reorder'
                  } below.`
                : lookup.allComplete
                ? `All ${lookup.assignedUnits} pieces of this panel are complete. If Cleaning has to scan one again, put it back to not complete below.`
                : lookup.reorderUnits > 0
                ? `No piece of this panel is in repair (${lookup.reorderUnits} sent to reorder). If this one has a defect, please ask the cleaner to mark it first.`
                : lookup.pendingUnits.length > 0
                ? 'This panel is not marked as defective. You can still send a piece to reorder below.'
                : 'This panel is not marked as defective. Please ask the cleaner to mark its defect first.'
            }
          />
        );
      case 'error':
        return <Notice icon="cloud-offline-outline" text={lookup.message} />;
    }
  };

  // Same table as Cleaning's scan result, whether or not it can be classified
  // (before a unit is picked, the first one: same panel, same measures).
  const lookupPanel =
    unit ??
    (lookup?.status === 'found'
      ? lookup.units[0]
      : lookup?.status === 'none_pending'
      ? lookup.panel
      : null);
  const decisionText = markedGood
    ? MARKED_GOOD_TEXT
    : saved?.status === 'saved'
    ? DECISION_TEXT[saved.decision]
    : null;
  const units = lookup?.status === 'found' ? lookup.units : [];
  const goodUnits =
    lookup?.status === 'found' || lookup?.status === 'none_pending'
      ? lookup.goodUnits
      : [];
  const panelFound =
    lookup?.status === 'found' || lookup?.status === 'none_pending'
      ? lookup
      : null;
  const doneUnits = panelFound?.doneUnits ?? [];
  const pendingUnits = panelFound?.pendingUnits ?? [];
  // Every piece is complete: some can go back to not complete.
  const canUncomplete =
    !!panelFound &&
    doneUnits.length > 0 &&
    !done &&
    !goodUnit &&
    step !== 'good' &&
    step !== 'revert';
  // Pieces still to complete before any can go back (the server refuses until then).
  const missingComplete = panelFound
    ? panelFound.assignedUnits - doneUnits.length
    : 0;
  // Sending a GOOD piece to reorder: picking its defect.
  const decidingGood = !!goodUnit && !done && step === 'defect';
  const canDecide = !!unit && !done && step === 'defect';
  // Only this label's (a lookup of an earlier scan may land late).
  const repairedPieces = repairedCases.filter(
    c => c.jobNumber === label?.jobNumber && c.partNumber === label?.panel,
  );
  const lastRepaired = repairedPieces[0];
  // Pieces sent to reorder that Metal Room hasn't ran: can be undone.
  const undoableReorders: ReorderedUnit[] = (
    panelFound?.reorderedUnits ?? []
  ).filter(r => !r.ranAt);
  // The piece just sent to reorder (its Undo on the done screen).
  const reorderedIdOk = reordered ? goodUnit?.idOk ?? unit?.idOk : undefined;

  return (
    <ScrollView
      {...tourScroll}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      <Card>
        {decisionText ? (
          <View style={styles.top}>
            <View style={[styles.iconCircle, styles.iconDone]}>
              <Icon name={decisionText.icon} size={30} color={colors.navy} />
            </View>
            <View style={styles.texts}>
              <Text style={styles.doneTitle}>{decisionText.done}</Text>
              <Text style={styles.small}>Saved</Text>
            </View>
          </View>
        ) : (
          <View style={styles.top}>
            <View style={[styles.iconCircle, !label && styles.iconWarn]}>
              <Icon
                name={label ? 'barcode-outline' : 'alert-circle-outline'}
                size={24}
                color={label ? colors.navy : colors.danger}
              />
            </View>
            <View style={styles.texts}>
              <Text style={styles.small}>Label read</Text>
              <Text style={styles.raw} selectable>
                {scan.value}
              </Text>
            </View>
          </View>
        )}

        <Divider />

        {label ? (
          <>
            <PanelInfo
              jobNumber={label.jobNumber}
              panel={label.panel}
              hgt={lookupPanel?.hgt}
              width={lookupPanel?.width}
              moldName={lookupPanel?.moldName}
            />
            <Divider />
            {renderLookup()}
          </>
        ) : (
          <Text style={styles.warn}>
            This is not a panel label. Scan the code on the panel's label.
          </Text>
        )}
      </Card>

      {saved?.status === 'error' && (
        <Notice icon="alert-circle-outline" text={saved.message} />
      )}

      {sentToRepair && !done && (
        <View style={styles.printedNote}>
          <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
          <Text style={[styles.printedText, styles.revertedText]}>
            Sent to repair · Confirm its defect once it's fixed, or Reorder if
            it can't be
          </Text>
        </View>
      )}

      {reorderUndone && (
        <View style={styles.printedNote}>
          <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
          <Text style={[styles.printedText, styles.revertedText]}>
            Reorder undone · {REORDER_BACK_TEXT[reorderUndone]}
          </Text>
        </View>
      )}

      {revertedCount > 0 && (
        <View style={styles.printedNote}>
          <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
          <Text style={[styles.printedText, styles.revertedText]}>
            {revertedCount === 1 ? '1 piece' : `${revertedCount} pieces`} back
            to not complete · Cleaning scans{' '}
            {revertedCount === 1 ? 'it' : 'them'} again
          </Text>
        </View>
      )}

      {lookup?.status === 'none_pending' &&
        label &&
        lastRepaired &&
        !goodUnit &&
        step !== 'good' &&
        step !== 'revert' && (
          <BigButton
            label="Print QC PASS label"
            icon="print-outline"
            variant="primary"
            onPress={() =>
              setReprint({
                jobNumber: label.jobNumber,
                partNumber: label.panel,
                good: true,
                defect: null,
                cleanerName: lastRepaired.resolvedByName,
              })
            }
          />
        )}
      {/* Marked Repaired by mistake: back to repair, to send it to reorder. */}
      {lookup?.status === 'none_pending' &&
        !goodUnit &&
        step !== 'good' &&
        step !== 'revert' &&
        repairedPieces.map(piece => (
          <BigButton
            key={piece.id}
            label={
              repairedPieces.length > 1
                ? `Undo Repaired · ${
                    formatServerTime(piece.resolvedAt) ??
                    piece.resolvedByName ??
                    piece.id
                  }`
                : 'Undo Repaired · Back to repair'
            }
            icon="arrow-undo-outline"
            variant="outline"
            loading={undoing}
            onPress={() => confirmUndo(piece.idOk)}
          />
        ))}
      {undoError && <Notice icon="alert-circle-outline" text={undoError} />}

      {/* Sent to reorder by mistake: back to where it was (until Metal Room
          runs it). */}
      {!done &&
        !goodUnit &&
        step !== 'good' &&
        step !== 'revert' &&
        step !== 'pending' &&
        undoableReorders.map(piece => (
          <BigButton
            key={piece.idOk}
            label={
              undoableReorders.length > 1
                ? `Undo Reorder · ${
                    formatServerTime(piece.reorderedAt) ??
                    piece.reorderedByName ??
                    piece.idOk
                  }`
                : 'Undo Reorder'
            }
            icon="arrow-undo-outline"
            variant="outline"
            loading={undoingReorder}
            disabled={saving || markingGood || reverting}
            onPress={() => confirmUndoReorder(piece.idOk)}
          />
        ))}
      {undoReorderError && !done && (
        <Notice icon="alert-circle-outline" text={undoReorderError} />
      )}
      <LabelPrintModal label={reprint} onClose={() => setReprint(null)} />

      {/* A piece Cleaning marked GOOD turned out defective: to reorder. */}
      {canReorderGood &&
        goodUnits.length > 0 &&
        !done &&
        !goodUnit &&
        step !== 'good' &&
        step !== 'revert' && (
          <BigButton
            label={
              lookup?.status === 'found'
                ? `This piece was marked Good? (${goodUnits.length})`
                : reorderOnly
                ? 'Marked Good · Send to reorder'
                : 'Marked Good · Send to repair / reorder'
            }
            icon="refresh-outline"
            variant="outline"
            disabled={saving || markingGood}
            onPress={() => startGood(goodUnits)}
          />
        )}

      {/* A piece not complete yet, or poured: Repairs sends it to reorder with
          no Cleaning defect. */}
      {pendingUnits.length > 0 &&
        !done &&
        !unit &&
        !goodUnit &&
        step !== 'good' &&
        step !== 'revert' &&
        step !== 'pending' && (
          <BigButton
            label="Send to reorder (no Cleaning defect)"
            icon="refresh-outline"
            variant="outline"
            disabled={saving || markingGood}
            onPress={() => startPending(pendingUnits)}
          />
        )}

      {step === 'pending' && label && !done && (
        <>
          <UnitChooser
            jobNumber={label.jobNumber}
            panel={label.panel}
            units={pendingUnits}
            onPick={pickPending}
          />
          <BigButton
            label="Cancel"
            icon="close-outline"
            variant="outline"
            onPress={() => setStep('defect')}
          />
        </>
      )}

      {/* Every piece complete: put some back so Cleaning scans them again. */}
      {/* One piece: it goes back straight away. More: pick how many. Disabled
          until every piece of the panel is complete. */}
      {canUncomplete && (
        <BigButton
          label={
            missingComplete > 0
              ? `Revert Complete panels (Missing ${missingComplete} panels to complete)`
              : 'Revert Complete panels'
          }
          icon="arrow-undo-outline"
          variant="outline"
          loading={reverting}
          disabled={missingComplete > 0 || saving || markingGood || reverting}
          onPress={() =>
            doneUnits.length === 1
              ? revert([doneUnits[0].idOk])
              : startRevert(doneUnits)
          }
        />
      )}
      {revertError && step !== 'revert' && (
        <Notice icon="alert-circle-outline" text={revertError} />
      )}

      {step === 'revert' && label && !done && (
        <>
          <Card>
            <Text style={styles.listTitle}>
              {doneUnits.length} {label.panel} from {label.jobNumber} complete
            </Text>
            <Text style={styles.listSub}>
              Check the pieces to put back to not complete. Cleaning will scan
              them again.
            </Text>
            <View style={styles.goodList}>
              {doneUnits.map(piece => {
                const look = DONE_LOOK[piece.status];
                const on = revertPicked.includes(piece.idOk);
                const marked = [
                  formatServerTime(piece.completedAt),
                  piece.completedByName && `by ${piece.completedByName}`,
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <Pressable
                    key={piece.idOk}
                    onPress={() => toggleRevert(piece.idOk)}
                    disabled={reverting}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={({ pressed }) => [
                      styles.goodOption,
                      (on || pressed) && styles.goodOptionPressed,
                    ]}
                  >
                    <Icon name={look.icon} size={26} color={look.color} />
                    <View style={styles.texts}>
                      <Text style={styles.goodTitle}>
                        {marked ? `${look.title} ${marked}` : look.title}
                      </Text>
                      <Text style={styles.small}>
                        {[piece.moldName, piece.defect]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <Icon
                      name={on ? 'checkbox' : 'square-outline'}
                      size={28}
                      color={colors.navy}
                    />
                  </Pressable>
                );
              })}
            </View>
          </Card>
          {revertError && (
            <Notice icon="alert-circle-outline" text={revertError} />
          )}
          <BigButton
            label={
              revertPicked.length > 1
                ? `Back to not complete (${revertPicked.length})`
                : 'Back to not complete'
            }
            icon="arrow-undo-outline"
            variant="primary"
            loading={reverting}
            disabled={revertPicked.length === 0}
            onPress={confirmRevert}
          />
          <BigButton
            label="Cancel"
            icon="close-outline"
            variant="outline"
            disabled={reverting}
            onPress={() =>
              setStep(units.length > 1 && !unit ? 'unit' : 'defect')
            }
          />
        </>
      )}

      {step === 'good' && label && !done && (
        <Card>
          <Text style={styles.listTitle}>
            {goodUnits.length} {label.panel} from {label.jobNumber} marked Good
          </Text>
          <Text style={styles.listSub}>
            Select the defective one in front of you.
          </Text>
          <View style={styles.goodList}>
            {goodUnits.map(good => {
              const marked = [
                formatServerTime(good.completedAt),
                good.completedByName && `by ${good.completedByName}`,
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <Pressable
                  key={good.idOk}
                  onPress={() => pickGood(good)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.goodOption,
                    pressed && styles.goodOptionPressed,
                  ]}
                >
                  <Icon name="checkmark-circle" size={26} color={GOOD_COLOR} />
                  <View style={styles.texts}>
                    <Text style={styles.goodTitle}>
                      {marked ? `Good ${marked}` : 'Good'}
                    </Text>
                    <Text style={styles.small}>{good.moldName}</Text>
                  </View>
                  <Icon name="chevron-forward" size={22} color={colors.navy} />
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}
      {step === 'good' && !done && (
        <BigButton
          label="Cancel"
          icon="close-outline"
          variant="outline"
          onPress={() => setStep(units.length > 1 && !unit ? 'unit' : 'defect')}
        />
      )}

      {decidingGood && (
        <>
          <Notice
            icon="information-circle-outline"
            tone="warn"
            text={`This piece was marked Good${
              goodUnit.completedByName ? ` by ${goodUnit.completedByName}` : ''
            }. ${
              reorderOnly
                ? 'Pick its defect and send it to reorder.'
                : "Pick its defect: send it to repair if it can be fixed, or to reorder if it can't."
            }`}
          />
          {goodUnits.length > 1 && (
            <BigButton
              label="Pick another piece"
              icon="list-outline"
              variant="outline"
              disabled={saving}
              onPress={() => setStep('good')}
            />
          )}
          <DefectPicker
            key={`good-${goodUnit.idOk}`}
            value={defect}
            onChange={setDefect}
            onValidChange={setDefectValid}
            disabled={saving}
            canAdd
          />
          <View style={styles.decisionRow}>
            {!reorderOnly && (
              <View style={styles.decisionCol}>
                <BigButton
                  label="Send to repair"
                  sublabel="(Can be fixed)"
                  icon="construct-outline"
                  variant="primary"
                  tall
                  loading={saving}
                  disabled={!defectValid}
                  onPress={confirmGoodRepair}
                />
              </View>
            )}
            <View style={styles.decisionCol}>
              <BigButton
                label="Send to reorder"
                sublabel="(Can't be fixed)"
                icon="refresh-outline"
                variant="defect"
                tall
                loading={saving}
                disabled={!defectValid}
                onPress={confirmGoodReorder}
              />
            </View>
          </View>
          <BigButton
            label="Cancel"
            icon="close-outline"
            variant="outline"
            disabled={saving}
            onPress={() => {
              setGoodUnit(null);
              setDefect(NO_DEFECT);
              if (units.length === 1) pickUnit(units[0]);
              else if (units.length > 1) setStep('unit');
            }}
          />
        </>
      )}

      {step === 'unit' && label && !done && (
        <SpotTarget id="repairs.units">
          <UnitChooser
            jobNumber={label.jobNumber}
            panel={label.panel}
            units={units}
            onPick={pickUnit}
          />
        </SpotTarget>
      )}

      {canDecide && units.length > 1 && !directReorder && step === 'defect' && (
        <BigButton
          label="Pick another piece"
          icon="list-outline"
          variant="outline"
          onPress={() => setStep('unit')}
        />
      )}

      {canDecide && (
        <SpotTarget id="repairs.defect">
          <DefectPicker
            key={`defect-${unit.idOk}`}
            value={defect}
            onChange={setDefect}
            onValidChange={setDefectValid}
            disabled={saving}
            canAdd={!reorderOnly}
          />
        </SpotTarget>
      )}

      {canDecide && unit.hasPhoto && (
        <DefectPhotoCard
          key={`photo-${unit.idOk}`}
          uri={defectPhotoUrl(unit.idOk)}
        />
      )}

      {/* Confirming the defect (as is or changed) means it was fixed: the
          unit is completed right away. Reorder is for pieces that can't be. */}
      {canDecide && (
        <SpotTarget id="repairs.actions" style={styles.decisionRow}>
          {!reorderOnly && !directReorder && (
            <View style={styles.decisionCol}>
              <BigButton
                label="Confirm defect"
                sublabel="(Repaired)"
                icon="checkmark-done"
                variant="good"
                tall
                loading={saving}
                disabled={!defectValid}
                onPress={() => save('REPAIRED')}
              />
            </View>
          )}
          <View style={styles.decisionCol}>
            <BigButton
              label={reorderOnly ? 'Confirm defect' : "Can't be fixed"}
              sublabel={reorderOnly ? '(Send to reorder)' : '(Reorder)'}
              icon="refresh-outline"
              variant="defect"
              tall
              loading={reorderOnly && saving}
              disabled={saving || !defectValid}
              onPress={() => save('REORDER')}
            />
          </View>
        </SpotTarget>
      )}

      {/* Cleaning marked it defective by mistake: back to GOOD. */}
      {canDecide && canRevert && !directReorder && (
        <BigButton
          label="Not defective · Mark Good"
          icon="checkmark-circle-outline"
          variant="outline"
          loading={markingGood}
          disabled={saving}
          onPress={confirmMarkGood}
        />
      )}
      {markGoodError && (
        <Notice icon="alert-circle-outline" text={markGoodError} />
      )}

      {done ? (
        <SpotTarget id="repairs.after" style={styles.actions}>
          {(passLabel || reordered) && label && (
            <>
              <LabelPreview
                jobNumber={label.jobNumber}
                partNumber={label.panel}
                initials={initialsOf(operator.name)}
                good={passLabel}
                ncm={reordered}
                defect={saved?.status === 'saved' ? saved.defect : null}
              />
              {printed?.status === 'printed' && (
                <View style={styles.printedNote}>
                  <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
                  <Text style={styles.printedText}>
                    Label sent to {printed.printer}
                  </Text>
                </View>
              )}
              {printed?.status === 'error' && (
                <Notice icon="print-outline" text={printed.message} />
              )}
              <BigButton
                label={
                  printed?.status === 'printed'
                    ? 'Print again'
                    : passLabel
                    ? 'Print QC PASS label'
                    : 'Print NCM Label'
                }
                icon="print-outline"
                variant={printed?.status === 'printed' ? 'outline' : 'primary'}
                loading={printing}
                onPress={printDoneLabel}
              />
              {repaired && unit && (
                <BigButton
                  label="Undo Repaired · Back to repair"
                  icon="arrow-undo-outline"
                  variant="outline"
                  loading={undoing}
                  disabled={printing}
                  onPress={() => confirmUndo(unit.idOk)}
                />
              )}
            </>
          )}
          {reorderedIdOk && (
            <BigButton
              label="Undo Reorder"
              icon="arrow-undo-outline"
              variant="outline"
              loading={undoingReorder}
              disabled={printing}
              onPress={() => confirmUndoReorder(reorderedIdOk)}
            />
          )}
          {undoReorderError && done && (
            <Notice icon="alert-circle-outline" text={undoReorderError} />
          )}
          {reorderCaseId && (
            <BigButton
              label="Print Reorder Sheet"
              icon="print-outline"
              variant="outline"
              loading={reorderPrint.printing}
              onPress={() =>
                reorderPrint.print(reorderSheetJob([reorderCaseId]))
              }
            />
          )}
          {reorderPrint.notice && (
            <Notice
              icon={
                reorderPrint.notice.tone === 'good'
                  ? 'checkmark-circle-outline'
                  : 'alert-circle-outline'
              }
              tone={
                reorderPrint.notice.tone === 'danger' ? 'danger' : undefined
              }
              text={reorderPrint.notice.text}
            />
          )}
          {remaining > 0 && label ? (
            <BigButton
              label={`Back to the list: ${remaining} more ${label.panel} in repair`}
              icon="list-outline"
              variant={labelPending ? 'outline' : 'primary'}
              disabled={printing}
              onPress={backToList}
            />
          ) : (
            <Text style={styles.allDoneNote}>
              {label
                ? `No more ${label.panel} from ${label.jobNumber} in repair.`
                : ''}
            </Text>
          )}
          <BigButton
            label="Scan a new panel"
            icon="scan-outline"
            variant={remaining > 0 || labelPending ? 'outline' : 'primary'}
            disabled={printing}
            onPress={scanNext}
          />
          <BigButton
            label="Back to menu"
            icon="home-outline"
            variant="outline"
            onPress={onExit}
          />
        </SpotTarget>
      ) : (
        <BigButton
          label="Scan next panel"
          icon="scan-outline"
          variant={canDecide ? 'outline' : 'primary'}
          disabled={saving}
          onPress={scanNext}
        />
      )}
      {reorderPrint.picker}
      {labelPicker}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  camera: {
    flex: 1,
  },
  scroll: {
    gap: 14,
    paddingBottom: 12,
  },
  actions: {
    gap: 12,
  },
  decisionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  decisionCol: {
    flex: 1,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWarn: {
    backgroundColor: '#FDECEA',
  },
  iconDone: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  texts: {
    flex: 1,
  },
  small: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  raw: {
    marginTop: 2,
    fontSize: 18,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  doneTitle: {
    fontSize: 23,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 16,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  spaced: {
    marginTop: 10,
  },
  warn: {
    fontSize: 16,
    color: colors.danger,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  printedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  printedText: {
    fontSize: 17,
    color: GOOD_COLOR,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  listTitle: {
    fontSize: 21,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  listSub: {
    marginTop: 2,
    marginBottom: 10,
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  goodList: {
    gap: 8,
  },
  goodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  goodOptionPressed: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  goodTitle: {
    fontSize: 17,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  revertedText: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  allDoneNote: {
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default RepairScanner;
