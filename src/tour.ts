import AsyncStorage from '@react-native-async-storage/async-storage';

import { POURED_ENABLED } from './features';

// Spotlight tips: the screen darkens except for one thing at a time, with a
// card explaining it. Screens change with each step (Cleaning above all), so
// the tips come in chapters, each shown the first time its step appears —
// whatever it points at is always on screen. Each person sees a chapter once
// on this phone (none after Skip all); the "?" button in the header shows the
// current one again.

export interface TourStep {
  // A SpotTarget id on screen; none = a card in the middle of the screen.
  target?: string;
  title: string;
  body: string;
}

const HELP: TourStep = {
  target: 'layout.help',
  title: 'Need help again?',
  body: 'Tap ? any time to see the tips for the screen you are on.',
};

export const CHAPTERS = {
  'admin.home': [
    {
      title: 'Welcome',
      body: 'As an administrator you can use every process. Here is a quick look around.',
    },
    {
      target: 'home.Cleaning',
      title: 'Cleaning',
      body: 'Scan panels after cleaning: QC Pass, or needs Repair.',
    },
    {
      target: 'home.Repairs',
      title: 'Repairs',
      body: 'Mark panels repaired or send them to reorder, and see the log.',
    },
    {
      target: 'home.Reorders',
      title: 'Reorders',
      body: 'Every reorder sent, and which ones Metal Room already ran. You can mark them as ran too.',
    },
    HELP,
    {
      target: 'layout.logout',
      title: 'Log out',
      body: 'Tap here when you are done, so the next person enters their own code.',
    },
  ],

  'cleaning.start': [
    {
      title: 'Welcome to Cleaning',
      body: 'You will see a tip the first time each step shows up. Tap Next to go on.',
    },
    {
      target: 'cleaning.camera',
      title: 'Scan the label',
      body: "Point the camera at the code on the panel's label. The app finds the panel for you.",
    },
    HELP,
  ],
  'cleaning.mold': [
    {
      target: 'cleaning.lastScan',
      title: 'The panel',
      body: 'Check that this is the panel you have in front of you.',
    },
    {
      target: 'cleaning.mold',
      title: 'Completed in',
      body: 'Make sure this is the mold the panel came out of. Change it if it came out of a different one.',
    },
    {
      target: 'cleaning.confirmMold',
      title: 'Confirm the mold',
      body: 'Tap Confirm mold to go on.',
    },
  ],
  'cleaning.checks': [
    {
      target: 'cleaning.checks',
      title: 'Quality checks',
      body: 'Answer GO / NO-GO, T&G BAR and Squareness.',
    },
    {
      target: 'cleaning.continue',
      title: 'Continue',
      body: 'When all three are answered, tap Continue.',
    },
  ],
  'cleaning.result': [
    {
      target: 'cleaning.machineHead',
      title: 'Machine and Head',
      body: 'Type the machine and the head this panel was made on, or tap N/A if there is none.',
    },
    {
      target: 'cleaning.weight',
      title: 'Actual Weight',
      body: 'Weigh the panel and type its weight, or tap Unable to weigh if it can\'t be weighed. Good, Kroger and Defect unlock once one is filled in.',
    },
    {
      target: 'cleaning.comments',
      title: 'Comments',
      body: 'Optional: write anything worth noting about this panel.',
    },
    {
      target: 'cleaning.verdict',
      title: 'Good, Kroger or defect?',
      body: 'Tap Good if the panel passes. Tap Kroger if it passes and goes to Kroger. Tap Defect if something is wrong with it.',
    },
  ],
  'cleaning.defect': [
    {
      target: 'cleaning.defects',
      title: "What's wrong with it?",
      body: 'Check every defect the panel has. Then you can take a photo of it (optional).',
    },
    {
      target: 'cleaning.saveDefect',
      title: 'Save',
      body: 'Tap Save defect when you are done. Back takes you to Good / Defect.',
    },
  ],
  'cleaning.done': [
    {
      target: 'cleaning.print',
      title: 'Print the label',
      body: 'Tap Print label and put the label on the panel.',
    },
    {
      target: 'cleaning.done',
      title: 'Done',
      body: 'Tap Done when you are finished. The app logs you out: the next panel needs your code again.',
    },
  ],

  'repairs.menu': [
    {
      title: 'Welcome to Repairs',
      body: 'Here you finish the panels Cleaning marked with a defect.',
    },
    {
      target: 'repairs.scanTile',
      title: 'Scan a panel',
      body: "Scan a panel once you fixed it, or when it can't be fixed.",
    },
    {
      target: 'repairs.logTile',
      title: 'Repair & reorder log',
      body: 'Every panel that went to Repairs: in repair, repaired and sent to reorder.',
    },
    HELP,
  ],
  'reorders.menu': [
    {
      title: 'Welcome to Reorders',
      body: "Here you send panels that can't be fixed to reorder.",
    },
    // Only in builds with Poured (features.ts).
    ...(POURED_ENABLED
      ? [
          {
            target: 'repairs.pouredTile',
            title: 'Pour panels',
            body: 'Take panels off the pour sheet once they come out of the mold. Cleaning still scans them.',
          },
        ]
      : []),
    {
      target: 'repairs.scanTile',
      title: 'Scan a panel',
      body: "Clean a panel, or send one that can't be fixed to reorder.",
    },
    {
      target: 'repairs.reordersTile',
      title: 'Reorders',
      body: 'Every reorder you sent: waiting on Metal Room, or already ran.',
    },
    {
      target: 'repairs.logTile',
      title: 'Repair & reorder log',
      body: 'Every panel that went to Repairs: in repair, repaired and sent to reorder.',
    },
    HELP,
  ],
  'repairs.scan': [
    {
      target: 'repairs.camera',
      title: 'Scan the label',
      body: "Point the camera at the code on the defective panel's label.",
    },
  ],
  'repairs.units': [
    {
      target: 'repairs.units',
      title: 'Pick the piece',
      body: "Several pieces of this panel are in repair and the label can't tell them apart. Pick the one you have.",
    },
  ],
  'repairs.decide': [
    {
      target: 'repairs.defect',
      title: 'The defect',
      body: 'This is what Cleaning marked. Change it if the real defect is different.',
    },
    {
      target: 'repairs.actions',
      title: 'Repaired or reorder',
      body: "Tap Repaired if you fixed it. If it can't be fixed, tap Reorder, then Print reorder sheet.",
    },
  ],
  'reorders.decide': [
    {
      target: 'repairs.defect',
      title: 'The defect',
      body: 'This is what Cleaning marked. Change it if the real defect is different.',
    },
    {
      target: 'repairs.actions',
      title: 'Send to reorder',
      body: 'Tap Send to reorder, then Print reorder sheet.',
    },
  ],
  'scan.choice': [
    {
      target: 'scanChoice.cleanTile',
      title: 'Clean a panel',
      body: 'Inspect the panel just like Cleaning: shift, mold, checks, then Good, Kroger or Has a defect.',
    },
    {
      target: 'scanChoice.reorderTile',
      title: 'Reorder a panel',
      body: "Send a panel that can't be fixed to reorder.",
    },
  ],
  'poured.choice': [
    {
      target: 'poured.scanTile',
      title: 'Scan the panel',
      body: 'Scan the label of each panel that came out of the mold, one by one.',
    },
    {
      target: 'poured.manualTile',
      title: 'Find the panel manually',
      body: 'No label at hand? Pick the mold type and the mold, check the panels that came out and tap MARK AS POURED.',
    },
  ],
  'poured.scan': [
    {
      target: 'poured.camera',
      title: 'Scan the label',
      body: 'Point the camera at the code on the label of the panel that just came out of the mold.',
    },
  ],
  'poured.mark': [
    {
      target: 'poured.mold',
      title: 'Which mold',
      body: 'It starts on the assigned mold. Tap Change if it ran in a different one.',
    },
    {
      target: 'poured.save',
      title: 'Remove from pour sheet',
      body: 'Tap it to take the panel off the pour sheet. If you scanned the wrong one, tap Undo.',
    },
  ],
  'metal.list': [
    {
      title: 'Welcome to Reorders',
      body: 'Every panel sent to reorder shows up here. Mark each one as ran once Metal Room did its part.',
    },
    {
      target: 'reorders.filters',
      title: 'Waiting and Ran',
      body: 'Waiting is what is left to run, oldest first. Tap Mark ran on a reorder when it is done. Tapped the wrong one? Tap Undo ran.',
    },
    HELP,
  ],
  'repairs.next': [
    {
      target: 'repairs.after',
      title: "What's next",
      body: 'Go back to the list for more pieces of this panel, scan a new panel, or go back to the menu.',
    },
  ],
} satisfies Record<string, TourStep[]>;

