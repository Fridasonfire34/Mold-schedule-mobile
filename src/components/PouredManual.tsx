import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { BigButton, Notice } from './ui';
import { SpotTarget } from './Spotlight';
import PourForm from './PourForm';
import { Operator } from '../api/auth';
import {
  PourBoardUnit,
  PourMold,
  fetchPourMolds,
  fetchPourUnits,
  MarkManyResult,
  PourPanelAnswers,
  markPouredMany,
  undoPouredMany,
} from '../api/poured';
import { formatServerTime } from '../api/repairs';
import { cardShadow, colors } from '../theme';

// A second back link (to the molds, or the mold types), drawn by the screen on
// the right of its own back link.
export interface SubBack {
  label: string;
  onPress: () => void;
}

interface Props {
  operator: Operator;
  onSubBack?: (back: SubBack | null) => void;
}

// What the last MARK AS POURED did, for its notice and Undo.
interface LastMark {
  marked: string[];
  skipped: number;
}

// Mold types ([All Molds].[Mold Name]) in the order they're offered, with
// the name shown and their own color (carried to their molds and panels so
// you can tell where you are). Any other type goes after them, in gray.
interface TypeLook {
  type: string;
  label: string;
  icon: string;
  tint: string;
  soft: string;
}
const TYPES: TypeLook[] = [
  { type: "35s T&G", label: "35's & TG", icon: 'layers', tint: '#6A1B9A', soft: '#F3E5F5' },
  { type: 'Corners', label: 'Corners', icon: 'contract', tint: '#C07A1E', soft: '#FFF3E0' },
  { type: 'Floor-Ceiling', label: 'Floor-Ceiling', icon: 'grid', tint: '#00796B', soft: '#E0F2F1' },
  { type: 'Revent', label: 'Revent', icon: 'aperture', tint: '#C62828', soft: '#FDECEA' },
  { type: 'T Mold', label: 'T Mold', icon: 'git-branch', tint: '#1565C0', soft: '#E3F2FD' },
  { type: 'Walls', label: 'Walls', icon: 'business', tint: '#2E7D32', soft: '#E8F5E9' },
];
const typeLook = (type: string): TypeLook =>
  TYPES.find(t => t.type === type) ?? { type, label: type, icon: 'cube', tint: colors.muted, soft: colors.divider };
const typeLabel = (type: string) => typeLook(type).label;
const typeOrder = (type: string) => {
  const index = TYPES.findIndex(t => t.type === type);
  return index === -1 ? TYPES.length : index;
};

// Find the panel manually by hand (no label): first the mold type, then its molds
// (only types and molds with panels on the pour sheet), then the chosen
// mold's panels, each with a checkbox, and MARK AS POURED for the checked
// ones — each in the mold it's assigned to.
const PouredManual: React.FC<Props> = ({ operator, onSubBack }) => {
  const [type, setType] = useState<string | null>(null);
  const [mold, setMold] = useState<PourMold | null>(null);

  useEffect(() => {
    onSubBack?.(
      mold
        ? { label: 'Molds', onPress: () => setMold(null) }
        : type !== null
        ? { label: 'Mold types', onPress: () => setType(null) }
        : null,
    );
  }, [mold, type, onSubBack]);
  useEffect(() => () => onSubBack?.(null), [onSubBack]);

  if (mold) return <MoldUnits operator={operator} mold={mold} />;
  return <MoldList type={type} onPickType={setType} onPickMold={setMold} />;
};

interface TypeRow {
  type: string;
  molds: number;
  toPourUnits: number;
  pouredUnits: number;
}

