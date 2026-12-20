import React from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card } from './ui';
import { colors, fonts } from '../theme';

// Same ceiling as [Assigned PanelsA].[Actual Weight] (DECIMAL(10, 2)).
const MAX_WEIGHT = 99999999.99;

interface Props {
  value: string;
  onChange: (value: string) => void;
  // "Unable to weigh": the panel couldn't be weighed, so no weight is typed
  // ([Assigned PanelsA].[Unable To Weigh]).
  unable: boolean;
  onChangeUnable: (unable: boolean) => void;
  disabled?: boolean;
}

// What was typed, as a weight to save: a number above 0 with up to two
// decimals (a comma works as the decimal point too), else null.
export const parseWeight = (text: string): number | null => {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const weight = Number(normalized);
  return weight > 0 && weight <= MAX_WEIGHT ? weight : null;
};

// Keeps only digits and one decimal point while typing.
const cleanWeight = (text: string) => {
  const [whole, ...rest] = text.replace(',', '.').replace(/[^\d.]/g, '').split('.');
  return rest.length > 0 ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
};

// Asked before the verdict (Good / Kroger / Defect): the panel's actual
// weight, saved with the inspection ([Assigned PanelsA].[Actual Weight]), or
// "Unable to weigh" when it can't be weighed (clears and locks the box).
const WeightCard: React.FC<Props> = ({ value, onChange, unable, onChangeUnable, disabled }) => (
  <Card>
    <Text style={styles.title}>Actual Weight</Text>
    <Text style={styles.subtitle}>Weigh the panel and type it in</Text>
    <TextInput
      style={[styles.input, unable && styles.inputUnable]}
      value={unable ? '' : value}
      onChangeText={text => onChange(cleanWeight(text))}
      placeholder={unable ? 'Not weighed' : '0.00'}
      placeholderTextColor={colors.faint}
      keyboardType="decimal-pad"
      maxLength={11}
      editable={!disabled && !unable}
    />
    <Pressable
      onPress={() => {
        if (!unable) onChange('');
        onChangeUnable(!unable);
      }}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: unable }}
      style={({ pressed }) => [styles.unable, unable && styles.unableActive, pressed && styles.pressed]}
    >
      <Icon name={unable ? 'checkbox' : 'square-outline'} size={24} color={unable ? colors.navy : colors.faint} />
      <Text style={[styles.unableText, unable && styles.unableTextActive]}>Unable to weigh</Text>
    </Pressable>
  </Card>
);

const styles = StyleSheet.create({
  title: {
    fontSize: 21,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
    marginBottom: 10,
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    padding: 12,
    fontSize: 23,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  inputUnable: {
    color: colors.muted,
  },
  unable: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  unableActive: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  unableText: {
    fontSize: 19,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  unableTextActive: {
    color: colors.navy,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pressed: {
    opacity: 0.7,
  },
});

export default WeightCard;
