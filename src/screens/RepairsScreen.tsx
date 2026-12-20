import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Ionicons';

import ProcessLayout from '../components/ProcessLayout';
import RepairLog from '../components/RepairLog';
import RepairMenu, { RepairMode } from '../components/RepairMenu';
import RepairScanner from '../components/RepairScanner';
import ReorderList from '../components/ReorderList';
import ReviewJobs from '../components/ReviewJobs';
import PouredScanner from '../components/PouredScanner';
import PouredChoice from '../components/PouredChoice';
import PouredManual, { SubBack } from '../components/PouredManual';
import ScanChoice from '../components/ScanChoice';
import PanelScanner from '../components/PanelScanner';
import { BarButton } from '../components/LogoutButton';
import { RootStackParamList } from '../navigation/types';
import { colors, fonts } from '../theme';
import { POURED_ENABLED } from '../features';

type Props = NativeStackScreenProps<RootStackParamList, 'Repairs'>;

const TITLE: Record<RepairMode, string> = {
  scan: 'Repairs · Scan',
  log: 'Repairs · Log',
  reorders: 'Mold · Reorders',
  jobs: 'Review jobs',
  poured: 'Mold · Pour panels',
  pouredScan: 'Poured · Scan',
  pouredManual: 'Poured · Mark',
  scanChoice: 'Mold · Scan a panel',
  clean: 'Mold · Clean',
};

// Repairs / Reorders: a menu first — scan a panel Cleaning marked defective
// once it's been repaired (completes it) or found it can't be (reorder), or
// look through the log of everything that went to Repairs.
// Mold users (REORDERS) get the same menu, but their scan can only send a
// panel to reorder.
// Mold users also see the Reorders list: what they sent and whether Metal
// Room already ran it (only Metal Room marks it; administrators open it from
// Home). And Review jobs: a job's panels and what is left, or the panels
// waiting for Cleaning.
// Mold users also get Pour panels (builds with POURED_ENABLED): take a
// panel off the pour sheet once it came out of the mold, without completing
// it — scanning its label, or checking it on its mold's list. Only Mold Room:
// not administrators.
// Mold users' Scan a panel asks first: Clean a panel (Cleaning's own
// inspection, same steps and labels) or Reorder a panel.
const RepairsScreen: React.FC<Props> = ({ route }) => {
  const { operator } = route.params;
  const reorderOnly = operator.process === 'REORDERS';
  const canMarkPoured = POURED_ENABLED && reorderOnly;
  const [mode, setMode] = useState<RepairMode | null>(null);
  // The menu's title: Panel Tracking for administrators and Mold users (as on
  // Home); Repairs for the Repairs department.
  const menuTitle = operator.process === 'ADMIN' || reorderOnly ? 'Panel Tracking' : 'Repairs';
  // Back from Scan / Mark goes to the Pour panels choice, not the menu.
  const inPoured = mode === 'pouredScan' || mode === 'pouredManual';
  // Inside Find the panel manually: its own back link (Molds / Mold types), on the
  // right of this one.
  const [subBack, setSubBack] = useState<SubBack | null>(null);
  // Back from Clean / Reorder (Mold users) goes to the Scan a panel choice.
  const inScan = reorderOnly && (mode === 'clean' || mode === 'scan');
  // Clean a panel: Cleaning's Reprint label, in the top bar.
  const [canReprint, setCanReprint] = useState(false);
  const [reprintOpen, setReprintOpen] = useState(false);
  // Mold users' Scan a panel opens the Clean / Reorder choice first.
  const pick = (picked: RepairMode) =>
    setMode(picked === 'scan' && reorderOnly ? 'scanChoice' : picked);
  const backTo: RepairMode | null = inPoured ? 'poured' : inScan ? 'scanChoice' : null;
  const backLabel = inPoured ? 'Pour panels' : inScan ? 'Scan a panel' : 'Menu';

  return (
    <ProcessLayout
      title={mode === 'scan' && reorderOnly ? 'Mold · Reorder' : mode ? TITLE[mode] : menuTitle}
      operator={operator}
      barCenter={
        mode === 'clean' &&
        canReprint && (
          <BarButton icon="print-outline" label="Reprint label" highlight onPress={() => setReprintOpen(true)} />
        )
      }
      tour={
        mode === 'poured'
          ? 'poured.choice'
          : mode === 'scanChoice'
          ? 'scan.choice'
          : mode
          ? undefined
          : reorderOnly
          ? 'reorders.menu'
          : 'repairs.menu'
      }
    >
      {mode && (
        <View style={styles.backRow}>
          <Pressable
            onPress={() => setMode(backTo)}
            accessibilityRole="button"
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Icon name="chevron-back" size={22} color={colors.navy} />
            <Text style={styles.backText}>{backLabel}</Text>
          </Pressable>
          {mode === 'pouredManual' && subBack && (
            <Pressable
              onPress={subBack.onPress}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            >
              <Text style={styles.backText}>{subBack.label}</Text>
              <Icon name="chevron-forward" size={22} color={colors.navy} />
            </Pressable>
          )}
        </View>
      )}
      {mode === null && (
        <RepairMenu
          operatorName={operator.name}
          reorderOnly={reorderOnly}
          canSeeReorders={reorderOnly}
          canReviewJobs={reorderOnly}
          canMarkPoured={canMarkPoured}
          onPick={pick}
        />
      )}
      {mode === 'scan' && (
        <RepairScanner
          operator={operator}
          reorderOnly={reorderOnly}
          onExit={() => setMode(reorderOnly ? 'scanChoice' : null)}
        />
      )}
      {mode === 'scanChoice' && <ScanChoice onPick={setMode} />}
      {mode === 'clean' && (
        <PanelScanner
          operator={operator}
          inspect
          onCanReprint={setCanReprint}
          reprintOpen={reprintOpen}
          onCloseReprint={() => setReprintOpen(false)}
        />
      )}
      {mode === 'log' && <RepairLog />}
      {mode === 'reorders' && <ReorderList operator={operator} />}
      {mode === 'jobs' && <ReviewJobs operator={operator} />}
      {mode === 'poured' && <PouredChoice onPick={setMode} />}
      {mode === 'pouredScan' && <PouredScanner operator={operator} onExit={() => setMode('poured')} />}
      {mode === 'pouredManual' && <PouredManual operator={operator} onSubBack={setSubBack} />}
    </ProcessLayout>
  );
};

const styles = StyleSheet.create({
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    // Back on the left; inside Find the panel manually, its own on the right.
    justifyContent: 'space-between',
    marginBottom: -6,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  pressed: {
    opacity: 0.6,
  },
  backText: {
    fontSize: 18,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});

export default RepairsScreen;