// Without `type`: the mold types; with it, that type's molds.
const MoldList: React.FC<{
  type: string | null;
  onPickType: (type: string | null) => void;
  onPickMold: (mold: PourMold) => void;
}> = ({ type, onPickType, onPickMold }) => {
  const [molds, setMolds] = useState<PourMold[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const result = await fetchPourMolds();
    if (result.status === 'ok') {
      setMolds(result.molds);
      setError(null);
    } else {
      setError(result.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const types = useMemo<TypeRow[]>(() => {
    const byType = new Map<string, TypeRow>();
    for (const m of molds ?? []) {
      const row = byType.get(m.type) ?? { type: m.type, molds: 0, toPourUnits: 0, pouredUnits: 0 };
      row.molds += 1;
      row.toPourUnits += m.toPourUnits;
      row.pouredUnits += m.pouredUnits;
      byType.set(m.type, row);
    }
    return [...byType.values()].sort(
      (a, b) => typeOrder(a.type) - typeOrder(b.type) || a.type.localeCompare(b.type),
    );
  }, [molds]);
  const typeMolds = useMemo(() => (molds ?? []).filter(m => m.type === type), [molds, type]);

  const header = (
    <View style={styles.header}>
      <Text style={[styles.heading, type !== null && { color: typeLook(type).tint }]}>
        {type === null ? 'Select the mold' : typeLabel(type)}
      </Text>
      <Text style={styles.sub}>
        {type === null ? 'Only types with panels to pour or poured.' : 'Pick the mold.'}
      </Text>
      {error !== null && <Notice icon="cloud-offline-outline" text={error} />}
    </View>
  );

  const empty =
    molds === null && error === null ? (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.navy} />
      </View>
    ) : molds !== null ? (
      <Text style={styles.empty}>
        {type === null ? 'No panels on the pour sheet. 🎉' : 'No panels on the pour sheet for this type.'}
      </Text>
    ) : null;

  const common = {
    ListHeaderComponent: header,
    ListEmptyComponent: empty,
    contentContainerStyle: styles.list,
    showsVerticalScrollIndicator: false,
    refreshControl: <RefreshControl refreshing={refreshing} onRefresh={refresh} />,
  };

  if (type === null) {
    return (
      <FlatList
        {...common}
        data={types}
        keyExtractor={item => item.type}
        renderItem={({ item }) => (
          <ListRow
            look={typeLook(item.type)}
            icon={typeLook(item.type).icon}
            title={typeLabel(item.type)}
            hint={`${item.molds} ${item.molds === 1 ? 'mold' : 'molds'}`}
            toPour={item.toPourUnits}
            poured={item.pouredUnits}
            onPress={() => onPickType(item.type)}
          />
        )}
      />
    );
  }

  return (
    <FlatList
      {...common}
      data={typeMolds}
      keyExtractor={item => item.mold}
      renderItem={({ item }) => (
        <ListRow
          look={typeLook(item.type)}
          icon="cube"
          title={item.moldName}
          toPour={item.toPourUnits}
          poured={item.pouredUnits}
          onPress={() => onPickMold(item)}
        />
      )}
    />
  );
};

// Panels to pour (orange) and already poured (green), as small pills.
const CountPills: React.FC<{ toPour: number; poured: number }> = ({ toPour, poured }) => (
  <View style={styles.pills}>
    <View style={[styles.countPill, styles.toPourPill]}>
      <Text style={[styles.countPillText, styles.toPourText]}>{toPour} to pour</Text>
    </View>
    {poured > 0 && (
      <View style={[styles.countPill, styles.pouredPill]}>
        <Text style={[styles.countPillText, styles.pouredText]}>{poured} poured</Text>
      </View>
    )}
  </View>
);

const ListRow: React.FC<{
  look: TypeLook;
  icon: string;
  title: string;
  hint?: string;
  toPour: number;
  poured: number;
  onPress: () => void;
}> = ({ look, icon, title, hint, toPour, poured, onPress }) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => [styles.moldRow, pressed && styles.pressed]}
  >
    <View style={[styles.accent, { backgroundColor: look.tint }]} />
    <View style={[styles.moldIcon, { backgroundColor: look.soft }]}>
      <Icon name={icon} size={26} color={look.tint} />
    </View>
    <View style={styles.texts}>
      <Text style={[styles.moldName, { color: look.tint }]}>{title}</Text>
      {hint && <Text style={styles.sub}>{hint}</Text>}
      <CountPills toPour={toPour} poured={poured} />
    </View>
    <View style={[styles.chevron, { backgroundColor: look.tint }]}>
      <Icon name="chevron-forward" size={20} color={colors.surface} />
    </View>
  </Pressable>
);

type Tab = 'toPour' | 'poured';

const plural = (n: number) => `${n} ${n === 1 ? 'panel' : 'panels'}`;

