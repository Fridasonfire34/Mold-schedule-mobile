import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import ScanFrame, { ScannedCode } from './ScanFrame';
import LastScanCard from './LastScanCard';
import DefectForm from './DefectForm';
import InspectionDoneCard from './InspectionDoneCard';
import LabelPreview, { initialsOf } from './LabelPreview';
import MoldPicker, { PickedMold } from './MoldPicker';
import ChecksCard, { ChecksDraft, checksComplete } from './ChecksCard';
import PouredShiftCard from './PouredShiftCard';
import CommentsCard from './CommentsCard';
import MachineHeadCard, { machineHeadValue } from './MachineHeadCard';
import WeightCard, { parseWeight } from './WeightCard';
import LabelPrintModal, { LabelToPrint } from './LabelPrintModal';
import { useLabelPrint } from './useLabelPrint';
import ReprintLabelsCard from './ReprintLabelsCard';
import ReprintLabelsModal from './ReprintLabelsModal';
import Icon from 'react-native-vector-icons/Ionicons';
import { BigButton, GOOD_COLOR, Notice } from './ui';
import { SpotTarget, useTourChapter, useTourScroll } from './Spotlight';
import { Operator } from '../api/auth';
import {
  InspectResult,
  LookupResult,
  PouredShift,
  ReprintLabel,
  Verdict,
  inspectPanel,
  lookupPanel,
  saveInspectionComments,
} from '../api/panels';
import { PanelLabel, parsePanelLabel } from '../labels';
import { clearSession } from '../session';
import { useSignOut } from '../useSignOut';
import { colors, fonts } from '../theme';

interface Props {
  operator: Operator;
  // Cleaning inspects the panel (Good / Has a defect). The accepting process
  // only looks it up for now.
  inspect?: boolean;
  // Cleaning's Reprint label, in the top bar: told whether the scanned panel,
  // with units left, has labels to print again; opens them with reprintOpen.
  onCanReprint?: (can: boolean) => void;
  reprintOpen?: boolean;
  onCloseReprint?: () => void;
}

// One question at a time: first the shift that poured it, then confirm the
// mold, then Go / NO-GO, T&G BAR and Squareness, only then the verdict — so
// nobody jumps to Good without checking.
type Step = 'shift' | 'mold' | 'checks' | 'result' | 'defect' | 'done';

