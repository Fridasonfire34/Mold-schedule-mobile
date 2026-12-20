import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { BigButton, Card } from './ui';
import { PanelLabel } from '../labels';
import { colors, fonts } from '../theme';

interface Props {
  visible: boolean;
  // Looks the panel up with the typed Job Number and Part Number.
  onSearch: (label: PanelLabel) => void;
  // Back to the camera, to try scanning again.
  onKeepScanning: () => void;
}

// Shown by the scanner when nothing was read for a while (a damaged or
// covered code): the label can be found by typing its Job Number and Part
// Number instead.
const ManualLabelModal: React.FC<Props> = ({ visible, onSearch, onKeepScanning }) => {
  const [jobNumber, setJobNumber] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const typedJob = jobNumber.trim().toUpperCase();
  const typedPart = partNumber.trim().toUpperCase();
  const ready = !!typedJob && !!typedPart;

  // Starts empty every time it opens.
  useEffect(() => {
    if (visible) {
      setJobNumber('');
      setPartNumber('');
    }
  }, [visible]);

  const search = () => {
    if (ready) onSearch({ jobNumber: typedJob, panel: typedPart });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeepScanning}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.center}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.width}>
            <Card>
              <View style={styles.top}>
                <View style={styles.iconCircle}>
                  <Icon name="scan-outline" size={26} color={colors.danger} />
                </View>
                <View style={styles.texts}>
                  <Text style={styles.title}>Can't scan the code?</Text>
                  <Text style={styles.subtitle}>
                    Search for the label by typing its Job Number and Part Number.
                  </Text>
                </View>
              </View>

              <View style={styles.form}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Job Number</Text>
                  <TextInput
                    style={styles.input}
                    value={jobNumber}
                    onChangeText={setJobNumber}
                    maxLength={50}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="126-0361-TB"
                    placeholderTextColor={colors.faint}
                    returnKeyType="next"
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Part Number</Text>
                  <TextInput
                    style={styles.input}
                    value={partNumber}
                    onChangeText={setPartNumber}
                    maxLength={20}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    placeholder="C01"
                    placeholderTextColor={colors.faint}
                    returnKeyType="search"
                    onSubmitEditing={search}
                  />
                </View>

                <BigButton
                  label="Search label"
                  icon="search"
                  variant="primary"
                  disabled={!ready}
                  onPress={search}
                />
                <BigButton
                  label="Keep scanning"
                  icon="camera-outline"
                  variant="outline"
                  onPress={onKeepScanning}
                />
              </View>
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  width: {
    width: '100%',
    maxWidth: 560,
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
    backgroundColor: '#FDECEA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  form: {
    marginTop: 16,
    gap: 12,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 14,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    fontSize: 18,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default ManualLabelModal;
