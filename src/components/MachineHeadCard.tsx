import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card } from './ui';
import { colors, fonts } from '../theme';

// Same size as [Assigned PanelsA].[Machine] / [Head] (NVARCHAR(50)).
const MAX_LENGTH = 50;

// What's saved when the operator taps N/A, or leaves the field empty.
export const NOT_APPLICABLE = 'N/A';

// The value to save: what was typed, or N/A when nothing was.
export const machineHeadValue = (text: string) => text.trim() || NOT_APPLICABLE;

interface Props {
  machine: string;
  head: string;
  onChangeMachine: (value: string) => void;
  onChangeHead: (value: string) => void;
  disabled?: boolean;
}

// Asked before the weight and the verdict: the machine and head the panel
// was made on, saved with the inspection ([Assigned PanelsA].[Machine] /
// [Head]). Optional: N/A (or nothing) when there isn't one.
const MachineHeadCard: React.FC<Props> = ({ machine, head, onChangeMachine, onChangeHead, disabled }) => (
  <Card>
    <Field title="Machine" value={machine} onChange={onChangeMachine} disabled={disabled} />
    <View style={styles.second}>
      <Field title="Head" value={head} onChange={onChangeHead} disabled={disabled} />
    </View>
  </Card>
);

// A text box, with N/A beside it: tapping N/A fills it in (and locks the
// box); tapping it again clears it to type a value.
const Field: React.FC<{
  title: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}> = ({ title, value, onChange, disabled }) => {
  const notApplicable = value === NOT_APPLICABLE;
  return (
    <>
      <Text style={styles.title}>
        {title} <Text style={styles.optional}>· Optional</Text>
      </Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, notApplicable && styles.inputNa]}
          value={value}
          onChangeText={onChange}
          placeholder={`Type the ${title.toLowerCase()}`}
          placeholderTextColor={colors.faint}
          maxLength={MAX_LENGTH}
          autoCapitalize="characters"
          editable={!disabled && !notApplicable}
        />
        <Pressable
          onPress={() => onChange(notApplicable ? '' : NOT_APPLICABLE)}
          disabled={disabled}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: notApplicable }}
          style={({ pressed }) => [styles.na, notApplicable && styles.naActive, pressed && styles.pressed]}
        >
          <Icon
            name={notApplicable ? 'checkbox' : 'square-outline'}
            size={24}
            color={notApplicable ? colors.navy : colors.faint}
          />
          <Text style={[styles.naText, notApplicable && styles.naTextActive]}>N/A</Text>
        </Pressable>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  title: {
    marginBottom: 10,
    fontSize: 21,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  optional: {
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  second: {
    marginTop: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    padding: 12,
    fontSize: 19,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  inputNa: {
    color: colors.muted,
  },
  na: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  naActive: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  naText: {
    fontSize: 19,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  naTextActive: {
    color: colors.navy,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pressed: {
    opacity: 0.7,
  },
});

export default MachineHeadCard;
