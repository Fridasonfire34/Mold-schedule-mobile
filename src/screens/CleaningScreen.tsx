import React, { useState } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { BarButton } from '../components/LogoutButton';
import ProcessLayout from '../components/ProcessLayout';
import PanelScanner from '../components/PanelScanner';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Cleaning'>;

// Cleaning: scan a panel, then mark it good (completes it) or pick its
// defect (it stays pending). Reprint label shows in the bar
// while the scanned panel has labels of units already inspected.
const CleaningScreen: React.FC<Props> = ({ route }) => {
  const [canReprint, setCanReprint] = useState(false);
  const [reprintOpen, setReprintOpen] = useState(false);

  return (
    <ProcessLayout
      title="Cleaning"
      operator={route.params.operator}
      barCenter={
        canReprint && (
          <BarButton icon="print-outline" label="Reprint label" highlight onPress={() => setReprintOpen(true)} />
        )
      }
    >
      <PanelScanner
        operator={route.params.operator}
        inspect
        onCanReprint={setCanReprint}
        reprintOpen={reprintOpen}
        onCloseReprint={() => setReprintOpen(false)}
      />
    </ProcessLayout>
  );
};

export default CleaningScreen;
