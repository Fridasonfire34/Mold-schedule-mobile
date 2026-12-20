import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { useSpotTarget } from './Spotlight';
import { cardShadow, colors, fonts } from '../theme';

interface Props {
  onPick: (how: 'pouredScan' | 'pouredManual') => void;
}

const OPTIONS = [
  {
    how: 'pouredScan',
    icon: 'scan',
    title: 'Scan the panel',
    hint: 'Scan the label of each panel that came out of the mold.',
    tint: colors.navy,
    soft: colors.navySoft,
    target: 'poured.scanTile',
  },
  {
    how: 'pouredManual',
    icon: 'checkbox-outline',
    title: 'Find the panel manually',
    hint: 'Pick the mold type and mold, check its panels, mark them all at once.',
    tint: '#00796B',
    soft: '#E0F2F1',
    target: 'poured.manualTile',
  },
] as const;

// Pour panels: two ways to take panels off the pour sheet — scan each
// label, or mark them by hand from the mold's list.
const PouredChoice: React.FC<Props> = ({ onPick }) => (
  <View style={styles.menu}>
    <View>
      <Text style={styles.hello}>Pour panels</Text>
      <Text style={styles.sub}>How do you want to mark them?</Text>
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
    fontSize: 28,
    color: colors.navy,
  },
  sub: {
    marginTop: 6,
    fontSize: 16,
    color: colors.muted,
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
    backgroundColor: colors.navy,
  },
  iconRing: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.navy,
  },
  hint: {
    fontSize: 15,
    color: colors.muted,
  },
  arrow: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default PouredChoice;
