import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import ProcessLayout from '../components/ProcessLayout';
import ReorderList from '../components/ReorderList';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Reorders'>;

// Metal Room (and administrators): the reorders list, where each waiting
// reorder sheet is marked as ran once Metal Room did its part. Stays signed
// in, one sheet after another.
const ReordersScreen: React.FC<Props> = ({ route }) => {
  const { operator } = route.params;
  return (
    <ProcessLayout title="Reorders" operator={operator} tour="metal.list">
      <ReorderList operator={operator} canMarkRan />
    </ProcessLayout>
  );
};

export default ReordersScreen;
