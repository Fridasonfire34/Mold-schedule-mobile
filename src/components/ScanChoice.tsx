import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { useSpotTarget } from './Spotlight';
import { cardShadow, colors, fonts } from '../theme';

interface Props {
  onPick: (how: 'clean' | 'scan') => void;
}

const OPTIONS = [
  {
    how: 'clean',
    icon: 'sparkles',
    title: 'Clean a panel',
    hint: 'Inspect it like Cleaning does: Good, Kroger or Has a defect.',
    tint: '#2E7D32',
    soft: '#E8F5E9',
    target: 'scanChoice.cleanTile',
  },
  {
    how: 'scan',
    icon: 'refresh-circle',
    title: 'Reorder a panel',
    hint: "Send a panel that can't be fixed to reorder.",
    tint: colors.danger,
    soft: '#FDECEA',
    target: 'scanChoice.reorderTile',
  },
] as const;

// Mold users' Scan a panel: first what they are going to do with it — clean
// it (Cleaning's inspection) or send it to reorder — then they scan it.
const ScanChoice: React.FC<Props> = ({ onPick }) => (
  <View style={styles.menu}>
    <View>
      <Text style={styles.hello}>Scan a panel</Text>
      <Text style={styles.sub}>What do you want to do with it?</Text>
    </View>
    {OPTIONS.map(option => (
      <Tile key={option.how} option={option} onPress={() => onPick(option.how)} />
    ))}
  </View>
);

const Tile: React.FC<{ option: (typeof OPTIONS)[number]; onPress: () => void }> = ({ option, onPress }) => {
  const target = useSpotTarget(option.target);
  return (
    <Pressable
      ref={target}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={[styles.accent, { backgroundColor: option.tint }]} />
      <View style={[styles.iconRing, { backgroundColor: option.soft }]}>
        <Icon name={option.icon} size={40} color={option.tint} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, { color: option.tint }]}>{option.title}</Text>
        <Text style={styles.hint}>{option.hint}</Text>
      </View>
      <View style={[styles.arrow, { backgroundColor: option.tint }]}>
        <Icon name="arrow-forward" size={22} color={colors.surface} />
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  menu: {
    flex: 1,
    gap: 18,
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
  tile: {
    flex: 1,
    maxHeight: 220,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    paddingLeft: 30,
    overflow: 'hidden',
    ...cardShadow,
    elevation: 6,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.92,
  },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
  },
  iconRing: {
    width: 76,
    height: 76,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 25,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  hint: {
    fontSize: 16,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  arrow: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ScanChoice;
