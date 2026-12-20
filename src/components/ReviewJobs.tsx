import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import JobSearch from './JobSearch';
import WaitingForCleaning from './WaitingForCleaning';
import { Operator } from '../api/auth';
import { colors, fonts } from '../theme';

type Tab = 'search' | 'waiting';

const TABS: { value: Tab; label: string }[] = [
  { value: 'search', label: 'Search job' },
  { value: 'waiting', label: 'Waiting for Cleaning' },
];

// Review jobs: look up a job's panels and what is left to complete, or see
// every panel waiting for Cleaning. Used by administrators (Home) and Mold
// users (Repairs).
const ReviewJobs: React.FC<{ operator: Operator }> = ({ operator }) => {
  const [tab, setTab] = useState<Tab>('search');

  return (
    <View style={styles.wrap}>
      <View style={styles.tabs}>
        {TABS.map(item => {
          const active = tab === item.value;
          return (
            <Pressable
              key={item.value}
              onPress={() => setTab(item.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && styles.pressed]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'search' ? <JobSearch operator={operator} /> : <WaitingForCleaning operator={operator} />}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    gap: 16,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 11,
  },
  tabActive: {
    backgroundColor: colors.navy,
  },
  tabText: {
    fontSize: 16,
    color: colors.navy,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.surface,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  pressed: {
    opacity: 0.7,
  },
});

export default ReviewJobs;
