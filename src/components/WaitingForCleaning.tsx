import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Operator } from '../api/auth';
import {
  PanelUnitsResult,
  WaitingResult,
  WaitingUnit,
  fetchPanelUnits,
  fetchWaiting,
} from '../api/jobs';
import { formatServerTime } from '../api/repairs';
import { RootStackParamList } from '../navigation/types';
import { BigButton, Card, Divider, Notice, Row } from './ui';
import { cardShadow, colors, fonts } from '../theme';

// "Waiting for Cleaning" tab: every unit that came out of its mold and is
// still to be inspected, newest first. No job number needed. Tapping a card
// shows two buttons: Details (its whole pour record) and Mark this panel as
// complete, like in Search job.
const WaitingForCleaning: React.FC<{ operator: Operator }> = ({ operator }) => {
  const [result, setResult] = useState<WaitingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  // Marking a panel complete is done by scanning its label in Cleaning.
  const markComplete = () => navigation.navigate('Cleaning', { operator });

  const load = async () => {
    setLoading(true);
    setResult(await fetchWaiting());
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  if (result === null) {
    return (
      <ActivityIndicator
        size="large"
        color={colors.navy}
        style={styles.loading}
      />
    );
  }

  if (result.status === 'error') {
    return (
      <View style={styles.wrap}>
        <Notice icon="alert-circle-outline" text={result.message} />
        <BigButton
          label="Try again"
          icon="refresh"
          variant="outline"
          loading={loading}
          onPress={load}
        />
      </View>
    );
  }

  const { units, truncated } = result;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.count}>
          {units.length === 0
            ? 'No panels waiting'
            : `${units.length} waiting for Cleaning`}
        </Text>
        <BigButton
          label="Refresh"
          icon="refresh"
          variant="outline"
          loading={loading}
          onPress={load}
        />
      </View>

      {truncated && (
        <Notice
          icon="information-circle-outline"
          tone="warn"
          text="Showing the newest 500 panels."
        />
      )}

      <FlatList
        data={units}
        keyExtractor={unit => unit.idOk}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <UnitRow unit={item} onMarkComplete={markComplete} />
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Every panel that came out of its mold has been inspected.
          </Text>
        }
      />
    </View>
  );
};

const UnitRow: React.FC<{ unit: WaitingUnit; onMarkComplete: () => void }> = ({
  unit,
  onMarkComplete,
}) => {
  // Tapping the card shows Details and Mark this panel as complete.
  const [picked, setPicked] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  return (
    <Pressable
      onPress={() => setPicked(!picked)}
      accessibilityRole="button"
      accessibilityState={{ expanded: picked }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.part}>
        {unit.jobNumber} · {unit.partNumber}
      </Text>
      <Text style={styles.sub}>
        {[
          unit.width && unit.hgt ? `${unit.width} x ${unit.hgt}` : null,
          unit.moldName,
        ]
          .filter(Boolean)
          .join('  ·  ')}
      </Text>
      <Text style={styles.sub}>
        Poured{' '}
        {[formatServerTime(unit.pouredAt), unit.pouredByName]
          .filter(Boolean)
          .join(' · ') || '–'}
      </Text>
      {picked && (
        <View style={styles.buttons}>
          <View style={styles.detailsCol}>
            <BigButton
              label="Details"
              icon="information-circle-outline"
              variant="outline"
              onPress={() => setShowDetails(true)}
            />
          </View>
          <View style={styles.completeCol}>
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
          </View>
        </View>
      )}
      <PouredDetailsModal
        unit={showDetails ? unit : null}
        onClose={() => setShowDetails(false)}
      />
    </Pressable>
  );
};

// A server timestamp as "Fri, Nov 20, 2026. 8:04 AM" (stored as local time,
// labeled UTC — see formatServerTime).
const serverDateTime = (value: string | null | undefined) => {
  if (!value) return '–';
  const at = new Date(value);
  const date = at.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const time = at.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  });
  return `${date}. ${time}`;
};

// Details: everything recorded when the piece was marked poured, and — Job
// Details, in its header — every unit of that panel and where it stands.
const PouredDetailsModal: React.FC<{
  unit: WaitingUnit | null;
  onClose: () => void;
}> = ({ unit, onClose }) =>
  unit ? <PouredDetails unit={unit} onClose={onClose} /> : null;

