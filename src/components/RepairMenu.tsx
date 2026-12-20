import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { RepairCaseStatus, fetchRepairLog } from '../api/repairs';
import { ReorderState, fetchReorders } from '../api/reorders';
import { useSpotTarget } from './Spotlight';
import { cardShadow, colors, fonts } from '../theme';

export type RepairMode =
  | 'scan'
  | 'log'
  | 'reorders'
  | 'jobs'
  | 'poured'
  | 'pouredScan'
  | 'pouredManual'
  | 'scanChoice'
  | 'clean';

interface Props {
  operatorName: string;
  // Mold users: their scan can only send a panel to reorder.
  reorderOnly?: boolean;
  // Mold users: a slim tile for the Reorders list (what they sent, and
  // whether Metal Room ran it).
  canSeeReorders?: boolean;
  // Mold users: a tile to review jobs (their panels, and what waits for Cleaning).
  canReviewJobs?: boolean;
  // Mold Room users (builds with Poured, features.ts): take panels off the
  // pour sheet once they come out of the mold.
  canMarkPoured?: boolean;
  onPick: (mode: RepairMode) => void;
}

type Counts = Partial<Record<RepairCaseStatus, number>>;
type ReorderCounts = Partial<Record<ReorderState, number>>;

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12
    ? 'Good morning'
    : hour < 19
    ? 'Good afternoon'
    : 'Good evening';
};

