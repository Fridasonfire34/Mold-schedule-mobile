import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { initialsOf } from './LabelPreview';
import { BigButton, Card } from './ui';
import { ReprintLabel } from '../api/panels';
import { colors, fonts } from '../theme';

interface Props {
  labels: ReprintLabel[];
  onPick: (label: ReprintLabel) => void;
  // Under the labels (the modal's Close).
  children?: React.ReactNode;
}

const units = (n: number) => `${n} ${n === 1 ? 'unit' : 'units'}`;
// " · A.D.L" — tells apart the labels of units passed by different cleaners.
const signedBy = (label: ReprintLabel) => (label.cleanerName ? ` · ${initialsOf(label.cleanerName)}` : '');
const short = (text: string) => (text.length > 28 ? `${text.slice(0, 27)}…` : text);

// The labels the already inspected units of a scanned panel carry (QC PASS —
// or KROGER — for the complete ones, REPAIR for the ones in Repairs), to print
// one again when it was forgotten or lost.
const ReprintLabelsCard: React.FC<Props> = ({ labels, onPick, children }) => (
  <Card>
    <Text style={styles.title}>Print a label again</Text>
    <Text style={styles.note}>If a label was not printed or got lost, print it again here.</Text>
    <View style={styles.buttons}>
      {labels.map((label, index) => (
      <BigButton
        key={index}
        label={
          label.good
            ? `${label.kroger ? 'KROGER' : 'QC PASS'} label (${units(label.units)})${signedBy(label)}`
            : `REPAIR label (${units(label.units)})${signedBy(label)}${label.defect ? ` · ${short(label.defect)}` : ''}`
        }
        icon="print-outline"
        variant={label.good ? 'good' : 'defect'}
        onPress={() => onPick(label)}
      />
      ))}
      {children}
    </View>
  </Card>
);

const styles = StyleSheet.create({
  title: {
    fontSize: 19,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  buttons: {
    gap: 10,
  },
  note: {
    fontSize: 15,
    color: colors.muted,
    marginBottom: 4,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default ReprintLabelsCard;
