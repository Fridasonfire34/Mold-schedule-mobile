import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { BigButton, Card, Notice } from './ui';
import MoldPicker, { PickedMold } from './MoldPicker';
import { PourBoardUnit, PourMold, PourPanelAnswers, PourShift } from '../api/poured';
import { colors } from '../theme';

interface Props {
  mold: PourMold;
  // The checked panels, in the list's order.
  units: PourBoardUnit[];
  tint: string;
  saving: boolean;
  // A save that failed (shown over the button).
  error: string | null;
  onCancel: () => void;
  onSubmit: (panels: PourPanelAnswers[]) => void;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const nowHour = (now = new Date()) => `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

// The plant's shifts (tafco-main lib/shifts.ts): First 6 AM–3 PM, Second
// 3 PM–11 PM; none outside both.
const currentShift = (now = new Date()): PourShift | null => {
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes >= 6 * 60 && minutes < 15 * 60) return 'First';
  if (minutes >= 15 * 60 && minutes < 23 * 60) return 'Second';
  return null;
};

const isHour = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

// Typed on a number pad: "1130" → "11:30".
const formatHour = (typed: string) => {
  const digits = typed.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
};

// Mark as Poured's questions, the same as the web's (Molds > Complete
// Panels > Pour panels): one set of answers for every checked panel, and
// each panel its own Hour (now, to start with; "Hour for all" sets them all).
const PourForm: React.FC<Props> = ({ mold, units, tint, saving, error, onCancel, onSubmit }) => {
  const [operator, setOperator] = useState('');
  const [shift, setShift] = useState<PourShift | null>(currentShift());
  const [station, setStation] = useState('');
  const [setUp, setSetUp] = useState<boolean | null>(null);
  const [change, setChange] = useState<boolean | null>(null);
  const [ranIn, setRanIn] = useState<PickedMold>({ code: mold.mold, name: mold.moldName });
  const [comments, setComments] = useState('');
  const [allHour, setAllHour] = useState(nowHour());
  const [hours, setHours] = useState<Record<string, string>>(() => {
    const hour = nowHour();
    return Object.fromEntries(units.map(u => [u.idOk, hour]));
  });
  const [problem, setProblem] = useState<string | null>(null);

  // The first thing missing, or null (same order as the web).
  const check = () => {
    if (!operator.trim()) return 'Operator is required';
    if (!shift) return 'Pick the Shift';
    if (setUp === null) return 'Answer SET UP (Y or N)';
    if (change === null) return 'Answer CHANGE (Y or N)';
    if (!station.trim()) return 'Station is required';
    const noHour = units.find(u => !isHour(hours[u.idOk] ?? ''));
    if (noHour) return `Hour is required (${noHour.jobNumber} · ${noHour.partNumber})`;
    return null;
  };

  const submit = () => {
    const missing = check();
    setProblem(missing);
    if (missing || !shift || setUp === null || change === null) return;
    onSubmit(
      units.map(u => ({
        idOk: u.idOk,
        operator: operator.trim(),
        shift,
        setUp,
        change,
        hour: hours[u.idOk],
        station: station.trim(),
        // Its assigned mold unless another was picked.
        mold: ranIn.code !== mold.mold ? ranIn.code : undefined,
        comments: comments.trim() || undefined,
      })),
    );
  };

  const applyAllHour = () => {
    if (!isHour(allHour)) {
      setProblem('Hour must be HH:MM (e.g. 11:30)');
      return;
    }
    setProblem(null);
    setHours(Object.fromEntries(units.map(u => [u.idOk, allHour])));
  };

  const n = units.length;
  const message = problem ?? error;

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View>
        <Text style={[styles.heading, { color: tint }]}>Mark as Poured</Text>
        <Text style={styles.sub}>
          The same answers for the {n} selected {n === 1 ? 'panel' : 'panels'}; each one gets its own Hour
          below.
        </Text>
      </View>

      <Card>
        <Field label="Operator">
          <TextInput
            style={styles.input}
            value={operator}
            onChangeText={setOperator}
            maxLength={100}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!saving}
          />
        </Field>

        <Field label="Shift">
          <Choices
            options={['First', 'Second'] as const}
            value={shift}
            label={v => v}
            tint={tint}
            onPick={setShift}
            disabled={saving}
          />
        </Field>

        <Field label="Station">
          <TextInput
            style={styles.input}
            value={station}
            onChangeText={setStation}
            maxLength={50}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!saving}
          />
        </Field>

        <View style={styles.twoCols}>
          <View style={styles.col}>
            <Field label="Set Up">
              <Choices
                options={[true, false] as const}
                value={setUp}
                label={v => (v ? 'Y' : 'N')}
                tint={tint}
                onPick={setSetUp}
                disabled={saving}
              />
            </Field>
          </View>
          <View style={styles.col}>
            <Field label="Change">
              <Choices
                options={[true, false] as const}
                value={change}
                label={v => (v ? 'Y' : 'N')}
                tint={tint}
                onPick={setChange}
                disabled={saving}
              />
            </Field>
          </View>
        </View>

        <Field label="Comments">
          <TextInput
            style={[styles.input, styles.multiline]}
            value={comments}
            onChangeText={setComments}
            maxLength={1000}
            multiline
            editable={!saving}
          />
        </Field>
      </Card>

      <MoldPicker
        label="Mold"
        value={ranIn}
        assignedCode={mold.mold}
        onChange={setRanIn}
        disabled={saving}
      />

      <Card>
        <Text style={styles.label}>Hour per panel</Text>
        <View style={styles.allHour}>
          <HourInput value={allHour} onChange={setAllHour} disabled={saving} />
          <Pressable
            onPress={applyAllHour}
            disabled={saving}
            accessibilityRole="button"
            style={({ pressed }) => [styles.applyButton, { borderColor: tint }, pressed && styles.pressed]}
          >
            <Icon name="time-outline" size={18} color={tint} />
            <Text style={[styles.applyText, { color: tint }]}>Hour for all</Text>
          </Pressable>
        </View>

        {units.map(u => (
          <View key={u.idOk} style={styles.hourRow}>
            <View style={styles.hourTexts}>
              <Text style={styles.hourPart}>{u.partNumber}</Text>
              <Text style={styles.hourJob}>{u.jobNumber}</Text>
            </View>
            <HourInput
              value={hours[u.idOk] ?? ''}
              onChange={value => setHours(prev => ({ ...prev, [u.idOk]: value }))}
              disabled={saving}
            />
          </View>
        ))}
      </Card>

      {message !== null && <Notice icon="alert-circle-outline" text={message} />}

      <BigButton
        label={`MARK AS POURED (${n})`}
        icon="checkmark-done"
        variant="good"
        loading={saving}
        onPress={submit}
      />
      <BigButton label="Cancel" icon="close" variant="outline" disabled={saving} onPress={onCancel} />
    </ScrollView>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    {children}
  </View>
);

function Choices<T extends string | boolean>({
  options,
  value,
  label,
  tint,
  onPick,
  disabled,
}: {
  options: readonly T[];
  value: T | null;
  label: (value: T) => string;
  tint: string;
  onPick: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.choices}>
      {options.map(option => {
        const active = option === value;
        return (
          <Pressable
            key={String(option)}
            onPress={() => onPick(option)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[styles.choice, active && { backgroundColor: tint, borderColor: tint }]}
          >
            <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{label(option)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const HourInput: React.FC<{ value: string; onChange: (value: string) => void; disabled?: boolean }> = ({
  value,
  onChange,
  disabled,
}) => (
  <TextInput
    style={[styles.input, styles.hourInput, value !== '' && !isHour(value) && styles.inputBad]}
    value={value}
    onChangeText={typed => onChange(formatHour(typed))}
    keyboardType="number-pad"
    maxLength={5}
    placeholder="HH:MM"
    placeholderTextColor={colors.faint}
    editable={!disabled}
  />
);

const styles = StyleSheet.create({
  scroll: {
    gap: 14,
    paddingBottom: 12,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
  },
  sub: {
    marginTop: 4,
    fontSize: 14,
    color: colors.muted,
  },
  field: {
    gap: 6,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    fontSize: 17,
    color: colors.text,
  },
  inputBad: {
    borderColor: colors.danger,
  },
  multiline: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  twoCols: {
    flexDirection: 'row',
    gap: 12,
  },
  col: {
    flex: 1,
  },
  choices: {
    flexDirection: 'row',
    gap: 8,
  },
  choice: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceText: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  choiceTextActive: {
    color: colors.surface,
  },
  allHour: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    marginBottom: 6,
  },
  applyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  applyText: {
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.6,
  },
  hourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  hourTexts: {
    flex: 1,
  },
  hourPart: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.navy,
  },
  hourJob: {
    fontSize: 13,
    color: colors.muted,
  },
  hourInput: {
    width: 96,
    textAlign: 'center',
  },
});

export default PourForm;