export type ChapterId = keyof typeof CHAPTERS;

const seenKey = (chapter: ChapterId, operatorId: number) =>
  `moldschedule.tour.${chapter}.${operatorId}`;

// Skip all: no more tips for this person on this phone ("?" still shows them).
const skippedKey = (operatorId: number) => `moldschedule.tour.skipAll.${operatorId}`;

export async function hasSeenChapter(chapter: ChapterId, operatorId: number): Promise<boolean> {
  try {
    const [seen, skipped] = await Promise.all([
      AsyncStorage.getItem(seenKey(chapter, operatorId)),
      AsyncStorage.getItem(skippedKey(operatorId)),
    ]);
    return seen !== null || skipped !== null;
  } catch {
    // Can't tell: better not to cover the screen with tips every time.
    return true;
  }
}

export async function markChapterSeen(chapter: ChapterId, operatorId: number): Promise<void> {
  try {
    await AsyncStorage.setItem(seenKey(chapter, operatorId), String(Date.now()));
  } catch {
    // Worst case it shows again next time.
  }
}

export async function skipAllChapters(operatorId: number): Promise<void> {
  try {
    await AsyncStorage.setItem(skippedKey(operatorId), String(Date.now()));
  } catch {
    // Worst case the tips show again next time.
  }
}
