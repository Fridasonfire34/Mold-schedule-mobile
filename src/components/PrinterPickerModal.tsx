import React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { BigButton, Notice } from './ui';
import { ServerPrinter } from '../print';
import { colors, fonts } from '../theme';

interface Props {
  visible: boolean;
  // The assigned printer that didn't answer ('' when none is assigned).
  failedPrinter: string;
  printers: ServerPrinter[];
  // A picked printer that failed too.
  error: string;
  // The printer being tried, while it prints.
  printingOn: string | null;
  onPick: (printer: string) => void;
  onCancel: () => void;
  // Picking where to print from the start (panel labels), not because the
  // assigned printer failed: a plain title and message.
  title?: string;
  message?: string;
  // The list is still on its way from the server.
  loading?: boolean;
}

// The reorder printer is off (or failed): the printers installed on
// the server, the ones that answer first, to print on another.
const PrinterPickerModal: React.FC<Props> = ({
  visible,
  failedPrinter,
  printers,
  error,
  printingOn,
  onPick,
  onCancel,
  title,
  message,
  loading,
}) => {
  // Answering first, then unknown, then off.
  const rank = (p: ServerPrinter) => (p.online === true ? 0 : p.online === null ? 1 : 2);
  const sorted = [...printers]
    .filter(p => p.name !== failedPrinter)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={[styles.iconCircle, title ? styles.iconCirclePlain : null]}>
            <Icon name="print-outline" size={28} color={title ? colors.navy : colors.danger} />
          </View>
          <Text style={styles.title}>{title ?? 'Printer not available'}</Text>
          <Text style={styles.text}>
            {message ??
              (failedPrinter
                ? `${failedPrinter} is off or not answering. Pick another printer:`
                : 'No printer is set for reorder sheets. Pick one:')}
          </Text>

          {error ? <Notice icon="alert-circle-outline" text={error} /> : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {loading && <ActivityIndicator style={styles.loading} size="large" color={colors.navy} />}
            {!loading && sorted.length === 0 && (
              <Text style={styles.empty}>No other printers found on the server.</Text>
            )}
            {sorted.map(printer => {
              const busy = printingOn === printer.name;
              return (
                <Pressable
                  key={printer.name}
                  onPress={() => onPick(printer.name)}
                  disabled={printingOn !== null}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
                >
                  <View
                    style={[
                      styles.dot,
                      printer.online === true && styles.dotOn,
                      printer.online === false && styles.dotOff,
                    ]}
                  />
                  <View style={styles.optionTexts}>
                    <Text style={styles.optionName}>{printer.name}</Text>
                    <Text style={styles.optionStatus}>
                      {printer.online === true
                        ? 'Available'
                        : printer.online === false
                        ? 'Off or not answering'
                        : 'Status unknown'}
                    </Text>
                  </View>
                  {busy ? (
                    <ActivityIndicator color={colors.navy} />
                  ) : (
                    <Icon name="chevron-forward" size={20} color={colors.faint} />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>

          <BigButton
            label="Cancel"
            icon="close"
            variant="outline"
            disabled={printingOn !== null}
            onPress={onCancel}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,20,40,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 22,
    gap: 12,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FDECEA',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  iconCirclePlain: {
    backgroundColor: colors.navySoft,
  },
  loading: {
    paddingVertical: 16,
  },
  title: {
    fontSize: 22,
    color: colors.navy,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  text: {
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
  },
  empty: {
    fontSize: 16,
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  optionPressed: {
    backgroundColor: colors.navySoft,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.faint,
  },
  dotOn: {
    backgroundColor: '#2E7D32',
  },
  dotOff: {
    backgroundColor: colors.danger,
  },
  optionTexts: {
    flex: 1,
  },
  optionName: {
    fontSize: 17,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  optionStatus: {
    fontSize: 14,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default PrinterPickerModal;
