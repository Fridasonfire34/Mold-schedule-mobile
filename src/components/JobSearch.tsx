import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Ionicons';

import { Operator } from '../api/auth';
import { JobPanel, JobResult, JobSummary, fetchJob } from '../api/jobs';
import { formatServerTime } from '../api/repairs';
import { RootStackParamList } from '../navigation/types';
import { BigButton, Card, Divider, Notice } from './ui';
import { colors, fonts } from '../theme';

// Shortest search, as the server (fewer characters would match most jobs).
const MIN_LENGTH = 3;

// "Search job" tab: type part of a job number; the jobs that contain it are
// listed. Each one opens (▼) to show its panels, with how many units are
// complete and how many are left.
const JobSearch: React.FC<{ operator: Operator }> = ({ operator }) => {
  const [job, setJob] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<JobResult | null>(null);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const value = job.trim();
  const canSearch = value.length >= MIN_LENGTH;

  // Marking a panel complete is done by scanning its label in Cleaning.
  const markComplete = () => navigation.navigate('Cleaning', { operator });

  const search = async () => {
    if (!canSearch) return;
    setSearching(true);
    setResult(await fetchJob(value));
    setSearching(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <TextInput
        style={styles.input}
        value={job}
        onChangeText={setJob}
        placeholder="Job number, e.g. 121-0278"
        placeholderTextColor={colors.muted}
        autoCapitalize="characters"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={search}
      />
      <Text style={styles.hint}>
        Type any part of the job number ({MIN_LENGTH} characters or more), e.g. 0048. Every job that contains it is listed.
      </Text>
      <BigButton
        label="Search"
        icon="search"
        variant="primary"
        loading={searching}
        disabled={!canSearch}
        onPress={search}
      />

      {result?.status === 'not_found' && (
        <Notice icon="help-circle-outline" tone="warn" text={`No jobs start with ${value}.`} />
      )}
      {result?.status === 'error' && <Notice icon="alert-circle-outline" text={result.message} />}

      {result?.status === 'found' && (
        <>
          {result.truncated && (
            <Notice
              icon="information-circle-outline"
              tone="warn"
              text="Showing the first 20 jobs. Type more of the job number to narrow it down."
            />
          )}
          {result.jobs.map(summary => (
            <JobCard key={summary.jobNumber} job={summary} onMarkComplete={markComplete} />
          ))}
        </>
      )}
    </ScrollView>
  );
};

// One job: its number and totals, and (▼) its panels when opened.
const JobCard: React.FC<{ job: JobSummary; onMarkComplete: () => void }> = ({ job, onMarkComplete }) => {
  const [open, setOpen] = useState(false);
  const { totals } = job;

  return (
    <Card>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.jobHeader, pressed && styles.pressed]}
      >
        <View style={styles.jobHeadText}>
          <Text style={styles.jobTitle}>{job.jobNumber}</Text>
          <Text style={styles.jobSummary}>
            {totals.completeUnits} of {totals.assignedUnits} completed · {totals.remainingUnits} left
          </Text>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} color={colors.navy} />
      </Pressable>

      {open && (
        <>
          <Divider />
          {job.panels.map(panel => (
            <PanelRow key={panel.partNumber} panel={panel} onMarkComplete={onMarkComplete} />
          ))}
        </>
      )}
    </Card>
  );
};

// One panel of the job: its part, width x height and mold, then its quantities
// and the last completion. Each header sits above its column.
// One column of a panel: its header above its value. Each column starts at the
// width of its value, and the room left in the row is shared out, so the space
// between one value and the next is the same everywhere.
// grow: how much of the leftover room it takes (the mold name is long, so it gets more).
const Field: React.FC<{ label: string; value: string; strong?: boolean; grow?: number }> = ({
  label,
  value,
  strong,
  grow = 1,
}) => (
  <View style={[styles.field, { flexGrow: grow }]}>
    <Text style={styles.header}>{label}</Text>
    <Text style={strong ? styles.partNumber : styles.value}>{value}</Text>
  </View>
);

const PanelRow: React.FC<{ panel: JobPanel; onMarkComplete: () => void }> = ({ panel, onMarkComplete }) => {
  // Tapping an unfinished panel shows the button to mark it complete.
  const [picked, setPicked] = useState(false);

  // Every unit complete: just the job, the panel, its quantity and when it was completed.
  if (panel.remainingUnits === 0) {
    return (
      <View style={[styles.panel, styles.panelDone]}>
        <View style={styles.row}>
          <Field label="Job Number" value={panel.jobNumber} />
          <Field label="Panel" value={panel.partNumber} strong />
          <Field label="Total Qty" value={String(panel.assignedUnits)} />
          <Field label="Completed" value={formatServerTime(panel.lastCompletedAt) ?? '–'} />
        </View>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => setPicked(!picked)}
      accessibilityRole="button"
      accessibilityState={{ expanded: picked }}
      style={({ pressed }) => [styles.panel, pressed && styles.pressed]}
    >
      <View style={styles.row}>
        <Field label="Job Number" value={panel.jobNumber} />
        <Field label="Panel" value={panel.partNumber} strong />
        <Field
          label="Width x Hgt"
          value={panel.width && panel.hgt ? `${panel.width} x ${panel.hgt}` : '–'}
        />
        <Field label="Mold" value={panel.moldName} grow={1.6} />
      </View>
      <View style={[styles.row, styles.quantities]}>
        <Field label="Total Qty" value={String(panel.assignedUnits)} />
        <Field label="Complete" value={String(panel.completeUnits)} />
        <Field label="Left" value={String(panel.remainingUnits)} />
        <Field label="Last Completed" value={formatServerTime(panel.lastCompletedAt) ?? '–'} />
      </View>
      {picked && (
        <BigButton
          label="Mark this panel as complete"
          icon="checkmark-circle"
          variant="primary"
          onPress={() =>
            Alert.alert(
              'Scan the label',
              "You will be taken to Cleaning to scan this panel's label and mark it complete.",
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Continue', onPress: onMarkComplete },
              ],
            )
          }
        />
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  scroll: {
    gap: 14,
    paddingBottom: 12,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 19,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  hint: {
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  jobHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // The job number on the left, its totals pushed to the far right.
  jobHeadText: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  jobSummary: {
    flexShrink: 1,
    fontSize: 16,
    color: colors.muted,
    textAlign: 'right',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  jobTitle: {
    fontSize: 20,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
  // A panel with every unit complete.
  panelDone: {
    backgroundColor: '#E8F5E9',
    borderColor: '#C8E6C9',
  },
  panel: {
    marginTop: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
  },
  // The columns of a panel: the same widths in its header and its values, so
  // they line up.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quantities: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  field: {
    flexBasis: 'auto',
    flexShrink: 1,
    alignItems: 'center',
    gap: 2,
  },
  header: {
    fontSize: 15.5,
    color: '#000000',
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontWeight: '700',
    // Same colour as the text, blurred a little: makes the bold face look heavier.

  },
  value: {
    fontSize: 16,
    color: colors.text,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  partNumber: {
    fontSize: 17,
    color: colors.navy,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  sub: {
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default JobSearch;
