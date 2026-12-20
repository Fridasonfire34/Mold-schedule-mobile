import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import ScanFrame, { ScannedCode } from './ScanFrame';
import PanelInfo from './PanelInfo';
import MoldPicker, { PickedMold } from './MoldPicker';
import { BigButton, Card, Divider, Notice, Row } from './ui';
import { Operator } from '../api/auth';
import {
  PourLookupResult,
  PourSaveResult,
  UndoPourResult,
  lookupPour,
  markPoured,
  undoPoured,
} from '../api/poured';
import { PanelLabel, parsePanelLabel } from '../labels';
import { SpotTarget, useTourChapter, useTourScroll } from './Spotlight';
import { colors } from '../theme';

interface Props {
  operator: Operator;
  // Back to the menu.
  onExit: () => void;
}

// Mold users: scan a panel once it came out of its mold and pick the mold it
// ran in. That takes it off the pour sheet (POURED) so it isn't made again,
// without completing it: Cleaning still scans it as usual. Stays signed in,
// one panel after another.
const PouredScanner: React.FC<Props> = ({ operator, onExit }) => {
  const [scan, setScan] = useState<ScannedCode | null>(null);
  const [label, setLabel] = useState<PanelLabel | null>(null);
  // undefined while the lookup is running (or for codes that aren't labels).
  const [lookup, setLookup] = useState<PourLookupResult | undefined>(undefined);
  const [mold, setMold] = useState<PickedMold | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<PourSaveResult | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undone, setUndone] = useState<UndoPourResult | null>(null);
  // Saved and not undone.
  const marked = saved?.status === 'saved' && undone?.status !== 'undone' ? saved : null;
  const done = !!marked;

  useTourChapter('poured.scan', !scan);
  useTourChapter('poured.mark', lookup?.status === 'found' && !saved);
  const tourScroll = useTourScroll();

  const handleScan = async (code: ScannedCode) => {
    const parsed = parsePanelLabel(code.value);
    setScan(code);
    setLabel(parsed);
    setLookup(undefined);
    setMold(null);
    setSaved(null);
    setUndone(null);
    if (!parsed) return;
    const found = await lookupPour(parsed);
    setLookup(found);
    if (found.status === 'found') setMold({ code: found.unit.mold, name: found.unit.moldName });
  };

  const scanNext = () => {
    setScan(null);
    setLabel(null);
    setLookup(undefined);
    setMold(null);
    setSaved(null);
    setUndone(null);
  };

  const save = async () => {
    if (!label || !mold) return;
    setSaving(true);
    setSaved(await markPoured(label, operator.id, mold.code));
    setSaving(false);
  };

  const undo = async () => {
    if (saved?.status !== 'saved') return;
    setUndoing(true);
    setUndone(await undoPoured(saved.unit.idOk, operator.id));
    setUndoing(false);
  };

  if (!scan) {
    return (
      <SpotTarget id="poured.camera" style={styles.camera}>
        <ScanFrame hint="Point at the label of the panel that came out of the mold" onScan={handleScan} />
      </SpotTarget>
    );
  }

  const renderLookup = () => {
    if (!label) return null;
    if (!lookup) {
      return (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.navy} />
          <Text style={styles.loadingText}>Looking up the panel…</Text>
        </View>
      );
    }
    switch (lookup.status) {
      case 'found':
        return (
          <Row
            label="On the pour sheet"
            value={`${marked ? marked.toPourUnits : lookup.toPourUnits} of ${lookup.assignedUnits}`}
          />
        );
      case 'not_found':
        return (
          <Notice
            icon="help-circle-outline"
            text="This panel isn't in Mold Schedule. Check the job number on the label."
          />
        );
      case 'not_assigned':
        return <Notice icon="alert-circle-outline" text="This panel isn't assigned to a mold yet." />;
      case 'none_to_pour':
        return (
          <Notice
            icon="checkmark-circle-outline"
            tone="warn"
            text={
              lookup.pouredUnits > 0
                ? `This panel is already off the pour sheet (${lookup.pouredUnits} poured, waiting on Cleaning; ${lookup.completeUnits} of ${lookup.assignedUnits} complete).`
                : `This panel is already off the pour sheet (${lookup.completeUnits} of ${lookup.assignedUnits} complete).`
            }
          />
        );
      case 'error':
        return <Notice icon="cloud-offline-outline" text={lookup.message} />;
    }
  };

  const unit = lookup?.status === 'found' || lookup?.status === 'none_to_pour' ? lookup.unit : null;
  const canMark = lookup?.status === 'found' && !!mold && !done;

  return (
    <ScrollView {...tourScroll} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Card>
        {done ? (
          <View style={styles.top}>
            <View style={[styles.iconCircle, styles.iconDone]}>
              <Icon name="checkmark-done-circle" size={30} color={colors.navy} />
            </View>
            <View style={styles.texts}>
              <Text style={styles.doneTitle}>Off the pour sheet</Text>
              <Text style={styles.small}>Ran in {marked?.moldName} · Cleaning can scan it now</Text>
            </View>
          </View>
        ) : (
          <View style={styles.top}>
            <View style={[styles.iconCircle, !label && styles.iconWarn]}>
              <Icon
                name={label ? 'barcode-outline' : 'alert-circle-outline'}
                size={24}
                color={label ? colors.navy : colors.danger}
              />
            </View>
            <View style={styles.texts}>
              <Text style={styles.small}>Label read</Text>
              <Text style={styles.raw} selectable>
                {scan.value}
              </Text>
            </View>
          </View>
        )}

        <Divider />

        {label ? (
          <>
            <PanelInfo
              jobNumber={label.jobNumber}
              panel={label.panel}
              hgt={unit?.hgt}
              width={unit?.width}
              moldName={unit?.moldName}
            />
            <Divider />
            {renderLookup()}
          </>
        ) : (
          <Text style={styles.warn}>This is not a panel label. Scan the code on the panel's label.</Text>
        )}
      </Card>

      {lookup?.status === 'found' && lookup.unit.reorder && !done && (
        <Notice icon="refresh-circle-outline" tone="warn" text="New piece of a panel that was sent to reorder." />
      )}

      {canMark && lookup?.status === 'found' && mold && (
        <SpotTarget id="poured.mold">
          <MoldPicker
            label="Ran in"
            value={mold}
            assignedCode={lookup.unit.mold}
            onChange={setMold}
            disabled={saving}
          />
        </SpotTarget>
      )}

      {saved?.status === 'error' && <Notice icon="alert-circle-outline" text={saved.message} />}
      {undone?.status === 'error' && <Notice icon="alert-circle-outline" text={undone.message} />}
      {undone?.status === 'undone' && (
        <Notice icon="arrow-undo-outline" tone="warn" text="Undone: the panel is back on the pour sheet." />
      )}

      {canMark && (
        <SpotTarget id="poured.save">
          <BigButton label="Remove from pour sheet" icon="checkmark-done" loading={saving} onPress={save} />
        </SpotTarget>
      )}

      <View style={styles.actions}>
        <BigButton
          label="Scan next panel"
          icon="scan-outline"
          variant={canMark ? 'outline' : 'primary'}
          disabled={saving || undoing}
          onPress={scanNext}
        />
        {done && (
          <BigButton label="Undo" icon="arrow-undo-outline" variant="outline" loading={undoing} onPress={undo} />
        )}
        {(done || undone?.status === 'undone') && (
          <BigButton label="Back to menu" icon="home-outline" variant="outline" disabled={undoing} onPress={onExit} />
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  camera: {
    flex: 1,
  },
  scroll: {
    gap: 14,
    paddingBottom: 12,
  },
  actions: {
    gap: 12,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWarn: {
    backgroundColor: '#FDECEA',
  },
  iconDone: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  texts: {
    flex: 1,
  },
  small: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
  },
  raw: {
    marginTop: 2,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  doneTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.navy,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 15,
    color: colors.muted,
  },
  warn: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.danger,
  },
});

export default PouredScanner;