// What the Repairs operator sees after entering their code: a greeting, how
// many panels are waiting on Repairs, and two big tiles — scan a panel, or
// the log.
const RepairMenu: React.FC<Props> = ({
  operatorName,
  reorderOnly = false,
  canSeeReorders = false,
  canReviewJobs = false,
  canMarkPoured = false,
  onPick,
}) => {
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loadingCounts, setLoadingCounts] = useState(true);
  const [reorderCounts, setReorderCounts] = useState<ReorderCounts | null>(null);
  const scanTarget = useSpotTarget('repairs.scanTile');
  const logTarget = useSpotTarget('repairs.logTile');
  const reordersTarget = useSpotTarget('repairs.reordersTile');
  const pouredTarget = useSpotTarget('repairs.pouredTile');
  const jobsTarget = useSpotTarget('repairs.jobsTile');
  // Three tiles share the screen (Mold users, with Reorders): icon beside the
  // title instead of above it.
  const compact = canSeeReorders;
  const head = compact ? styles.tileHeadRow : styles.tileHead;

  useEffect(() => {
    // Only the counts are needed, so ask for the smallest page.
    fetchRepairLog({}, { limit: 1 }).then(result => {
      if (result.status === 'ok') setCounts(result.counts ?? {});
      setLoadingCounts(false);
    });
  }, []);

  useEffect(() => {
    if (!canSeeReorders) return;
    fetchReorders({}, { limit: 1 }).then(result => {
      if (result.status === 'ok') setReorderCounts(result.counts ?? {});
    });
  }, [canSeeReorders]);

  const inRepair = counts?.['IN REPAIR'] ?? 0;
  const firstName = operatorName.split(/\s+/)[0];

  const hello = (
    <View>
      <Text style={styles.hello}>
        {greeting()}, {firstName}
      </Text>
      <Text style={styles.sub}>
        {counts === null
          ? 'What are we doing today?'
          : inRepair === 0
          ? 'No panels waiting on Repairs. 🎉'
          : `${inRepair} ${
              inRepair === 1 ? 'panel is' : 'panels are'
            } waiting on Repairs.`}
      </Text>
    </View>
  );

  // Mold Room with Poured: five options don't fit as big tiles, so each is
  // one row of the same height (icon, title, one line, arrow), spread over
  // the screen.
  if (canMarkPoured) {
    const n = (value: number | undefined) => (loadingCounts ? '–' : value ?? 0);
    return (
      <View style={styles.menu}>
        {hello}
        <View style={styles.rows}>
          <RowTile
            tileRef={pouredTarget}
            icon="cube"
            tint={colors.navy}
            soft={colors.navySoft}
            title="Pour panels"
            hint="Take panels off the pour sheet"
            onPress={() => onPick('poured')}
          />
          <RowTile
            tileRef={scanTarget}
            icon="scan"
            tint={colors.navy}
            soft={colors.surface}
            title="Scan a panel"
            hint={reorderOnly ? 'Clean it, or send it to reorder' : 'Repaired, or send it to reorder'}
            primary
            onPress={() => onPick('scan')}
          />
          {canSeeReorders && (
            <RowTile
              tileRef={reordersTarget}
              icon="refresh-circle"
              tint={colors.danger}
              soft="#FDECEA"
              title="Reorders"
              hint={
                reorderCounts === null
                  ? 'Sent, and ran by Metal Room'
                  : `${reorderCounts.WAITING ?? 0} waiting · ${reorderCounts.RAN ?? 0} ran`
              }
              onPress={() => onPick('reorders')}
            />
          )}
          {canReviewJobs && (
            <RowTile
              tileRef={jobsTarget}
              icon="search"
              tint={colors.navy}
              soft={colors.navySoft}
              title="Review jobs"
              hint="A job's panels, or what waits for Cleaning"
              onPress={() => onPick('jobs')}
            />
          )}
          <RowTile
            tileRef={logTarget}
            icon="time"
            tint={colors.orange}
            soft={colors.orangeSoft}
            title="Repair & reorder log"
            hint={`${n(counts?.['IN REPAIR'])} in repair · ${n(counts?.REPAIRED)} repaired · ${n(counts?.REORDER)} reorder`}
            onPress={() => onPick('log')}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.menu}>
      {hello}

      <View style={styles.tiles}>
        {/* Main action: solid navy. */}
        <Pressable
          ref={scanTarget}
          onPress={() => onPick('scan')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.tile,
            compact && styles.tileCompact,
            styles.tileScan,
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.blob, styles.blobBig]} />
          <View style={[styles.blob, styles.blobSmall]} />

          <View style={head}>
            <View style={[styles.iconRing, compact && styles.iconRingCompact, styles.iconRingScan]}>
              <Icon name="scan" size={compact ? 34 : 40} color={colors.navy} />
            </View>
            <View style={styles.tileTexts}>
              <Text style={[styles.tileTitle, styles.onNavy]}>Scan a panel</Text>
              <Text style={[styles.tileHint, styles.onNavySoft]}>
                {reorderOnly
                  ? 'Clean it, or send it to reorder'
                  : 'Repaired, or send it to reorder'}
              </Text>
            </View>
          </View>
          <View style={styles.tileFooter}>
            <View style={styles.pills}>
              <View style={[styles.pill, styles.pillGood]}>
                <Icon name={reorderOnly ? 'sparkles' : 'checkmark-done'} size={14} color="#1B5E20" />
                <Text style={[styles.pillText, styles.pillGoodText]}>
                  {reorderOnly ? 'Clean' : 'Repaired'}
                </Text>
              </View>
              <View style={[styles.pill, styles.pillReorder]}>
                <Icon name="refresh" size={14} color={colors.danger} />
                <Text style={[styles.pillText, styles.pillReorderText]}>
                  Reorder
                </Text>
              </View>
            </View>
            <View style={styles.arrowScan}>
              <Icon name="arrow-forward" size={22} color={colors.surface} />
            </View>
          </View>
        </Pressable>

        {/* Mold users: what they sent to reorder, and whether Metal Room
            ran it. */}
        {canSeeReorders && (
          <Pressable
            ref={reordersTarget}
            onPress={() => onPick('reorders')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, styles.tileCompact, styles.tileLog, pressed && styles.pressed]}
          >
            <View style={[styles.accent, styles.accentDanger]} />

            <View style={head}>
              <View style={[styles.iconRing, styles.iconRingCompact, styles.iconRingReorders]}>
                <Icon name="refresh-circle" size={34} color={colors.danger} />
              </View>
              <View style={styles.tileTexts}>
                <Text style={[styles.tileTitle, { color: colors.navy }]}>Reorders</Text>
                <Text style={styles.tileHint}>Sent, and ran by Metal Room</Text>
              </View>
            </View>
            <View style={styles.tileFooter}>
              <View style={styles.stats}>
                <Stat
                  n={reorderCounts?.WAITING}
                  loading={reorderCounts === null}
                  label="Waiting"
                  color={colors.orange}
                />
                <Stat n={reorderCounts?.RAN} loading={reorderCounts === null} label="Ran" color="#2E7D32" />
              </View>
              <View style={styles.arrowLog}>
                <Icon name="arrow-forward" size={22} color={colors.surface} />
              </View>
            </View>
          </Pressable>
        )}

        {/* Mold users: review jobs — a job's panels and what is left, or the
            panels waiting for Cleaning. */}
        {canReviewJobs && (
          <Pressable
            onPress={() => onPick('jobs')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tile, styles.tileCompact, styles.tileLog, pressed && styles.pressed]}
          >
            <View style={[styles.accent, styles.accentNavy]} />

            <View style={head}>
              <View style={[styles.iconRing, styles.iconRingCompact, styles.iconRingJobs]}>
                <Icon name="search" size={34} color={colors.navy} />
              </View>
              <View style={styles.tileTexts}>
                <Text style={[styles.tileTitle, { color: colors.navy }]}>Review jobs</Text>
                <Text style={styles.tileHint}>A job's panels, or what waits for Cleaning</Text>
              </View>
            </View>
            <View style={styles.tileFooter}>
              <View />
              <View style={styles.arrowLog}>
                <Icon name="arrow-forward" size={22} color={colors.surface} />
              </View>
            </View>
          </Pressable>
        )}

        {/* Secondary: white with an orange accent. */}
        <Pressable
          ref={logTarget}
          onPress={() => onPick('log')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.tile,
            compact && styles.tileCompact,
            styles.tileLog,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.accent} />

          <View style={head}>
            <View style={[styles.iconRing, compact && styles.iconRingCompact, styles.iconRingLog]}>
              <Icon name="time" size={compact ? 34 : 38} color={colors.orange} />
            </View>
            <View style={styles.tileTexts}>
              <Text style={[styles.tileTitle, { color: colors.navy }]}>
                Repair & reorder log
              </Text>
              <Text style={styles.tileHint}>
                Every panel that went to Repairs
              </Text>
            </View>
          </View>
          <View style={styles.tileFooter}>
            <View style={styles.stats}>
              <Stat
                n={counts?.['IN REPAIR']}
                loading={loadingCounts}
                label="In repair"
                color={colors.orange}
              />
              <Stat
                n={counts?.REPAIRED}
                loading={loadingCounts}
                label="Repaired"
                color="#2E7D32"
              />
              <Stat
                n={counts?.REORDER}
                loading={loadingCounts}
                label="Reorder"
                color={colors.danger}
              />
            </View>
            <View style={styles.arrowLog}>
              <Icon name="arrow-forward" size={22} color={colors.surface} />
            </View>
          </View>
        </Pressable>
      </View>
    </View>
  );
};

