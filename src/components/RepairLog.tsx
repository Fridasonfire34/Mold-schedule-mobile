import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { Card, Notice } from './ui';
import DatePickerModal, { formatIsoDate, toIsoDate } from './DatePickerModal';
import {
  RepairCase,
  RepairCaseStatus,
  fetchRepairLog,
  formatServerTime,
} from '../api/repairs';
import LabelPrintModal, { LabelToPrint } from './LabelPrintModal';
import { useReorderPrint } from './useReorderPrint';
import { CleaningInspection, InspectionResult, fetchCleaningLog } from '../api/panels';
import { dayReordersJob, reorderSheetJob } from '../print';
import { colors, fonts } from '../theme';

const STATUS_STYLE: Record<
  RepairCaseStatus,
  { label: string; fg: string; bg: string }
> = {
  'IN REPAIR': { label: 'In repair', fg: colors.orange, bg: colors.orangeSoft },
  REPAIRED: { label: 'Repaired', fg: '#2E7D32', bg: '#E8F5E9' },
  REORDER: { label: 'Reorder', fg: colors.danger, bg: '#FDECEA' },
  CANCELLED: { label: 'Cancelled', fg: colors.muted, bg: colors.divider },
};

// A reorder whose new piece Cleaning already marked Good.
const REORDER_COMPLETE_STYLE = {
  label: 'Reorder complete',
  fg: '#2E7D32',
  bg: '#E8F5E9',
};

// Cleaning's inspections: QC PASS (complete), Kroger (complete, gone to
// Kroger) or sent to Repairs.
const RESULT_STYLE: Record<InspectionResult, { label: string; fg: string; bg: string }> = {
  GOOD: { label: 'Complete', fg: '#2E7D32', bg: '#E8F5E9' },
  DEFECT: { label: 'Repair', fg: colors.orange, bg: colors.orangeSoft },
  KROGER: { label: 'Kroger', fg: '#0D47A1', bg: '#E3F2FD' },
};

// CLEANING = Cleaning's inspections instead of the repair cases.
type LogFilter = RepairCaseStatus | 'CLEANING' | null;

const FILTERS: LogFilter[] = [null, 'IN REPAIR', 'REPAIRED', 'REORDER', 'CLEANING'];

type Counts = Partial<Record<RepairCaseStatus, number>>;
type CleaningCounts = Partial<Record<InspectionResult, number>>;

type LogItem = RepairCase | CleaningInspection;
const isInspection = (item: LogItem): item is CleaningInspection => 'result' in item;

// "Mar 3, 2:15 PM · Frida Gutierrez"
const when = (at: string | null, by: string | null) =>
  [formatServerTime(at), by].filter(Boolean).join(' · ');

