import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { ScannedCode } from './ScanFrame';
import PanelInfo from './PanelInfo';
import { BigButton, Card, Divider, Notice, Row } from './ui';
import { LookupResult } from '../api/panels';
import { PanelLabel } from '../labels';
import { colors, fonts } from '../theme';

interface Props {
  scan: ScannedCode;
  // The Job Number and Panel in use: read from the label, or typed in Edit.
  label: PanelLabel | null;
  // undefined while the lookup is running.
  lookup: LookupResult | undefined;
  // Looks the panel up again with the corrected Job Number and Panel.
  onEdit: (label: PanelLabel) => void;
  editDisabled?: boolean;
}

// What the camera read from the label (split into Job Number and Panel) and
// the panel unit it matches in Mold Schedule. Edit fixes a label read (or
// printed) wrong by typing the Job Number and Panel.
const LastScanCard: React.FC<Props> = ({ scan, label, lookup, onEdit, editDisabled }) => {
  const found = lookup?.status === 'found' ? lookup.panel : null;
  const [editing, setEditing] = useState(false);
  const [jobNumber, setJobNumber] = useState('');
  const [panel, setPanel] = useState('');
  const typedJob = jobNumber.trim().toUpperCase();
  const typedPanel = panel.trim().toUpperCase();

  const startEdit = () => {
    setJobNumber(label?.jobNumber ?? '');
    setPanel(label?.panel ?? '');
    setEditing(true);
  };

  const applyEdit = () => {
    if (!typedJob || !typedPanel) return;
    setEditing(false);
    onEdit({ jobNumber: typedJob, panel: typedPanel });
  };

  const renderEdit = () => (
    <View style={styles.editForm}>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Job Number</Text>
        <TextInput
          style={styles.input}
          value={jobNumber}
          onChangeText={setJobNumber}
          maxLength={50}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="126-0361-TB"
          placeholderTextColor={colors.faint}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.fieldLabel}>Panel</Text>
        <TextInput
          style={styles.input}
          value={panel}
          onChangeText={setPanel}
          maxLength={20}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="C01"
          placeholderTextColor={colors.faint}
          returnKeyType="search"
          onSubmitEditing={applyEdit}
        />
      </View>
      <View style={styles.editActions}>
        <View style={styles.editCol}>
          <BigButton label="Cancel" icon="close" variant="outline" onPress={() => setEditing(false)} />
        </View>
        <View style={styles.editCol}>
          <BigButton
            label="Look up"
            icon="search"
            disabled={!typedJob || !typedPanel}
            onPress={applyEdit}
          />
        </View>
      </View>
    </View>
  );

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
      case 'found': {
        const { panel, assignedUnits, completeUnits } = lookup;
        return (
          <>
            <Row label="Complete" value={`${completeUnits} of ${assignedUnits}`} />
            {panel.defect ? (
              <View style={styles.spaced}>
                <Notice
                  icon="refresh-circle-outline"
                  tone="warn"
                  text={`Reorder piece: this unit was sent to reorder (${panel.defect}).`}
                />
              </View>
            ) : null}
          </>
        );
      }
      case 'not_found':
        return (
          <Notice
            icon="help-circle-outline"
            text="This panel isn't in Mold Schedule. Check the job number on the label."
          />
        );
      case 'not_assigned':
        return <Notice icon="alert-circle-outline" text="This panel isn't assigned to a mold yet." />;
      case 'in_repair':
        return (
          <Notice
            icon="construct-outline"
            tone="warn"
            text={
              lookup.repairUnits === 1
                ? 'This panel is in Repairs. Repairs completes it once it is fixed.'
                : `The ${lookup.repairUnits} pending units of this panel are in Repairs. Repairs completes them once they are fixed.`
            }
          />
        );
      case 'all_complete':
        return (
          <Notice
            icon="checkmark-done-outline"
            text={`All ${lookup.assignedUnits} units of this panel are already complete.`}
          />
        );
      case 'error':
        return <Notice icon="cloud-offline-outline" text={lookup.message} />;
    }
  };

  return (
    <Card>
      <View style={styles.top}>
        <View style={[styles.iconCircle, !label && styles.iconCircleWarn]}>
          <Icon
            name={label ? 'barcode-outline' : 'alert-circle-outline'}
            size={24}
            color={label ? colors.navy : colors.danger}
          />
        </View>
        <View style={styles.texts}>
          <Text style={styles.label}>Label read</Text>
          <Text style={styles.raw} selectable>
            {scan.value}
          </Text>
        </View>
      </View>

      <Divider />

      {editing ? (
        renderEdit()
      ) : label ? (
        <>
          <PanelInfo
            jobNumber={label.jobNumber}
            panel={label.panel}
            hgt={found?.hgt}
            width={found?.width}
            moldName={found?.moldName}
          />
          <Divider />
          {renderLookup()}
        </>
      ) : (
        <Text style={styles.warn}>
          This is not a panel label. Scan the code on the panel's label, or tap Edit to type it.
        </Text>
      )}

      {!editing && (
        <Pressable
          onPress={startEdit}
          disabled={editDisabled}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.editButton,
            editDisabled && styles.editButtonDisabled,
            pressed && styles.editButtonPressed,
          ]}
        >
          <Icon name="create-outline" size={18} color={colors.navy} />
          <Text style={styles.editButtonText}>Edit Job Number / Panel</Text>
        </Pressable>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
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
  iconCircleWarn: {
    backgroundColor: '#FDECEA',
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
  raw: {
    marginTop: 2,
    fontSize: 18,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  loadingText: {
    fontSize: 16,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  spaced: {
    marginTop: 10,
  },
  warn: {
    fontSize: 16,
    color: colors.danger,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  editButton: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editButtonDisabled: {
    opacity: 0.5,
  },
  editButtonPressed: {
    opacity: 0.7,
  },
  editButtonText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  editForm: {
    gap: 12,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 14,
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
    fontSize: 18,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  editActions: {
    flexDirection: 'row',
    gap: 12,
  },
  editCol: {
    flex: 1,
  },
});

export default LastScanCard;
