import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/Ionicons';

import ProcessLayout from '../components/ProcessLayout';
import { SpotTarget } from '../components/Spotlight';
import { RootStackParamList } from '../navigation/types';
import { cardShadow, colors, fonts } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const OPTIONS: {
  screen: 'Cleaning' | 'Repairs' | 'Reorders' | 'Jobs';
  icon: string;
  title: string;
  hint: string;
  tint: string;
  soft: string;
}[] = [
  {
    screen: 'Cleaning',
    icon: 'sparkles',
    title: 'Cleaning',
    hint: 'Scan a panel after cleaning: QC Pass, or needs Repair.',
    tint: colors.navy,
    soft: colors.navySoft,
  },
  {
    screen: 'Repairs',
    icon: 'construct',
    title: 'Repairs & Cleaning Log',
    hint: 'Repaired or reorder panels. Repair & cleaning log.',
    tint: colors.orange,
    soft: colors.orangeSoft,
  },
  {
    screen: 'Reorders',
    icon: 'refresh-circle',
    title: 'Reorders',
    hint: 'Reorders sent, and which ones Metal Room already ran.',
    tint: colors.danger,
    soft: '#FDECEA',
  },
  {
    screen: 'Jobs',
    icon: 'search',
    title: 'Review missing panels',
    hint: 'Look up a job: its panels and what is left to complete. Panels waiting for Cleaning.',
    tint: '#740695',
    soft: '#74069538',
  },
];

// Administrators can do everything: they pick the process here. Back (or
// Menu) from a process returns here.
const HomeScreen: React.FC<Props> = ({ navigation, route }) => {
  const { operator } = route.params;
  const firstName = operator.name.split(/\s+/)[0];

  return (
    <ProcessLayout title="Panel Tracking" operator={operator} tour="admin.home">
      <View style={styles.menu}>
        <View>
          <Text style={styles.hello}>Hi, {firstName}</Text>
          <Text style={styles.sub}>Choose a process</Text>
        </View>

        {OPTIONS.map(option => (
          <SpotTarget key={option.screen} id={`home.${option.screen}`} style={styles.tileSlot}>
            <Pressable
              onPress={() => navigation.navigate(option.screen, { operator })}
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
          </SpotTarget>
        ))}
      </View>
    </ProcessLayout>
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
  tileSlot: {
    flex: 1,
    maxHeight: 220,
  },
  tile: {
    flex: 1,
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
    fontSize: 27,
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

export default HomeScreen;
