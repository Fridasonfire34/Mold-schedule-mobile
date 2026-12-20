import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { BigButton, Card, Notice } from './ui';
import { SpotTarget } from './Spotlight';
import { Operator } from '../api/auth';
import { formatServerTime } from '../api/repairs';
import { Reorder, ReorderState, fetchReorders, markReorderRan } from '../api/reorders';
import { colors, fonts } from '../theme';

const STATE_STYLE: Record<ReorderState, { label: string; fg: string; bg: string }> = {
  WAITING: { label: 'Waiting', fg: colors.danger, bg: '#FDECEA' },
  RAN: { label: 'Ran', fg: colors.navy, bg: colors.navySoft },
};

const FILTERS: (ReorderState | null)[] = [null, 'WAITING', 'RAN'];

type Counts = Partial<Record<ReorderState, number>>;

// "Mar 3, 2:15 PM · Frida Gutierrez"
const when = (at: string | null, by: string | null) =>
  [formatServerTime(at), by].filter(Boolean).join(' · ') || null;

// Now, the way the server stores it: its local time labeled as UTC (see
// formatServerTime).
const serverNow = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString();

interface Props {
  operator: Operator;
  // Metal Room (and administrators): each waiting sheet has "Mark ran".
  canMarkRan?: boolean;
}

// The Reorders list: every reorder sheet (pieces of a panel sent to reorder
// the same day) and whether Metal Room already ran it. Filtered by state and
// by job or part number, a page at a time; pull down to refresh. Waiting
// comes oldest first, so Metal Room works from the top.
const ReorderList: React.FC<Props> = ({ operator, canMarkRan = false }) => {
  const [state, setState] = useState<ReorderState | null>(canMarkRan ? 'WAITING' : null);
  const [search, setSearch] = useState('');
  const [reorders, setReorders] = useState<Reorder[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moreError, setMoreError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Answers for filters that already changed are dropped.
  const requestId = useRef(0);

  const query = useMemo(() => ({ state: state ?? undefined, search }), [state, search]);

  const fetchPage = useCallback(
    async (offset?: number) => {
      const result = await fetchReorders(query, { offset });
      if (result.status === 'ok' && result.counts) setCounts(result.counts);
      return result;
    },
    [query],
  );

  const loadFirst = useCallback(async () => {
    const id = ++requestId.current;
    const result = await fetchPage();
    if (id !== requestId.current) return;
    if (result.status === 'ok') {
      setReorders(result.reorders);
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
    if (!hasMore || loading || loadingMore || refreshing) return;
    const id = requestId.current;
    setMoreError(false);
    setLoadingMore(true);
    const result = await fetchPage(reorders.length);
    setLoadingMore(false);
    if (id !== requestId.current) return;
    if (result.status === 'ok') {
      setReorders(prev => [...prev, ...result.reorders]);
      setHasMore(result.hasMore);
    } else {
      setMoreError(true);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await loadFirst();
    setRefreshing(false);
  };

  // A sheet changed here: the row stays (until the next refresh) with its
  // new state, and the chips move its pieces.
  const replace = useCallback((updated: Reorder, from: ReorderState) => {
    setReorders(prev => prev.map(item => (item.id === updated.id ? updated : item)));
    setCounts(prev => ({
      ...prev,
      [from]: Math.max(0, (prev[from] ?? 0) - updated.qty),
      [updated.state]: (prev[updated.state] ?? 0) + updated.qty,
    }));
  }, []);

  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);

  const renderItem = useCallback(
    ({ item }: { item: Reorder }) => (
      <ReorderCard item={item} operator={operator} canMarkRan={canMarkRan} onChange={replace} />
    ),
    [operator, canMarkRan, replace],
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.searchBox}>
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
          <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
            <Icon name="close-circle" size={20} color={colors.faint} />
          </Pressable>
        )}
      </View>

      <SpotTarget id="reorders.filters" style={styles.chips}>
        {FILTERS.map(filter => {
          const active = filter === state;
          return (
            <Pressable
              key={filter ?? 'all'}
              onPress={() => setState(filter)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {filter ? STATE_STYLE[filter].label : 'All'} ({filter ? counts[filter] ?? 0 : total})
              </Text>
            </Pressable>
          );
        })}
      </SpotTarget>

      {error !== null && !loading && <Notice icon="cloud-offline-outline" text={error} />}
    </View>
  );

  const footer = loadingMore ? (
    <View style={styles.more}>
      <ActivityIndicator color={colors.navy} />
      <Text style={styles.note}>Loading more…</Text>
    </View>
  ) : moreError ? (
    <Pressable onPress={fetchMore} accessibilityRole="button" style={styles.more}>
      <Text style={styles.note}>Could not load more. Tap to try again.</Text>
    </Pressable>
  ) : !loading && !hasMore && reorders.length > 0 ? (
    <Text style={[styles.note, styles.end]}>That's all.</Text>
  ) : null;

  return (
    <FlatList
      data={loading ? [] : reorders}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.navy} />
          </View>
        ) : error === null ? (
          <Text style={styles.empty}>
            {state === 'WAITING' ? 'No reorders waiting. 🎉' : 'No reorders here.'}
          </Text>
        ) : null
      }
      ListFooterComponent={footer}
      onEndReached={() => !moreError && fetchMore()}
      onEndReachedThreshold={0.5}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={7}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    />
  );
};