// Body of a process screen: the camera until a label is read; then the
// panel it matches, the mold it actually came out of (confirmed first),
// Go / NO-GO and T&G BAR, the operator's verdict (Good / Has a defect → pick
// the defects), and the saved result with its label and a comments box —
// until the operator scans the next one.
const PanelScanner: React.FC<Props> = ({
  operator,
  inspect = false,
  onCanReprint,
  reprintOpen = false,
  onCloseReprint,
}) => {
  const [scan, setScan] = useState<ScannedCode | null>(null);
  const [label, setLabel] = useState<PanelLabel | null>(null);
  // undefined while the lookup is running (or for codes that aren't labels).
  const [lookup, setLookup] = useState<LookupResult | undefined>(undefined);
  // "Completed in" — starts on the mold the unit was assigned to.
  const [completedMold, setCompletedMold] = useState<PickedMold | null>(null);
  const [step, setStep] = useState<Step>('shift');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<InspectResult | null>(null);
  const signOut = useSignOut();
  // The label, once saved: printing stays on this screen (to reprint);
  // Done leaves it.
  // Print label opens the list of label printers (useLabelPrint).
  const { print, printing, printed, picker: labelPicker } = useLabelPrint();
  // A label of a panel with nothing left to inspect, to print again.
  const [reprint, setReprint] = useState<LabelToPrint | null>(null);
  const [pouredShift, setPouredShift] = useState<PouredShift | undefined>(undefined);
  const [checks, setChecks] = useState<ChecksDraft>({});
  const checksDone = checksComplete(checks);
  // Machine, Head and Actual Weight, typed before the verdict. Machine and
  // Head are optional (N/A); the weight is required, unless the panel
  // couldn't be weighed ("Unable to weigh").
  const [machine, setMachine] = useState('');
  const [head, setHead] = useState('');
  const [weight, setWeight] = useState('');
  const [unableToWeigh, setUnableToWeigh] = useState(false);
  const actualWeight = unableToWeigh ? null : parseWeight(weight);
  const readyForVerdict = unableToWeigh || actualWeight !== null;
  // Comments, written once the inspection is saved.
  const [comments, setComments] = useState('');
  const [savedComments, setSavedComments] = useState<string | null>(null);
  const [savingComments, setSavingComments] = useState(false);
  const [commentsError, setCommentsError] = useState('');

  // Cleaning's tips, one chapter per step (tour.ts).
  const canInspect = inspect && lookup?.status === 'found';
  useTourChapter('cleaning.start', inspect && !scan);
  useTourChapter('cleaning.mold', canInspect && step === 'mold' && !!completedMold);
  useTourChapter('cleaning.checks', canInspect && step === 'checks');
  useTourChapter('cleaning.result', canInspect && step === 'result');
  useTourChapter('cleaning.defect', inspect && step === 'defect');
  useTourChapter('cleaning.done', inspect && step === 'done' && saved?.status === 'saved');
  const tourScroll = useTourScroll();

  const canReprint = inspect && lookup?.status === 'found' && step !== 'done' && lookup.labels.length > 0;
  useEffect(() => onCanReprint?.(canReprint), [canReprint, onCanReprint]);

  const handleScan = async (code: ScannedCode) => {
    setScan(code);
    await lookUp(parsePanelLabel(code.value));
  };

  // Looks up the panel of a label (scanned, or corrected by hand in the scan
  // card) and starts its inspection over.
  const lookUp = async (parsed: PanelLabel | null) => {
    setLabel(parsed);
    setLookup(undefined);
    setCompletedMold(null);
    setStep('shift');
    setSaved(null);
    resetChecks();
    if (parsed) {
      const found = await lookupPanel(parsed);
      setLookup(found);
      // Starts on the mold the unit was assigned to.
      if (found.status === 'found') {
        setCompletedMold({ code: found.panel.mold, name: found.panel.moldName });
      }
    }
  };

  const scanNext = () => {
    setScan(null);
    setLabel(null);
    setLookup(undefined);
    setCompletedMold(null);
    setStep('shift');
    setSaved(null);
    resetChecks();
  };

  const resetChecks = () => {
    setPouredShift(undefined);
    setChecks({});
    setMachine('');
    setHead('');
    setWeight('');
    setUnableToWeigh(false);
    setComments('');
    setSavedComments(null);
    setCommentsError('');
  };

  // Saves the comments on the inspection; true when there's nothing left unsaved.
  const saveComments = async (inspectionId: number) => {
    const text = comments.trim();
    if (text === (savedComments ?? '')) return true;
    setCommentsError('');
    setSavingComments(true);
    const result = await saveInspectionComments(inspectionId, operator.id, text);
    setSavingComments(false);
    if (result.status === 'error') {
      setCommentsError(result.message);
      return false;
    }
    setSavedComments(text);
    return true;
  };

  // Done: comments that failed to save are tried again first (and it stays
  // here if that fails again).
  const finish = async () => {
    if (saved?.status !== 'saved' || (await saveComments(saved.inspectionId))) signOut();
  };

  // A reorder piece is completed by the server's pick (the oldest reorder). Before
  // a GOOD or KROGER verdict on one, confirm it's the piece in hand.
  const submit = (verdict: Verdict) => {
    if (verdict.result !== 'DEFECT' && lookup?.status === 'found' && lookup.panel.defect) {
      const { position, defect } = lookup.panel;
      Alert.alert(
        'Reorder piece',
        `You are about to complete position ${position ?? '?'} — it was sent to reorder (${defect}). Is this the piece in your hand?`,
        [
          { text: 'No', style: 'cancel' },
          { text: 'Yes, this piece', onPress: () => saveVerdict(verdict) },
        ]
      );
      return;
    }
    saveVerdict(verdict);
  };

  const saveVerdict = async (verdict: Verdict) => {
    if (!label || !completedMold || !pouredShift || !checksComplete(checks) || !readyForVerdict) return;
    setSaving(true);
    const result = await inspectPanel(label, verdict, operator.id, completedMold.code, checks, pouredShift, {
      machine: machineHeadValue(machine),
      head: machineHeadValue(head),
      actualWeight,
      unableToWeigh,
    });
    if (result.status === 'saved') await saveComments(result.inspectionId);
    setSaving(false);
    setSaved(result);
    if (result.status === 'saved') {
      // Every panel is signed by whoever enters their code next, so the
      // session ends right here (even if the app is closed before Done).
      await clearSession();
      setStep('done');
    }
  };

  if (!scan) {
    return (
      <SpotTarget id="cleaning.camera" style={styles.camera}>
        <ScanFrame hint="Point at the panel label" onScan={handleScan} />
      </SpotTarget>
    );
  }

  const saveError = saved?.status === 'error' ? saved.message : null;

  const reprintLabel = (picked: ReprintLabel) => {
    if (!label) return;
    setReprint({
      jobNumber: label.jobNumber,
      partNumber: label.panel,
      good: picked.good,
      kroger: picked.kroger,
      defect: picked.defect,
      cleanerName: picked.cleanerName,
    });
  };

  return (
    <ScrollView {...tourScroll} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {step === 'done' && saved?.status === 'saved' && label ? (
        // The label to print comes first — it's what the cleaner finished
        // with; the saved result's details follow.
        <>
          <LabelPreview
            jobNumber={label.jobNumber}
            partNumber={label.panel}
            initials={initialsOf(operator.name)}
            good={saved.result !== 'DEFECT'}
            kroger={saved.result === 'KROGER'}
            defect={saved.defect}
          />
          {commentsError ? (
            <Notice
              icon="alert-circle-outline"
              text={`The comments were not saved: ${commentsError} Tap Done to try again.`}
            />
          ) : null}
          <InspectionDoneCard
            result={saved.result}
            defect={saved.defect}
            photoSaved={saved.photoSaved}
            jobNumber={label.jobNumber}
            panel={label.panel}
            moldName={saved.moldName}
            assignedUnits={saved.assignedUnits}
            completeUnits={saved.completeUnits}
          />
        </>
      ) : (
        <SpotTarget id="cleaning.lastScan">
          <LastScanCard
            scan={scan}
            label={label}
            lookup={lookup}
            onEdit={lookUp}
            editDisabled={saving || (!!label && !lookup)}
          />
        </SpotTarget>
      )}

      {inspect &&
        step !== 'done' &&
        label &&
        (lookup?.status === 'all_complete' || lookup?.status === 'in_repair') &&
        lookup.labels.length > 0 && <ReprintLabelsCard labels={lookup.labels} onPick={reprintLabel} />}
      {canReprint && onCloseReprint && (
        <ReprintLabelsModal
          // Hidden while the picked label prints; back to it on Close.
          visible={reprintOpen && !reprint}
          labels={lookup.labels}
          onPick={reprintLabel}
          onClose={onCloseReprint}
        />
      )}
      <LabelPrintModal label={reprint} onClose={() => setReprint(null)} />
      {labelPicker}

      {saveError && <Notice icon="alert-circle-outline" text={saveError} />}

      {step !== 'done' && canInspect && (
        <PouredShiftCard
          value={pouredShift}
          onPick={shift => {
            setPouredShift(shift);
            setStep('mold');
          }}
          confirmed={step !== 'shift'}
          onEdit={() => {
            setSaved(null);
            setStep('shift');
          }}
          disabled={saving}
        />
      )}

      {step !== 'shift' && step !== 'done' && canInspect && lookup?.status === 'found' && completedMold && (
        <SpotTarget id="cleaning.mold">
          <MoldPicker
            value={completedMold}
            assignedCode={lookup.panel.mold}
            onChange={setCompletedMold}
            confirmed={step !== 'mold'}
            onEdit={() => {
              setSaved(null);
              setStep('mold');
            }}
            disabled={saving}
          />
        </SpotTarget>
      )}

      {step === 'mold' && canInspect && (
        <SpotTarget id="cleaning.confirmMold">
          <BigButton
            label="Confirm mold"
            icon="checkmark"
            variant="primary"
            onPress={() => setStep('checks')}
          />
        </SpotTarget>
      )}

      {(step === 'checks' || step === 'result' || step === 'defect') && canInspect && (
        <SpotTarget id="cleaning.checks">
          <ChecksCard
            value={checks}
            onChange={setChecks}
            confirmed={step !== 'checks'}
            onEdit={() => {
              setSaved(null);
              setStep('checks');
            }}
            disabled={saving}
          />
        </SpotTarget>
      )}

      {step === 'checks' && canInspect && (
        <SpotTarget id="cleaning.continue">
          <BigButton
            label="Continue"
            icon="arrow-forward"
            variant="primary"
            disabled={!checksDone}
            onPress={() => setStep('result')}
          />
        </SpotTarget>
      )}

      {(step === 'result' || step === 'defect') && canInspect && (
        <SpotTarget id="cleaning.machineHead">
          <MachineHeadCard
            machine={machine}
            head={head}
            onChangeMachine={setMachine}
            onChangeHead={setHead}
            disabled={saving || step === 'defect'}
          />
        </SpotTarget>
      )}

      {(step === 'result' || step === 'defect') && canInspect && (
        <SpotTarget id="cleaning.weight">
          <WeightCard
            value={weight}
            onChange={setWeight}
            unable={unableToWeigh}
            onChangeUnable={setUnableToWeigh}
            disabled={saving || step === 'defect'}
          />
        </SpotTarget>
      )}

      {(step === 'result' || step === 'defect') && canInspect && (
        <SpotTarget id="cleaning.comments">
          <CommentsCard value={comments} onChange={setComments} disabled={saving} />
        </SpotTarget>
      )}

      {step === 'result' && canInspect && (
        <SpotTarget id="cleaning.verdict" style={styles.verdictRow}>
          <View style={styles.verdictCol}>
            <BigButton
              label="Good"
              icon="checkmark-circle"
              variant="good"
              tall
              loading={saving}
              disabled={!readyForVerdict}
              onPress={() => submit({ result: 'GOOD' })}
            />
          </View>
          <View style={styles.verdictCol}>
            <BigButton
              label="Kroger"
              icon="arrow-redo-circle"
              variant="primary"
              tall
              disabled={saving || !readyForVerdict}
              onPress={() => submit({ result: 'KROGER' })}
            />
          </View>
          <View style={styles.verdictCol}>
            <BigButton
              label="Defect"
              icon="alert-circle"
              variant="defect"
              tall
              disabled={saving || !readyForVerdict}
              onPress={() => setStep('defect')}
            />
          </View>
        </SpotTarget>
      )}

      {step === 'defect' && (
        <DefectForm
          saving={saving}
          onSubmit={(defectTypeIds, note, photoBase64) =>
            submit({
              result: 'DEFECT',
              defectTypeIds,
              note: note || undefined,
              photoBase64: photoBase64 ?? undefined,
            })
          }
          onCancel={() => {
            setSaved(null);
            setStep('result');
          }}
        />
      )}

      {step === 'done' && saved?.status === 'saved' && label && (
        <View style={styles.actions}>
          {printed?.status === 'printed' && (
            <View style={styles.printedNote}>
              <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
              <Text style={styles.printedText}>Label sent to {printed.printer}</Text>
            </View>
          )}
          {printed?.status === 'error' && <Notice icon="print-outline" text={printed.message} />}
          <SpotTarget id="cleaning.print">
            <BigButton
              label={printed?.status === 'printed' ? 'Print again' : 'Print label'}
              icon="print-outline"
              variant={printed?.status === 'printed' ? 'outline' : 'primary'}
              loading={printing}
              onPress={() =>
                print({
                  jobNumber: label.jobNumber,
                  partNumber: label.panel,
                  initials: initialsOf(operator.name),
                  good: saved.result !== 'DEFECT',
                  kroger: saved.result === 'KROGER',
                  defect: saved.defect,
                })
              }
            />
          </SpotTarget>
        </View>
      )}

      {step === 'done' && (
        <View style={styles.actions}>
          <SpotTarget id="cleaning.done">
            <BigButton
              label="Done"
              icon="log-out-outline"
              variant={printed?.status === 'printed' ? 'primary' : 'outline'}
              disabled={printing}
              loading={savingComments}
              onPress={finish}
            />
          </SpotTarget>
          <Text style={styles.signOutNote}>
            Tap Done when you're finished. The next panel needs your code again.
          </Text>
        </View>
      )}

      {step !== 'defect' && step !== 'done' && (
        <BigButton
          label="Scan next panel"
          icon="scan-outline"
          variant={
            canInspect && (step === 'shift' || step === 'mold' || step === 'checks' || step === 'result')
              ? 'outline'
              : 'primary'
          }
          disabled={saving}
          onPress={scanNext}
        />
      )}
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
  verdictRow: {
    flexDirection: 'row',
    gap: 12,
  },
  verdictCol: {
    flex: 1,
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
  signOutNote: {
    fontSize: 15,
    color: colors.muted,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default PanelScanner;
