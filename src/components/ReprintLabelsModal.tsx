import React from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';

import ReprintLabelsCard from './ReprintLabelsCard';
import { BigButton } from './ui';
import { ReprintLabel } from '../api/panels';

interface Props {
  visible: boolean;
  // Of the units already inspected.
  labels: ReprintLabel[];
  onPick: (label: ReprintLabel) => void;
  onClose: () => void;
}

// Reprint label, in Cleaning's top bar: the labels of the units of the
// scanned panel already inspected, to pick the one to print again.
const ReprintLabelsModal: React.FC<Props> = ({ visible, labels, onPick, onClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <ScrollView contentContainerStyle={styles.center} showsVerticalScrollIndicator={false}>
        <View style={styles.width}>
          <ReprintLabelsCard labels={labels} onPick={onPick}>
            <BigButton label="Close" icon="close-outline" variant="outline" onPress={onClose} />
          </ReprintLabelsCard>
        </View>
      </ScrollView>
    </View>
  </Modal>
);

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
  width: {
    width: '100%',
    maxWidth: 560,
  },
});

export default ReprintLabelsModal;