// A mold's panels in two tabs: To pour (check them, MARK AS POURED) and
// Poured (marked by mistake: check them, PUT BACK ON POUR SHEET).
const MoldUnits: React.FC<{ operator: Operator; mold: PourMold }> = ({ operator, mold }) => {
  const [tab, setTab] = useState<Tab>('toPour');
  const [job, setJob] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [counts, setCounts] = useState({ toPour: mold.toPourUnits, poured: mold.pouredUnits });
  const [units, setUnits] = useState<PourBoardUnit[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  // What the last button did, in which tab, for its notice and Undo.
  const [last, setLast] = useState<(LastMark & { tab: Tab }) | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Mark as Poured's form, over the list.
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const poured = tab === 'poured';
  const look = typeLook(mold.type);

  const load = useCallback(async () => {
    const result = await fetchPourUnits(mold.mold, tab === 'poured');
    if (result.status === 'ok') {
      setUnits(result.units);
      setCounts(prev => ({ ...prev, [tab]: result.units.length }));
      // Keep only what's still on the list.
      setChecked(prev => new Set(result.units.filter(u => prev.has(u.idOk)).map(u => u.idOk)));
      setError(null);
    } else {
      setError(result.message);
    }
  }, [mold.mold, tab]);

  useEffect(() => {
    load();
  }, [load]);

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    setUnits(null);
    setChecked(new Set());
    setLast(null);
    setNotice(null);
    setTab(next);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const toggle = (idOk: string) =>
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(idOk)) next.delete(idOk);
      else next.add(idOk);
      return next;
    });

  // Long lists (100+ panels of a job): narrow them by job (chips), and by
  // job or part number (search). Select all only takes what's showing.
  const jobs = useMemo(() => {
    const byJob = new Map<string, number>();
    for (const u of units ?? []) byJob.set(u.jobNumber, (byJob.get(u.jobNumber) ?? 0) + 1);
    return [...byJob.entries()]
      .map(([jobNumber, n]) => ({ jobNumber, n }))
      .sort((a, b) => a.jobNumber.localeCompare(b.jobNumber, undefined, { numeric: true }));
  }, [units]);
  // A job that's no longer on the list (all of it marked) stops filtering.
  const activeJob = job !== null && jobs.some(j => j.jobNumber === job) ? job : null;
  const visible = useMemo(() => {
    const term = search.trim().toUpperCase();
    return (units ?? []).filter(
      u =>
        (activeJob === null || u.jobNumber === activeJob) &&
        (term === '' ||
          (u.partNumber ?? '').toUpperCase().includes(term) ||
          (u.jobNumber ?? '').toUpperCase().includes(term)),
    );
  }, [units, activeJob, search]);
  const filtered = visible.length !== (units?.length ?? 0);

  const all = visible.length > 0 && visible.every(u => checked.has(u.idOk));
  const toggleAll = () =>
    setChecked(prev => {
      const next = new Set(prev);
      for (const u of visible) {
        if (all) next.delete(u.idOk);
        else next.add(u.idOk);
      }
      return next;
    });

  // Keeps the tab counts in step: n units went to pour → poured, or back.
  const moved = (n: number, back: boolean) =>
    setCounts(prev =>
      back
        ? { toPour: prev.toPour + n, poured: Math.max(0, prev.poured - n) }
        : { toPour: Math.max(0, prev.toPour - n), poured: prev.poured + n },
    );

  const afterSave = async (result: MarkManyResult) => {
    if (result.status === 'error') {
      setNotice(result.message);
      return false;
    }
    moved(result.marked.length, poured);
    setLast({ marked: result.marked, skipped: result.skipped, tab });
    setChecked(new Set());
    await load();
    return true;
  };

  // Mark as Poured: after the form, with its answers.
  const markWithAnswers = async (answers: PourPanelAnswers[]) => {
    setSaving(true);
    setFormError(null);
    setNotice(null);
    const result = await markPouredMany(answers, operator.id);
    setSaving(false);
    if (result.status === 'error') {
      setFormError(result.message);
      return;
    }
    if (await afterSave(result)) setFormOpen(false);
  };

  // Put back on the pour sheet.
  const putBack = async () => {
    setSaving(true);
    setNotice(null);
    const result = await undoPouredMany([...checked], operator.id);
    setSaving(false);
    await afterSave(result);
  };

  const confirmSave = () => {
    if (!poured) {
      // The form asks everything before marking.
      setFormError(null);
      setFormOpen(true);
      return;
    }
    Alert.alert(
      'Put back on the pour sheet?',
      `${plural(checked.size)} from ${mold.moldName} will go back on the pour sheet, to be poured again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Put back', style: 'destructive', onPress: putBack },
      ],
    );
  };

  // Reverses the last Mark as Poured (a put back is redone by marking them
  // again, with the form).
  const undo = async () => {
    if (!last || last.tab !== 'toPour') return;
    setUndoing(true);
    setNotice(null);
    const result = await undoPouredMany(last.marked, operator.id);
    setUndoing(false);
    setLast(null);
    if (result.status === 'error') {
      setNotice(result.message);
    } else {
      moved(result.marked.length, true);
      if (result.skipped > 0) {
        setNotice(`${result.skipped} could not be undone (Cleaning may have scanned them).`);
      }
    }
    await load();
  };

  const header = (
    <View style={styles.header}>
      <Text style={[styles.heading, { color: look.tint }]}>
        {mold.moldName} <Text style={styles.headingType}>· {look.label}</Text>
      </Text>

      <View style={styles.tabs}>
        {(['toPour', 'poured'] as const).map(value => {
          const active = value === tab;
          return (
            <Pressable
              key={value}
              onPress={() => switchTab(value)}
              disabled={saving || undoing}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.tab, active && (value === 'toPour' ? styles.tabToPour : styles.tabPoured)]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {value === 'toPour' ? 'To pour' : 'Poured'} ({counts[value]})
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sub}>
        {poured
          ? 'Marked as poured by mistake? Check them and put them back on the pour sheet.'
          : 'Check the panels that came out of the mold.'}
      </Text>

      {last && (
        <View style={styles.lastBox}>
          <Notice
            icon={last.tab === 'toPour' ? 'checkmark-done-circle-outline' : 'arrow-undo-outline'}
            text={
              (last.tab === 'toPour'
                ? `${plural(last.marked.length)} off the pour sheet.`
                : `${plural(last.marked.length)} back on the pour sheet.`) +
              (last.skipped > 0
                ? last.tab === 'toPour'
                  ? ` ${last.skipped} were already off it.`
                  : ` ${last.skipped} could not (Cleaning already scanned them).`
                : '')
            }
          />
          {last.marked.length > 0 && last.tab === 'toPour' && (
            <Pressable
              onPress={undo}
              disabled={undoing}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.undo, pressed && styles.pressedText]}
            >
              {undoing ? (
                <ActivityIndicator color={colors.navy} />
              ) : (
                <Icon name="arrow-undo-outline" size={18} color={colors.navy} />
              )}
              <Text style={styles.backText}>Undo</Text>
            </Pressable>
          )}
        </View>
      )}
      {notice !== null && <Notice icon="alert-circle-outline" text={notice} />}
      {error !== null && <Notice icon="cloud-offline-outline" text={error} />}

      {units !== null && units.length > 0 && (
        <>
          {jobs.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.jobChips}
            >
              {[{ jobNumber: null as string | null, n: units.length }, ...jobs].map(item => {
                const active = item.jobNumber === activeJob;
                return (
                  <Pressable
                    key={item.jobNumber ?? 'all'}
                    onPress={() => setJob(item.jobNumber)}
                    style={[styles.jobChip, active && { backgroundColor: look.tint, borderColor: look.tint }]}
                  >
                    <Text style={[styles.jobChipText, active && styles.jobChipTextActive]}>
                      {item.jobNumber ?? 'All jobs'} ({item.n})
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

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

          {visible.length > 0 && (
            <Pressable
              onPress={toggleAll}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: all }}
              style={({ pressed }) => [styles.selectAll, pressed && styles.pressedText]}
            >
              <Icon name={all ? 'checkbox' : 'square-outline'} size={24} color={look.tint} />
              <Text style={styles.backText}>
                {all ? 'Clear all' : 'Select all'}
                {filtered ? ` (${visible.length} showing)` : ` (${visible.length})`}
              </Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );

  const details = (item: PourBoardUnit) =>
    [
      item.width ? `WIDTH: ${item.width}` : null,
      item.hgt ? `HGT: ${item.hgt}` : null,
    ]
      .filter(Boolean)
      .join('  ·  ');

  // "Poured Oct 15, 9:05 AM · Frida Gutierrez  ·  Ran in Mold 2 A&B"
  const pouredLine = (item: PourBoardUnit) =>
    [
      `Poured ${[formatServerTime(item.pouredAt ?? null), item.pouredByName].filter(Boolean).join(' · ')}`,
      item.pouredMoldName && item.pouredMoldName !== mold.moldName ? `Ran in ${item.pouredMoldName}` : null,
    ]
      .filter(Boolean)
      .join('  ·  ');

  // Mark as Poured's answers, when it was marked with the form:
  // "Operator AT · First · Set Up Y · Change N · 11:20 · Station 37"
  const yn = (value: boolean | null | undefined) => (value == null ? null : value ? 'Y' : 'N');
  const answersLine = (item: PourBoardUnit) =>
    item.operator
      ? [
          `Operator ${item.operator}`,
          item.shift,
          yn(item.setUp) && `Set Up ${yn(item.setUp)}`,
          yn(item.change) && `Change ${yn(item.change)}`,
          item.hour,
          item.station && `Station ${item.station}`,
        ]
          .filter(Boolean)
          .join(' · ')
      : null;

  if (formOpen) {
    return (
      <PourForm
        mold={mold}
        units={(units ?? []).filter(u => checked.has(u.idOk))}
        tint={look.tint}
        saving={saving}
        error={formError}
        onCancel={() => setFormOpen(false)}
        onSubmit={markWithAnswers}
      />
    );
  }

  return (
    <View style={styles.fill}>
      <FlatList
        style={styles.fill}
        data={visible}
        keyExtractor={item => item.idOk}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        renderItem={({ item }) => {
          const on = checked.has(item.idOk);
          return (
            <Pressable
              onPress={() => toggle(item.idOk)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              disabled={saving}
              style={({ pressed }) => [
                styles.unitRow,
                on && { borderColor: look.tint, backgroundColor: look.soft },
                pressed && styles.pressed,
              ]}
            >
              <Icon name={on ? 'checkbox' : 'square-outline'} size={30} color={look.tint} />
              <View style={styles.texts}>
                <Text style={styles.unitTitle}>
                  {item.partNumber} <Text style={styles.unitJob}>· {item.jobNumber}</Text>
                </Text>
                <Text style={styles.sub}>{details(item)}</Text>
                {poured && <Text style={styles.sub}>{pouredLine(item)}</Text>}
                {poured && answersLine(item) && <Text style={styles.answers}>{answersLine(item)}</Text>}
                {poured && !!item.comments && <Text style={styles.sub}>“{item.comments}”</Text>}
              </View>
              {item.reorder && (
                <View style={styles.pill}>
                  <Text style={styles.pillText}>Reorder</Text>
                </View>
              )}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          units === null && error === null ? (
            <View style={styles.loading}>
              <ActivityIndicator size="large" color={colors.navy} />
            </View>
          ) : units !== null ? (
            <Text style={styles.empty}>
              {filtered
                ? 'No panels match the filter.'
                : poured
                ? 'No panels of this mold are marked as poured.'
                : 'Every panel of this mold is off the pour sheet.'}
            </Text>
          ) : null
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      />
      {units !== null && units.length > 0 && (
        <SpotTarget id="poured.markMany" style={styles.footer}>
          {poured ? (
            <BigButton
              label={checked.size > 0 ? `PUT BACK ON POUR SHEET (${checked.size})` : 'PUT BACK ON POUR SHEET'}
              icon="arrow-undo"
              variant="outline"
              loading={saving}
              disabled={checked.size === 0 || undoing}
              onPress={confirmSave}
            />
          ) : (
            <BigButton
              label={checked.size > 0 ? `MARK AS POURED (${checked.size})` : 'MARK AS POURED'}
              icon="checkmark-done"
              variant="good"
              loading={saving}
              disabled={checked.size === 0 || undoing}
              onPress={confirmSave}
            />
          )}
        </SpotTarget>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  list: {
    gap: 10,
    paddingBottom: 12,
  },
  header: {
    gap: 8,
    marginBottom: 4,
  },
  heading: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.navy,
  },
  headingType: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.muted,
  },
  sub: {
    fontSize: 14,
    color: colors.muted,
  },
  answers: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  loading: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  empty: {
    textAlign: 'center',
    fontSize: 15,
    color: colors.muted,
    paddingVertical: 24,
  },
  pressed: {
    opacity: 0.8,
  },
  pressedText: {
    opacity: 0.6,
  },
  moldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    paddingLeft: 22,
    overflow: 'hidden',
    ...cardShadow,
  },
  // Color strip down the row's left edge (the mold type's color).
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
  },
  chevron: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  countPillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  toPourPill: {
    backgroundColor: colors.orangeSoft,
  },
  toPourText: {
    color: colors.orange,
  },
  pouredPill: {
    backgroundColor: '#E8F5E9',
  },
  pouredText: {
    color: '#2E7D32',
  },
  moldIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  moldName: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.navy,
  },
  backText: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.navy,
  },
  tabs: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabToPour: {
    backgroundColor: colors.orange,
    borderColor: colors.orange,
  },
  tabPoured: {
    backgroundColor: '#2E7D32',
    borderColor: '#2E7D32',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  tabTextActive: {
    color: colors.surface,
  },
  jobChips: {
    gap: 8,
    paddingVertical: 2,
  },
  jobChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  jobChipText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  jobChipTextActive: {
    color: colors.surface,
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
    height: 48,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    color: colors.text,
  },
  selectAll: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingVertical: 6,
  },
  lastBox: {
    gap: 6,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 4,
  },
  unitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  unitTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.navy,
  },
  unitJob: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FDECEA',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.danger,
  },
  footer: {
    paddingTop: 10,
  },
});

export default PouredManual;