const ReorderCard = memo<{
  item: Reorder;
  operator: Operator;
  canMarkRan: boolean;
  onChange: (updated: Reorder, from: ReorderState) => void;
}>(({ item, operator, canMarkRan, onChange }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const look = STATE_STYLE[item.state];
  const several = item.qty > 1;
  const name = `${item.partNumber ?? ''} · ${item.jobNumber ?? ''}${several ? ` ×${item.qty}` : ''}`;

  const save = async (undo: boolean) => {
    setSaving(true);
    setError(null);
    const result = await markReorderRan(item.caseIds, operator.id, undo);
    setSaving(false);
    if (result.status === 'error') {
      setError(result.message);
      return;
    }
    const state: ReorderState = undo ? 'WAITING' : 'RAN';
    onChange(
      undo
        ? { ...item, state, ranQty: 0, ranAt: null, ranByName: null }
        : { ...item, state, ranQty: item.qty, ranAt: serverNow(), ranByName: result.ranByName ?? operator.name },
      item.state,
    );
  };

  const confirmRan = () =>
    Alert.alert('Mark as ran?', name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark ran', onPress: () => save(false) },
    ]);

  const confirmUndo = () =>
    Alert.alert('Undo ran?', `${name} goes back to Waiting.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Undo', style: 'destructive', onPress: () => save(true) },
    ]);

  const ran =
    item.ranAt || item.ranQty === item.qty
      ? when(item.ranAt, item.ranByName)
      : several && item.ranQty > 0
      ? `${item.ranQty} of ${item.qty} ran`
      : item.state === 'RAN'
      ? // Cleaning already has the new piece, nobody tapped Mark ran.
        'Already out'
      : 'Not yet';

  return (
    <Card>
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle}>
          {item.partNumber} <Text style={styles.cardJob}>· {item.jobNumber}</Text>
          {several && <Text style={styles.cardQty}>  ×{item.qty}</Text>}
        </Text>
        <View style={[styles.badge, { backgroundColor: look.bg }]}>
          <Text style={[styles.badgeText, { color: look.fg }]}>{look.label}</Text>
        </View>
      </View>
      {item.moldName !== '' && <Text style={styles.mold}>{item.moldName}</Text>}

      <Line label={several ? 'Defects' : 'Defect'} value={item.defect} />
      <Line label="Sent" value={when(item.issuedAt, item.issuedByName)} />
      <Line label="Metal Room" value={ran} />

      {canMarkRan && item.state === 'WAITING' && (
        <View style={styles.action}>
          <BigButton label="Mark ran" icon="checkmark-done" loading={saving} onPress={confirmRan} />
        </View>
      )}
      {canMarkRan && item.ranQty > 0 && (
        <Pressable
          onPress={confirmUndo}
          disabled={saving}
          accessibilityRole="button"
          hitSlop={8}
          style={({ pressed }) => [styles.undo, pressed && styles.undoPressed]}
        >
          {saving && item.ranQty === item.qty ? (
            <ActivityIndicator color={colors.navy} />
          ) : (
            <Icon name="arrow-undo-outline" size={18} color={colors.navy} />
          )}
          <Text style={styles.undoText}>Undo ran</Text>
        </Pressable>
      )}
      {error !== null && (
        <View style={styles.action}>
          <Notice icon="alert-circle-outline" text={error} />
        </View>
      )}
    </Card>
  );
});

const Line: React.FC<{ label: string; value: string | null }> = ({ label, value }) =>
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
    width: 96,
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
  action: {
    marginTop: 12,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  undoPressed: {
    opacity: 0.6,
  },
  undoText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default ReorderList;