const PouredDetails: React.FC<{ unit: WaitingUnit; onClose: () => void }> = ({
  unit,
  onClose,
}) => {
  // null: the poured details; otherwise Job Details (undefined while loading).
  const [job, setJob] = useState<PanelUnitsResult | undefined | null>(null);

  const openJob = async () => {
    setJob(undefined);
    setJob(await fetchPanelUnits(unit.jobNumber, unit.partNumber));
  };

  const pouredBy = unit.pouredByName
    ? unit.pouredById != null
      ? `${unit.pouredByName} (ID ${unit.pouredById})`
      : unit.pouredByName
    : '–';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView
          contentContainerStyle={styles.center}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.modalWidth}>
            <Card>
              <View style={styles.modalHeader}>
                <View style={styles.headerTexts}>
                  <Text style={styles.modalTitle}>
                    {job === null ? 'Poured panel' : 'Job Details'}
                  </Text>
                  <Text style={styles.modalSub}>
                    {unit.jobNumber} · {unit.partNumber}
                  </Text>
                </View>
                {job === null ? (
                  <Pressable
                    onPress={openJob}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.jobButton,
                      pressed && styles.jobButtonPressed,
                    ]}
                  >
                    <Icon name="list-outline" size={18} color={colors.navy} />
                    <Text style={styles.jobButtonText}>Job Details</Text>
                  </Pressable>
                ) : null}
              </View>
              {job !== null ? (
                <JobDetails
                  result={job}
                  onRetry={openJob}
                  onBack={() => setJob(null)}
                  onClose={onClose}
                />
              ) : (
                <>
                  {unit.isReorder ? (
                    <View style={styles.spaced}>
                      <Notice
                        icon="refresh-circle-outline"
                        tone="warn"
                        text="Re-pour of a piece sent to reorder."
                      />
                    </View>
                  ) : null}

                  <Divider />
                  <Text style={styles.section}>Poured</Text>
                  <Row label="Marked by" value={pouredBy} />
                  <Row
                    label="Date and Time"
                    value={serverDateTime(unit.pouredAt)}
                  />
                  <Row label="Shift" value={unit.pouredShift || '–'} />
                  <Row label="Poured in" value={unit.moldName || '–'} />
                  {unit.assignedAt ? (
                    <Row
                      label="Assigned"
                      value={serverDateTime(unit.assignedAt)}
                    />
                  ) : null}

                  <View style={styles.spaced}>
                    <BigButton
                      label="Close"
                      icon="close-outline"
                      variant="outline"
                      onPress={onClose}
                    />
                  </View>
                </>
              )}
            </Card>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

// Job Details shows only these, with their count (0 included).
const JOB_ROWS: {
  state: 'POURED' | 'PENDING';
  label: string;
  color: string;
  icon: string;
}[] = [
  {
    state: 'POURED',
    label: 'Poured · waiting for Cleaning',
    color: colors.navy,
    icon: 'time',
  },
  {
    state: 'PENDING',
    label: 'Not poured yet',
    color: colors.muted,
    icon: 'ellipse-outline',
  },
];

const JobDetails: React.FC<{
  result: PanelUnitsResult | undefined;
  onRetry: () => void;
  onBack: () => void;
  onClose: () => void;
}> = ({ result, onRetry, onBack, onClose }) => {
  const footer = (
    <View style={[styles.buttons, styles.spaced]}>
      <View style={styles.completeCol}>
        <BigButton
          label="Back"
          icon="arrow-back"
          variant="outline"
          onPress={onBack}
        />
      </View>
      <View style={styles.completeCol}>
        <BigButton
          label="Close"
          icon="close-outline"
          variant="outline"
          onPress={onClose}
        />
      </View>
    </View>
  );

  if (result === undefined) {
    return (
      <ActivityIndicator
        size="large"
        color={colors.navy}
        style={styles.loading}
      />
    );
  }
  if (result.status === 'error') {
    return (
      <View style={styles.spaced}>
        <Notice icon="alert-circle-outline" text={result.message} />
        <View style={styles.spaced}>
          <BigButton
            label="Try again"
            icon="refresh"
            variant="outline"
            onPress={onRetry}
          />
        </View>
        {footer}
      </View>
    );
  }

  const { qty, totals } = result;
  return (
    <>
      <Divider />
      <Row label="Total Qty" value={String(qty)} big />
      {JOB_ROWS.map(row => (
        <View key={row.state} style={styles.totalRow}>
          <Icon name={row.icon} size={20} color={row.color} />
          <Text style={styles.totalLabel}>{row.label}</Text>
          <Text style={[styles.totalValue, { color: row.color }]}>
            {totals[row.state]}
          </Text>
        </View>
      ))}
      {footer}
    </>
  );
};

const styles = StyleSheet.create({
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTexts: {
    flex: 1,
  },
  jobButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.navy,
  },
  jobButtonPressed: {
    opacity: 0.7,
  },
  jobButtonText: {
    fontSize: 15,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  totalLabel: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  totalValue: {
    fontSize: 18,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  wrap: {
    flex: 1,
    gap: 12,
  },
  loading: {
    marginTop: 24,
  },
  header: {
    gap: 10,
  },
  count: {
    fontSize: 19,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  list: {
    gap: 10,
    paddingBottom: 12,
  },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 4,
    ...cardShadow,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.92,
  },
  part: {
    fontSize: 19,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  sub: {
    fontSize: 16,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  detailsCol: {
    flex: 2,
  },
  completeCol: {
    flex: 3,
  },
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
  modalWidth: {
    width: '100%',
    maxWidth: 560,
  },
  modalTitle: {
    fontSize: 20,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  modalSub: {
    marginTop: 2,
    fontSize: 17,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  section: {
    marginBottom: 6,
    fontSize: 14,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  spaced: {
    marginTop: 12,
  },
  empty: {
    marginTop: 16,
    fontSize: 17,
    color: colors.muted,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default WaitingForCleaning;
