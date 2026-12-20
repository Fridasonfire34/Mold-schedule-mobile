import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import ProcessLayout from '../components/ProcessLayout';
import ReviewJobs from '../components/ReviewJobs';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Jobs'>;

// Review jobs from Home (administrators). Mold users open it from Repairs.
const JobsScreen: React.FC<Props> = ({ route }) => {
  const { operator } = route.params;

  return (
    <ProcessLayout title="Review jobs" operator={operator}>
      <ReviewJobs operator={operator} />
    </ProcessLayout>
  );
};

export default JobsScreen;