const RowTile: React.FC<{
  tileRef: (node: View | null) => void;
  icon: string;
  tint: string;
  soft: string;
  title: string;
  hint: string;
  primary?: boolean;
  onPress: () => void;
}> = ({ tileRef, icon, tint, soft, title, hint, primary = false, onPress }) => (
  <Pressable
    ref={tileRef}
    onPress={onPress}
    accessibilityRole="button"
    style={({ pressed }) => [styles.row, primary ? styles.tileScan : styles.tileLog, pressed && styles.pressed]}
  >
    {!primary && <View style={[styles.accent, { backgroundColor: tint }]} />}
    <View style={[styles.rowIcon, { backgroundColor: soft }]}>
      <Icon name={icon} size={30} color={tint} />
    </View>
    <View style={styles.tileTexts}>
      <Text style={[styles.rowTitle, primary ? styles.onNavy : { color: colors.navy }]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.rowHint, primary && styles.onNavySoft]} numberOfLines={2}>
        {hint}
      </Text>
    </View>
    <View style={primary ? styles.arrowScan : styles.arrowLog}>
      <Icon name="arrow-forward" size={22} color={colors.surface} />
    </View>
  </Pressable>
);

const Stat: React.FC<{
  n: number | undefined;
  loading: boolean;
  label: string;
  color: string;
}> = ({ n, loading, label, color }) => (
  <View style={styles.stat}>
    {loading ? (
      <ActivityIndicator color={color} style={styles.statSpinner} />
    ) : (
      <Text style={[styles.statNumber, { color }]}>{n ?? '–'}</Text>
    )}
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  menu: {
    flex: 1,
    gap: 22,
    paddingTop: 6,
  },
  hello: {
    fontFamily: fonts.title,
    fontSize: 29,
    color: colors.navy,
  },
  sub: {
    marginTop: 6,
    fontSize: 17,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  tiles: {
    flex: 1,
    gap: 18,
  },
  tile: {
    flex: 1,
    minHeight: 220,
    borderRadius: 24,
    padding: 24,
    gap: 18,
    overflow: 'hidden',
    ...cardShadow,
    elevation: 6,
  },
  tileScan: {
    backgroundColor: colors.navy,
  },
  tileLog: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.92,
  },
  // Decorative circles on the navy tile.
  blob: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  blobBig: {
    width: 220,
    height: 220,
    top: -70,
    right: -60,
  },
  blobSmall: {
    width: 120,
    height: 120,
    bottom: -40,
    right: 90,
    backgroundColor: 'rgba(192,122,30,0.18)',
  },
  // Orange strip down the log tile's left edge.
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
    backgroundColor: colors.orange,
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconRingScan: {
    backgroundColor: colors.surface,
  },
  iconRingLog: {
    backgroundColor: colors.orangeSoft,
  },
  // Three tiles (administrators): each takes a third of the space.
  tileCompact: {
    minHeight: 110,
    padding: 20,
    paddingLeft: 24,
    gap: 12,
    justifyContent: 'space-between',
  },
  // Icon above the texts (two tiles) or beside them (three).
  tileHead: {
    flex: 1,
    gap: 18,
  },
  tileHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  iconRingCompact: {
    width: 60,
    height: 60,
    borderRadius: 18,
  },
  accentNavy: {
    backgroundColor: colors.navy,
  },
  accentDanger: {
    backgroundColor: colors.danger,
  },
  iconRingReorders: {
    backgroundColor: '#FDECEA',
  },
  iconRingJobs: {
    backgroundColor: colors.navySoft,
  },
  // Rows of the same height, spread over the screen (Mold Room with Poured).
  rows: {
    flex: 1,
    gap: 12,
    justifyContent: 'space-evenly',
  },
  row: {
    flex: 1,
    maxHeight: 130,
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 18,
    paddingLeft: 22,
    overflow: 'hidden',
    ...cardShadow,
    elevation: 5,
  },
  rowIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 21,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  rowHint: {
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  tileTexts: {
    flex: 1,
    gap: 6,
  },
  tileTitle: {
    fontSize: 25,
    letterSpacing: 0.2,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  tileHint: {
    fontSize: 16,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  onNavy: {
    color: colors.surface,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  onNavySoft: {
    color: 'rgba(255,255,255,0.75)',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  pillGood: {
    backgroundColor: '#E8F5E9',
  },
  pillReorder: {
    backgroundColor: '#FDECEA',
  },
  pillGoodText: {
    color: '#1B5E20',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pillReorderText: {
    color: colors.danger,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pillText: {
    fontSize: 14,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  arrowScan: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowLog: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: {
    flexDirection: 'row',
    gap: 20,
    flexShrink: 1,
  },
  stat: {
    alignItems: 'flex-start',
  },
  statNumber: {
    fontSize: 27,
    fontFamily: fonts.thin,
    fontWeight: '100',
  },
  // Same height as the number so the tile doesn't jump when it loads.
  statSpinner: {
    height: 34,
  },
  statLabel: {
    fontSize: 13,
    color: colors.muted,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default RepairMenu;