// The [Panel Repairs] log — or, under Cleaning, Cleaning's inspections:
// newest first, filtered by status and by job or part number, a page at a
// time (more load when scrolling near the end). Pull down to refresh.
// Tapping a row that carries a label (Complete / Repair, In repair) prints
// that label again.
const RepairLog: React.FC = () => {
  const [status, setStatus] = useState<LogFilter>(null);
  const cleaning = status === 'CLEANING';
  const [search, setSearch] = useState('');
  // YYYY-MM-DD, or null for every day.
  const [date, setDate] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [cases, setCases] = useState<LogItem[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  // Known once the Cleaning list was loaded.
  const [cleaningCounts, setCleaningCounts] = useState<CleaningCounts | null>(null);
  const [labelToPrint, setLabelToPrint] = useState<LabelToPrint | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The next page failed: the footer offers to try again.
  const [moreError, setMoreError] = useState(false);
  // First page for the current filters (spinner over the list)…
  const [loading, setLoading] = useState(true);
  // …the next page at the bottom…
  const [loadingMore, setLoadingMore] = useState(false);
  // …or pull to refresh.
  const [refreshing, setRefreshing] = useState(false);
  // Answers for filters that already changed are dropped.
  const requestId = useRef(0);
  const fetchingMore = useRef(false);

  const query = useMemo(
    () => ({ status: status ?? undefined, search, date: date ?? undefined }),
    [status, search, date],
  );

  // One page of whichever list is showing, from `offset`.
  const fetchPage = useCallback(
    async (offset?: number) => {
      const { status: filter, ...rest } = query;
      if (filter === 'CLEANING') {
        const result = await fetchCleaningLog(rest, { offset });
        if (result.status !== 'ok') return result;
        if (result.counts) setCleaningCounts(result.counts);
        return { status: 'ok' as const, items: result.inspections as LogItem[], hasMore: result.hasMore };
      }
      const result = await fetchRepairLog({ ...rest, status: filter }, { offset });
      if (result.status !== 'ok') return result;
      if (result.counts) setCounts(result.counts);
      return { status: 'ok' as const, items: result.cases as LogItem[], hasMore: result.hasMore };
    },
    [query],
  );

  const loadFirst = useCallback(async () => {
    const id = ++requestId.current;
    const result = await fetchPage();
    if (id !== requestId.current) return;
    if (result.status === 'ok') {
      setCases(result.items);
      setHasMore(result.hasMore);
      setError(null);
      setMoreError(false);
    } else {
      setError(result.message);
    }
    setLoading(false);
  }, [fetchPage]);

  // Waits for a pause in typing before searching.
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(loadFirst, search ? 400 : 0);
    return () => clearTimeout(timer);
  }, [loadFirst, search]);

  const fetchMore = async () => {
    // The ref, not just the state: the list can ask for more twice before
    // re-rendering, and both would fetch the same page.
    if (!hasMore || loading || loadingMore || refreshing || fetchingMore.current) return;
    fetchingMore.current = true;
    const id = requestId.current;
    setMoreError(false);
    setLoadingMore(true);
    const result = await fetchPage(cases.length);
    fetchingMore.current = false;
    setLoadingMore(false);
    if (id !== requestId.current) return;
    if (result.status === 'ok') {
      // Pages go by offset, so a row that moved up since the last page (a
      // case resolved meanwhile) can come again: it's left out.
      setCases(prev => {
        const shown = new Set(prev.map(item => item.id));
        return [...prev, ...result.items.filter(item => !shown.has(item.id))];
      });
      setHasMore(result.hasMore);
    } else {
      setMoreError(true);
    }
  };

  // Scrolling near the end; after a failure only the footer's tap retries.
  const loadMore = () => {
    if (!moreError) fetchMore();
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadFirst();
    setRefreshing(false);
  };

  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
  const cleaningTotal =
    cleaningCounts && Object.values(cleaningCounts).reduce((sum, n) => sum + (n ?? 0), 0);

  // Each row, which can open its label to print it again.
  const renderItem = useCallback(
    ({ item }: { item: LogItem }) =>
      isInspection(item) ? (
        <CleaningCard item={item} onPrintLabel={setLabelToPrint} />
      ) : (
        <CaseCard item={item} onPrintLabel={setLabelToPrint} />
      ),
    [],
  );

  // The list of every panel sent to reorder on the day picked (today when
  // none is).
  const dayPrint = useReorderPrint();
  const printDay = () => dayPrint.print(dayReordersJob(date ?? toIsoDate(new Date())));

  const header = (
    <View style={styles.header}>
      <View style={styles.filtersRow}>
        <View style={[styles.searchBox, styles.searchGrow]}>
          <Icon name="search" size={20} color={colors.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Job or part number"
            placeholderTextColor={colors.faint}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {search !== '' && (
            <Pressable
              onPress={() => setSearch('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <Icon name="close-circle" size={20} color={colors.faint} />
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={() => setPicking(true)}
          accessibilityRole="button"
          style={[
            styles.searchBox,
            styles.dateBox,
            date !== null && styles.dateBoxActive,
          ]}
        >
          <Icon
            name="calendar-outline"
            size={20}
            color={date ? colors.surface : colors.navy}
          />
          <Text
            style={[styles.dateText, date !== null && styles.dateTextActive]}
          >
            {date ? formatIsoDate(date) : 'Any date'}
          </Text>
          {date !== null && (
            <Pressable
              onPress={() => setDate(null)}
              hitSlop={10}
              accessibilityLabel="Clear date"
            >
              <Icon name="close-circle" size={20} color={colors.surface} />
            </Pressable>
          )}
        </Pressable>
      </View>

      <View style={styles.chips}>
        {FILTERS.map(filter => {
          const active = filter === status;
          const text =
            filter === 'CLEANING'
              ? `Cleaning${cleaningTotal != null ? ` (${cleaningTotal})` : ''}`
              : `${filter ? STATUS_STYLE[filter].label : 'All'} (${filter ? counts[filter] ?? 0 : total})`;
          return (
            <Pressable
              key={filter ?? 'all'}
              onPress={() => {
                // The other list's rows don't fit this one's cards.
                if (filter !== status) setCases([]);
                setStatus(filter);
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {text}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!cleaning && (
        <Pressable
          onPress={printDay}
          disabled={dayPrint.printing}
          accessibilityRole="button"
          style={({ pressed }) => [styles.printButton, pressed && styles.printPressed]}
        >
          {dayPrint.printing ? (
            <ActivityIndicator color={colors.navy} />
          ) : (
            <Icon name="print-outline" size={18} color={colors.navy} />
          )}
          <Text style={styles.printText}>
            {date ? `Print reorders of ${formatIsoDate(date)}` : "Print today's reorders"}
          </Text>
        </Pressable>
      )}
      {!cleaning && dayPrint.notice && (
        <Notice
          icon={dayPrint.notice.tone === 'good' ? 'checkmark-circle-outline' : 'alert-circle-outline'}
          tone={dayPrint.notice.tone === 'danger' ? 'danger' : undefined}
          text={dayPrint.notice.text}
        />
      )}

      {error !== null && !loading && (
        <Notice icon="cloud-offline-outline" text={error} />
      )}
    </View>
  );

  // The header stays put while loading so the search box keeps its focus.
  const footer = loadingMore ? (
    <View style={styles.more}>
      <ActivityIndicator color={colors.navy} />
      <Text style={styles.note}>Loading more…</Text>
    </View>
  ) : moreError ? (
    <Pressable
      onPress={fetchMore}
      accessibilityRole="button"
      style={styles.more}
    >
      <Text style={styles.note}>Could not load more. Tap to try again.</Text>
    </Pressable>
  ) : !loading && !hasMore && cases.length > 0 ? (
    <Text style={[styles.note, styles.end]}>That's all.</Text>
  ) : null;

  return (
    <>
      <FlatList
        data={loading ? [] : cases}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          loading ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={colors.navy} />
            </View>
          ) : error === null ? (
            <Text style={styles.empty}>No panels here.</Text>
          ) : null
        }
        ListFooterComponent={footer}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        // Keeps long lists light: only what's near the screen is mounted.
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      />
      <DatePickerModal
        visible={picking}
        value={date}
        onPick={picked => {
          setDate(picked);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
      {dayPrint.picker}
      <LabelPrintModal label={labelToPrint} onClose={() => setLabelToPrint(null)} />
    </>
  );
};

type OnPrintLabel = (label: LabelToPrint) => void;

// A card that opens its label to print again when tapped ("Print label" at
// the bottom says so).
const LabelCard: React.FC<{ onPress?: () => void; children: React.ReactNode }> = ({
  onPress,
  children,
}) =>
  onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => pressed && styles.cardPressed}
    >
      <Card>
        {children}
        <View style={styles.labelHint}>
          <Icon name="print-outline" size={18} color={colors.navy} />
          <Text style={styles.printText}>Print label</Text>
        </View>
      </Card>
    </Pressable>
  ) : (
    <Card>{children}</Card>
  );

// One of Cleaning's inspections: Complete (QC PASS label), Kroger (KROGER
// label) or Repair (REPAIR label, with its defects).
const CleaningCard = memo<{ item: CleaningInspection; onPrintLabel: OnPrintLabel }>(
  ({ item, onPrintLabel }) => {
    const look = RESULT_STYLE[item.result];
    return (
      <LabelCard
        onPress={() =>
          onPrintLabel({
            jobNumber: item.jobNumber,
            partNumber: item.partNumber,
            good: item.result !== 'DEFECT',
            kroger: item.result === 'KROGER',
            defect: item.defect,
            cleanerName: item.cleanerName,
          })
        }
      >
        <View style={styles.cardTop}>
          <Text style={styles.cardTitle}>
            {item.partNumber} <Text style={styles.cardJob}>· {item.jobNumber}</Text>
          </Text>
          <View style={[styles.badge, { backgroundColor: look.bg }]}>
            <Text style={[styles.badgeText, { color: look.fg }]}>{look.label}</Text>
          </View>
        </View>
        {item.moldName !== '' && <Text style={styles.mold}>{item.moldName}</Text>}
        <Line label="Defect" value={item.defect} />
        <Line label="Cleaned" value={when(item.at, item.cleanerName)} />
      </LabelCard>
    );
  },
);

// A reorder row's defects for its label (one per line there, split on ', '):
// several pieces come joined with '; ', and repeats are dropped.
const ncmDefects = (defect: string | null) =>
  defect
    ? Array.from(new Set(defect.split(/;\s*|,\s+/).map(d => d.trim()).filter(Boolean))).join(', ')
    : null;

const CaseCard = memo<{ item: RepairCase; onPrintLabel: OnPrintLabel }>(({ item, onPrintLabel }) => {
  const look =
    item.status === 'REORDER' && item.reorderCompletedAt
      ? REORDER_COMPLETE_STYLE
      : STATUS_STYLE[item.status] ?? STATUS_STYLE.CANCELLED;
  const changed = item.finalDefect && item.finalDefect !== item.defect;
  // Same-day reorders of this panel, added up in one row.
  const qty = item.qty ?? 1;
  const several = qty > 1;
  // Still in repair: the piece carries Cleaning's REPAIR label. Repaired: the
  // QC PASS label, signed by whoever repaired it. Reorder: the NCM label, with
  // the defects as Repairs left them (several pieces: each one, once).
  const { jobNumber, partNumber } = item;
  const printLabel =
    item.status === 'IN REPAIR' && jobNumber && partNumber
      ? () =>
          onPrintLabel({
            jobNumber,
            partNumber,
            good: false,
            defect: item.defect,
            cleanerName: item.markedByName,
          })
      : item.status === 'REPAIRED' && jobNumber && partNumber
      ? () =>
          onPrintLabel({
            jobNumber,
            partNumber,
            good: true,
            defect: null,
            cleanerName: item.resolvedByName,
          })
      : undefined;
  // Reorder: its own buttons below (sheet | NCM label), not the whole card.
  const printNcm =
    item.status === 'REORDER' && jobNumber && partNumber
      ? () =>
          onPrintLabel({
            jobNumber,
            partNumber,
            good: false,
            ncm: true,
            defect: ncmDefects(item.finalDefect ?? item.defect),
            // Several pieces list every name: the label signs with the first.
            cleanerName: item.resolvedByName?.split(', ')[0] ?? null,
          })
      : undefined;
  return (
    <LabelCard onPress={printLabel}>
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle}>
          {item.partNumber}{' '}
          <Text style={styles.cardJob}>· {item.jobNumber}</Text>
          {several && <Text style={styles.cardQty}>  ×{qty}</Text>}
        </Text>
        <View style={[styles.badge, { backgroundColor: look.bg }]}>
          <Text style={[styles.badgeText, { color: look.fg }]}>
            {look.label}
          </Text>
        </View>
      </View>
      {item.moldName !== '' && <Text style={styles.mold}>{item.moldName}</Text>}

      {several && <Line label="Pieces" value={String(qty)} />}
      <Line label={several ? 'Defects' : 'Defect'} value={item.defect} />
      {!several && <Line label="Marked" value={when(item.markedAt, item.markedByName)} />}
      {changed && <Line label="Changed to" value={item.finalDefect} />}
      {item.resolvedAt && (
        <Line
          label={
            item.status === 'REORDER'
              ? 'Reorder'
              : item.status === 'CANCELLED'
              ? 'Cancelled'
              : 'Repaired'
          }
          value={when(item.resolvedAt, item.resolvedByName)}
        />
      )}
      {item.status === 'REORDER' && (
        <Line
          label={several ? 'New pieces' : 'New piece'}
          value={
            item.reorderCompletedAt
              ? when(item.reorderCompletedAt, item.reorderCompletedByName)
              : several
              ? `${item.reorderCompletedQty ?? 0} of ${qty} completed`
              : 'Not completed yet'
          }
        />
      )}
      {item.status === 'REORDER' && <ReorderPrintButtons item={item} onPrintNcm={printNcm} />}
    </LabelCard>
  );
});

// Print Reorder Sheet | Print NCM Label. The sheet is ONE for the row: every
// piece of it (Qty = how many), on the server's reorder printer or one picked
// when it's off. The NCM label opens its preview to print.
const ReorderPrintButtons: React.FC<{ item: RepairCase; onPrintNcm?: () => void }> = ({
  item,
  onPrintNcm,
}) => {
  const { print: printSheet, printing, notice, picker } = useReorderPrint();
  const print = () => printSheet(reorderSheetJob(item.caseIds ?? [item.id]));

  return (
    <View style={styles.printWrap}>
      <View style={styles.printRow}>
        <Pressable
          onPress={print}
          disabled={printing}
          accessibilityRole="button"
          style={({ pressed }) => [styles.printButton, styles.printHalf, pressed && styles.printPressed]}
        >
          {printing ? (
            <ActivityIndicator color={colors.navy} />
          ) : (
            <Icon name="print-outline" size={18} color={colors.navy} />
          )}
          <Text style={[styles.printText, styles.printHalfText]} numberOfLines={1} adjustsFontSizeToFit>
            {(item.qty ?? 1) > 1 ? `Print Reorder Sheet (${item.qty})` : 'Print Reorder Sheet'}
          </Text>
        </Pressable>
        {onPrintNcm && (
          <Pressable
            onPress={onPrintNcm}
            accessibilityRole="button"
            style={({ pressed }) => [styles.printButton, styles.printHalf, pressed && styles.printPressed]}
          >
            <Icon name="pricetag-outline" size={18} color={colors.navy} />
            <Text style={[styles.printText, styles.printHalfText]} numberOfLines={1} adjustsFontSizeToFit>
              Print NCM Label
            </Text>
          </Pressable>
        )}
      </View>
      {notice && (
        <Notice
          icon={notice.tone === 'good' ? 'checkmark-circle-outline' : 'alert-circle-outline'}
          tone={notice.tone === 'danger' ? 'danger' : undefined}
          text={notice.text}
        />
      )}
      {picker}
    </View>
  );
};

const Line: React.FC<{ label: string; value: string | null }> = ({
  label,
  value,
}) =>
  value ? (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  ) : null;

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  end: {
    textAlign: 'center',
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  list: {
    gap: 12,
    paddingBottom: 12,
  },
  header: {
    gap: 12,
    marginBottom: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  searchGrow: {
    flexGrow: 1,
    flexBasis: 240,
  },
  dateBox: {
    flexGrow: 0,
  },
  dateBoxActive: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  dateText: {
    fontSize: 17,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  dateTextActive: {
    color: colors.surface,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  searchInput: {
    flex: 1,
    fontSize: 18,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  chipText: {
    fontSize: 16,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  chipTextActive: {
    color: colors.surface,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  note: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  empty: {
    textAlign: 'center',
    fontSize: 16,
    color: colors.muted,
    paddingVertical: 24,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 21,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  cardQty: {
    fontSize: 19,
    color: colors.danger,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  cardJob: {
    fontSize: 17,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 14,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  mold: {
    fontSize: 15,
    color: colors.muted,
    marginTop: 2,
    marginBottom: 6,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  line: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 3,
  },
  lineLabel: {
    width: 90,
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  lineValue: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  cardPressed: {
    opacity: 0.7,
  },
  labelHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  printWrap: {
    marginTop: 10,
    gap: 8,
  },
  printButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.navy,
  },
  printRow: {
    flexDirection: 'row',
    gap: 8,
  },
  printHalf: {
    flex: 1,
    paddingHorizontal: 10,
    gap: 6,
  },
  printHalfText: {
    flexShrink: 1,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  printPressed: {
    backgroundColor: colors.navySoft,
  },
  printText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default RepairLog;
