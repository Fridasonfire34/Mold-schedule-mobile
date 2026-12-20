import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card } from './ui';
import { PouredShift } from '../api/panels';
import { colors } from '../theme';

const LABEL: Record<PouredShift, string> = {
  First: '1st shift',
  Second: '2nd shift',
};

interface Props {
  value: PouredShift | undefined;
  onPick: (value: PouredShift) => void;
  // Once picked it's shown locked; Edit (onEdit) goes back.
  confirmed?: boolean;
  onEdit?: () => void;
  disabled?: boolean;
}

// First question after the scan, before the mold: which shift poured the
// panel. Saved with the inspection ([Panel Inspection Checks].[Poured Shift]).
const PouredShiftCard: React.FC<Props> = ({ value, onPick, confirmed = false, onEdit, disabled }) => {
  if (confirmed && value) {
    return (
      <Card>
        <View style={styles.top}>
          <View style={styles.texts}>
            <Text style={styles.label}>Poured in</Text>
            <Text style={styles.value}>{LABEL[value]}</Text>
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
      <Text style={styles.question}>Which shift poured this panel?</Text>
      <View style={styles.row}>
        {(['First', 'Second'] as PouredShift[]).map(shift => {
          const active = value === shift;
          return (
            <Pressable
              key={shift}
              onPress={() => onPick(shift)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              style={({ pressed }) => [
                styles.choice,
                active && styles.choiceActive,
                pressed && !active && styles.pressed,
              ]}
            >
              <Icon name="time-outline" size={24} color={active ? colors.surface : colors.navy} />
              <Text style={[styles.choiceText, active && styles.choiceTextActive]}>
                {LABEL[shift]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  question: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 10,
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
    gap: 8,
    height: 60,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  choiceActive: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  choiceText: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.navy,
  },
  choiceTextActive: {
    color: colors.surface,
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
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  value: {
    marginTop: 2,
    fontSize: 20,
    fontWeight: '800',
    color: colors.navy,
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
    fontSize: 15,
    fontWeight: '700',
    color: colors.navy,
  },
});

export default PouredShiftCard;
