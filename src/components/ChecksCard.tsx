import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card, GOOD_COLOR } from './ui';
import { InspectionChecks } from '../api/panels';
import { colors, fonts } from '../theme';

// Answers so far: nothing picked yet is undefined.
export interface ChecksDraft {
  goNoGo?: InspectionChecks['goNoGo'];
  tgBar?: boolean;
  squareness?: boolean;
}

// Every question answered.
export const checksComplete = (value: ChecksDraft): value is InspectionChecks =>
  value.goNoGo !== undefined && value.tgBar !== undefined && value.squareness !== undefined;

interface Props {
  value: ChecksDraft;
  onChange: (value: ChecksDraft) => void;
  // Once the operator continues it's shown locked; Edit (onEdit) goes back.
  confirmed?: boolean;
  onEdit?: () => void;
  disabled?: boolean;
}

// After confirming the mold: Go / NO-GO (or N/A), then T&G BAR (Yes / No),
// then Squareness (Yes / No) — each question shows up once the one before is
// answered. Saved with the inspection ([Panel Inspection Checks]).
const ChecksCard: React.FC<Props> = ({ value, onChange, confirmed = false, onEdit, disabled }) => {
  if (confirmed && checksComplete(value)) {
    return (
      <Card>
        <View style={styles.top}>
          <View style={styles.texts}>
            <Text style={styles.label}>GO / NO-GO · T&G BAR · Squareness</Text>
            <Text style={styles.summary}>
              <Text
                style={
                  value.goNoGo === 'GO' ? styles.good : value.goNoGo === 'NO-GO' ? styles.bad : styles.na
                }
              >
                {value.goNoGo}
              </Text>
              {'  ·  T&G BAR: '}
              {value.tgBar ? 'YES' : 'NO'}
              {'  ·  Squareness: '}
              {value.squareness ? 'YES' : 'NO'}
            </Text>
          </View>
          <Icon name="checkmark-circle" size={26} color={colors.navy} />
          <Pressable
            onPress={onEdit}
            disabled={disabled}
            accessibilityRole="button"
            style={({ pressed }) => [styles.edit, pressed && styles.editPressed]}
          >
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Text style={styles.question}>GO / NO-GO</Text>
      <View style={styles.row}>
        <Choice
          label="GO"
          icon="checkmark-circle"
          color={GOOD_COLOR}
          active={value.goNoGo === 'GO'}
          onPress={() => onChange({ ...value, goNoGo: 'GO' })}
          disabled={disabled}
        />
        <Choice
          label="NO-GO"
          icon="close-circle"
          color={colors.danger}
          active={value.goNoGo === 'NO-GO'}
          onPress={() => onChange({ ...value, goNoGo: 'NO-GO' })}
          disabled={disabled}
        />
        <Choice
          label="N/A"
          icon="remove-circle"
          color={colors.muted}
          active={value.goNoGo === 'N/A'}
          onPress={() => onChange({ ...value, goNoGo: 'N/A' })}
          disabled={disabled}
        />
      </View>

      {value.goNoGo && (
        <>
          <Text style={[styles.question, styles.spaced]}>T&G BAR</Text>
          <View style={styles.row}>
            <Check
              label="YES"
              checked={value.tgBar === true}
              onPress={() => onChange({ ...value, tgBar: true })}
              disabled={disabled}
            />
            <Check
              label="NO"
              checked={value.tgBar === false}
              onPress={() => onChange({ ...value, tgBar: false })}
              disabled={disabled}
            />
          </View>
        </>
      )}

      {value.goNoGo && value.tgBar !== undefined && (
        <>
          <Text style={[styles.question, styles.spaced]}>Squareness</Text>
          <View style={styles.row}>
            <Check
              label="YES"
              checked={value.squareness === true}
              onPress={() => onChange({ ...value, squareness: true })}
              disabled={disabled}
            />
            <Check
              label="NO"
              checked={value.squareness === false}
              onPress={() => onChange({ ...value, squareness: false })}
              disabled={disabled}
            />
          </View>
        </>
      )}
    </Card>
  );
};

// A big button-like choice (Go / NO-GO).
const Choice: React.FC<{
  label: string;
  icon: string;
  color: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
}> = ({ label, icon, color, active, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="radio"
    accessibilityState={{ checked: active }}
    style={({ pressed }) => [
      styles.choice,
      active && { backgroundColor: color, borderColor: color },
      pressed && !active && styles.pressed,
    ]}
  >
    <Icon name={icon} size={26} color={active ? colors.surface : color} />
    <Text style={[styles.choiceText, { color: active ? colors.surface : color }]}>{label}</Text>
  </Pressable>
);

// A checkbox (T&G BAR YES / NO — only one at a time).
const Check: React.FC<{
  label: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
}> = ({ label, checked, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="checkbox"
    accessibilityState={{ checked }}
    style={({ pressed }) => [styles.check, checked && styles.checkActive, pressed && styles.pressed]}
  >
    <Icon
      name={checked ? 'checkbox' : 'square-outline'}
      size={26}
      color={checked ? colors.navy : colors.faint}
    />
    <Text style={[styles.checkText, checked && styles.checkTextActive]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  question: {
    fontSize: 19,
    color: colors.text,
    marginBottom: 10,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  spaced: {
    marginTop: 18,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  choice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 60,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  choiceText: {
    fontSize: 20,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  check: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  checkActive: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  checkText: {
    fontSize: 19,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  checkTextActive: {
    color: colors.navy,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pressed: {
    opacity: 0.7,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  texts: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  summary: {
    marginTop: 2,
    fontSize: 19,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  good: {
    color: GOOD_COLOR,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  bad: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  na: {
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  edit: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editPressed: {
    backgroundColor: colors.navySoft,
  },
  editText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default ChecksCard;
