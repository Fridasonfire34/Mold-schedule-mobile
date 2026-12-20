import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card, Notice } from './ui';
import { Mold, fetchMolds } from '../api/panels';
import { colors, fonts } from '../theme';

export interface PickedMold {
  code: string;
  name: string;
}

interface Props {
  value: PickedMold;
  // The mold the unit was assigned to in Mold Schedule.
  assignedCode: string;
  onChange: (mold: PickedMold) => void;
  // Once the operator confirms the mold it's shown locked; Edit (onEdit)
  // goes back to choosing it.
  confirmed?: boolean;
  onEdit?: () => void;
  disabled?: boolean;
  // Card title; Cleaning's is "Completed in".
  label?: string;
}

// "Completed in": the mold the panel actually came out of. Starts on the
// assigned mold; Change opens the mold types (the assigned mold's first, the
// same list as the web's Molds), and picking one shows its molds.
const MoldPicker: React.FC<Props> = ({
  value,
  assignedCode,
  onChange,
  confirmed = false,
  onEdit,
  disabled,
  label = 'Completed in',
}) => {
  const [open, setOpen] = useState(false);
  const [molds, setMolds] = useState<Mold[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  // The mold type picked; null = the list of types.
  const [type, setType] = useState<string | null>(null);

  useEffect(() => {
    if (!open || molds) return;
    fetchMolds()
      .then(setMolds)
      .catch(() => setLoadError(true));
  }, [open, molds]);

  const groups = useMemo(() => {
    if (!molds) return [];
    const assignedGroup = molds.find(m => m.code === assignedCode)?.group;
    const byGroup = new Map<string, Mold[]>();
    for (const mold of molds) {
      byGroup.set(mold.group, [...(byGroup.get(mold.group) ?? []), mold]);
    }
    return [...byGroup.entries()].sort(([a], [b]) =>
      a === assignedGroup ? -1 : b === assignedGroup ? 1 : a.localeCompare(b),
    );
  }, [molds, assignedCode]);

  const isAssigned = value.code === assignedCode;
  const typeMolds = groups.find(([group]) => group === type)?.[1];

  const toggle = () => {
    setOpen(prev => !prev);
    setType(null);
  };

  return (
    <Card>
      <View style={styles.top}>
        <View style={styles.texts}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value.name}</Text>
          <Text style={[styles.hint, !isAssigned && styles.hintChanged]}>
            {isAssigned ? 'Assigned mold' : 'Different from the assigned mold'}
          </Text>
        </View>
        {confirmed && <Icon name="checkmark-circle" size={26} color={colors.navy} />}
        <Pressable
          onPress={() => (confirmed ? onEdit?.() : toggle())}
          disabled={disabled}
          accessibilityRole="button"
          style={({ pressed }) => [styles.change, pressed && styles.changePressed]}
        >
          <Text style={styles.changeText}>{confirmed ? 'Edit' : open ? 'Close' : 'Change'}</Text>
        </Pressable>
      </View>

      {open &&
        !confirmed &&
        (loadError ? (
          <View style={styles.list}>
            <Notice icon="cloud-offline-outline" text="Could not load the molds." />
          </View>
        ) : !molds ? (
          <ActivityIndicator color={colors.navy} style={styles.loading} />
        ) : typeMolds ? (
          <View style={styles.list}>
            <Pressable
              onPress={() => setType(null)}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
            >
              <Icon name="chevron-back" size={20} color={colors.navy} />
              <Text style={styles.backText}>Mold types</Text>
            </Pressable>
            <View style={styles.group}>
              <Text style={styles.groupTitle}>{type}</Text>
              {typeMolds.map(mold => {
                const active = mold.code === value.code;
                return (
                  <Pressable
                    key={mold.code}
                    onPress={() => {
                      onChange({ code: mold.code, name: mold.name });
                      toggle();
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[styles.option, active && styles.optionActive]}
                  >
                    <Icon
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? colors.navy : colors.faint}
                    />
                    <Text style={[styles.optionText, active && styles.optionTextActive]}>
                      {mold.name}
                    </Text>
                    {mold.code === assignedCode && <Text style={styles.assignedTag}>assigned</Text>}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.list}>
            <View style={styles.group}>
              <Text style={styles.groupTitle}>Mold type</Text>
              {groups.map(([group, items]) => {
                const active = items.some(mold => mold.code === value.code);
                return (
                  <Pressable
                    key={group}
                    onPress={() => setType(group)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    style={[styles.option, active && styles.optionActive]}
                  >
                    <Icon
                      name={active ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={active ? colors.navy : colors.faint}
                    />
                    <Text style={[styles.optionText, active && styles.optionTextActive]}>{group}</Text>
                    <Icon name="chevron-forward" size={20} color={colors.faint} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
    </Card>
  );
};

const styles = StyleSheet.create({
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
  value: {
    marginTop: 2,
    fontSize: 21,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  hint: {
    marginTop: 2,
    fontSize: 14,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  hintChanged: {
    color: colors.orange,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  change: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePressed: {
    backgroundColor: colors.navySoft,
  },
  changeText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  loading: {
    marginTop: 16,
  },
  list: {
    marginTop: 12,
    gap: 12,
  },
  group: {
    gap: 6,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 2,
  },
  backPressed: {
    opacity: 0.6,
  },
  backText: {
    fontSize: 17,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  groupTitle: {
    fontSize: 13,
    letterSpacing: 1,
    color: colors.muted,
    textTransform: 'uppercase',
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  optionActive: {
    borderColor: colors.navy,
    backgroundColor: colors.navySoft,
  },
  optionText: {
    flex: 1,
    fontSize: 17,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  optionTextActive: {
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  assignedTag: {
    fontSize: 13,
    color: colors.orange,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default MoldPicker;
