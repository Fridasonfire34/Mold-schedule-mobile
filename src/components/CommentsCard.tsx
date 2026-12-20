import React from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { Card } from './ui';
import { colors, fonts } from '../theme';

const MAX_LENGTH = 1000;

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

// Last question, after the checks and before the verdict: free comments about
// the panel, saved with the inspection ([Panel Inspection Checks].[Comments]).
const CommentsCard: React.FC<Props> = ({ value, onChange, disabled }) => (
  <Card>
    <Text style={styles.title}>Comments</Text>
    <Text style={styles.subtitle}>Optional</Text>
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      placeholder="Write any comments about this panel"
      placeholderTextColor={colors.faint}
      maxLength={MAX_LENGTH}
      multiline
      editable={!disabled}
    />
  </Card>
);

const styles = StyleSheet.create({
  title: {
    fontSize: 21,
    color: colors.text,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
    marginBottom: 10,
    fontSize: 15,
    color: colors.muted,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  input: {
    minHeight: 100,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    padding: 12,
    fontSize: 17,
    color: colors.text,
    textAlignVertical: 'top',
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
});

export default CommentsCard;
