import React, { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import LabelPreview, { initialsOf } from './LabelPreview';
import { BigButton, GOOD_COLOR, Notice } from './ui';
import { useLabelPrint } from './useLabelPrint';
import { colors, fonts } from '../theme';

// The label to print again: what Cleaning printed after the inspection.
export interface LabelToPrint {
  jobNumber: string;
  partNumber: string;
  good: boolean;
  // Sent to reorder: the NCM label (Non Conforming Material) Repairs prints.
  ncm?: boolean;
  // Complete and sent to Kroger: the KROGER label instead of QC PASS.
  kroger?: boolean;
  // REPAIR / NCM only: the defects, e.g. "Shallow groove, Soft foam".
  defect: string | null;
  // Who inspected it (the label shows the initials).
  cleanerName: string | null;
}

interface Props {
  // null = closed.
  label: LabelToPrint | null;
  onClose: () => void;
}

// Prints a panel label again (QC PASS, KROGER, REPAIR or NCM) — when the cleaner forgot
// to, or it got lost: the preview, then Print label on the label printer.
const LabelPrintModal: React.FC<Props> = ({ label, onClose }) => {
  const { print: printOnPicked, printing, printed, reset, picker } = useLabelPrint();

  // A different label starts over.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => reset(), [label]);

  if (!label) return null;
  const initials = initialsOf(label.cleanerName ?? '');

  const print = () =>
    printOnPicked({
      jobNumber: label.jobNumber,
      partNumber: label.partNumber,
      initials,
      good: label.good,
      ncm: label.ncm,
      kroger: label.kroger,
      defect: label.defect,
    });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.center} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.title}>{label.good ? (label.kroger ? 'KROGER label' : 'QC PASS label') : label.ncm ? 'NCM label' : 'REPAIR label'}</Text>
            <LabelPreview
              jobNumber={label.jobNumber}
              partNumber={label.partNumber}
              initials={initials}
              good={label.good}
              ncm={label.ncm}
              kroger={label.kroger}
              defect={label.defect}
            />
            {printed?.status === 'printed' && (
              <View style={styles.printedNote}>
                <Icon name="checkmark-circle" size={20} color={GOOD_COLOR} />
                <Text style={styles.printedText}>Label sent to {printed.printer}</Text>
              </View>
            )}
            {printed?.status === 'error' && <Notice icon="print-outline" text={printed.message} />}
            <BigButton
              label={printed?.status === 'printed' ? 'Print again' : 'Print label'}
              icon="print-outline"
              variant={printed?.status === 'printed' ? 'outline' : 'primary'}
              loading={printing}
              onPress={print}
            />
            <BigButton
              label="Close"
              icon="close-outline"
              variant={printed?.status === 'printed' ? 'primary' : 'outline'}
              disabled={printing}
              onPress={onClose}
            />
          </View>
        </ScrollView>
      </View>
      {picker}
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,20,40,0.45)',
  },
  center: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 21,
    color: colors.navy,
    textAlign: 'center',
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
});

export default LabelPrintModal;
