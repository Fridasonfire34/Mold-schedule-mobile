import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  BackHandler,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { CHAPTERS, ChapterId, TourStep, hasSeenChapter, markChapterSeen, skipAllChapters } from '../tour';
import { colors, fonts } from '../theme';

// Spotlight tips (see tour.ts). Each ProcessLayout is a SpotlightProvider:
//   - SpotTarget / useSpotTarget mark what a tip can point at,
//   - useTourChapter says which chapter's step is on screen right now,
//   - useTourScroll lets it scroll a target into view.
// While a tip is up, the overlay takes every touch: nothing changes under it.

type Rect = { x: number; y: number; width: number; height: number };

interface ScrollHandle {
  ref: React.RefObject<ScrollView | null>;
  offset: React.RefObject<number>;
}

interface Api {
  registerTarget: (id: string, node: View | null) => void;
  registerScroll: (handle: ScrollHandle | null) => void;
  setChapterActive: (id: ChapterId, active: boolean) => void;
  // The chapter "?" shows again: the newest one on screen.
  current: ChapterId | null;
  replay: () => void;
  // A tip is on screen (it takes every touch).
  tipShowing: boolean;
}

const SpotlightContext = createContext<Api | null>(null);

const PAD = 8; // room around the target inside the hole
const GAP = 12; // hole to card
const CARD_ROOM = 240; // what the card needs above or below the hole
const SETTLE_MS = 350; // a step that just appeared, or a scroll, to finish laying out

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

const measure = (node: { measureInWindow: View['measureInWindow'] } | null | undefined) =>
  new Promise<Rect | null>(resolve => {
    if (!node) return resolve(null);
    node.measureInWindow((x, y, width, height) =>
      resolve(width || height ? { x, y, width, height } : null),
    );
  });

export const SpotlightProvider: React.FC<{
  operatorId: number;
  style: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({ operatorId, style, children }) => {
  const root = useRef<View>(null);
  const targets = useRef(new Map<string, View>());
  const scroll = useRef<ScrollHandle | null>(null);
  // Chapters whose step is on screen, oldest first.
  const [active, setActive] = useState<ChapterId[]>([]);
  const activeRef = useRef<ChapterId[]>([]);
  // Unseen chapters waiting for the one showing to close.
  const queue = useRef<ChapterId[]>([]);
  const [showing, setShowing] = useState<{ chapter: ChapterId; index: number } | null>(null);

  const registerTarget = useCallback((id: string, node: View | null) => {
    if (node) targets.current.set(id, node);
    else targets.current.delete(id);
  }, []);

  const registerScroll = useCallback((handle: ScrollHandle | null) => {
    scroll.current = handle;
  }, []);

  const setChapterActive = useCallback(
    (id: ChapterId, on: boolean) => {
      const rest = activeRef.current.filter(c => c !== id);
      activeRef.current = on ? [...rest, id] : rest;
      setActive(activeRef.current);

      if (!on) {
        // Its step left the screen (a scan came in, a lookup finished):
        // not seen yet, so it comes back next time.
        queue.current = queue.current.filter(c => c !== id);
        setShowing(cur => (cur?.chapter === id ? null : cur));
        return;
      }
      hasSeenChapter(id, operatorId).then(seen => {
        if (seen || !activeRef.current.includes(id)) return;
        setShowing(cur => {
          if (!cur) return { chapter: id, index: 0 };
          if (cur.chapter !== id && !queue.current.includes(id)) queue.current.push(id);
          return cur;
        });
      });
    },
    [operatorId],
  );

  // Next unseen chapter still on screen, if any.
  const showNextQueued = useCallback(() => {
    let next = queue.current.shift();
    while (next && !activeRef.current.includes(next)) next = queue.current.shift();
    setShowing(next ? { chapter: next, index: 0 } : null);
  }, []);

  const close = useCallback(() => {
    if (showing) markChapterSeen(showing.chapter, operatorId);
    showNextQueued();
  }, [showing, operatorId, showNextQueued]);

  const skipAll = useCallback(() => {
    skipAllChapters(operatorId);
    queue.current = [];
    setShowing(null);
  }, [operatorId]);

  const current = active.length ? active[active.length - 1] : null;
  const replay = useCallback(() => {
    if (current) setShowing({ chapter: current, index: 0 });
  }, [current]);

  const api = useMemo(
    () => ({
      registerTarget,
      registerScroll,
      setChapterActive,
      current,
      replay,
      tipShowing: showing !== null,
    }),
    [registerTarget, registerScroll, setChapterActive, current, replay, showing],
  );

  return (
    <SpotlightContext.Provider value={api}>
      <View ref={root} style={style} collapsable={false}>
        {children}
        {showing && (
          <Overlay
            root={root}
            targets={targets}
            scroll={scroll}
            steps={CHAPTERS[showing.chapter]}
            index={showing.index}
            onIndex={index => setShowing(cur => (cur ? { ...cur, index } : cur))}
            onClose={close}
            onSkipAll={skipAll}
          />
        )}
      </View>
    </SpotlightContext.Provider>
  );
};

interface OverlayProps {
  root: React.RefObject<View | null>;
  targets: React.RefObject<Map<string, View>>;
  scroll: React.RefObject<ScrollHandle | null>;
  steps: readonly TourStep[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  onSkipAll: () => void;
}

// The dark layer with a hole over the step's target, and the card.
const Overlay: React.FC<OverlayProps> = ({
  root,
  targets,
  scroll,
  steps,
  index,
  onIndex,
  onClose,
  onSkipAll,
}) => {
  const step = steps[index];
  const last = index === steps.length - 1;
  // null hole = no target: the card in the middle.
  const [layout, setLayout] = useState<{ width: number; height: number; hole: Rect | null } | null>(
    null,
  );
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      await wait(index === 0 ? SETTLE_MS : 60);
      let box = await measure(root.current);
      const node = step.target ? targets.current.get(step.target) : undefined;
      let rect = await measure(node);
      if (cancelled || !box) return;
      const maxHole = box.height * 0.5;

      // Inside the scrolling area and out of view (or no room left for the
      // card): scroll so it starts at the top. Everything below the scroll
      // view's top edge is taken as inside it — headers sit above it.
      const handle = scroll.current;
      const scrollNode = handle?.ref.current;
      // A ScrollView ref is its native view too (measureInWindow works); the
      // types just don't say so.
      const view = await measure(scrollNode as unknown as View | null | undefined);
      if (rect && handle && scrollNode && view && rect.y + rect.height > view.y) {
        const shown = Math.min(rect.height, maxHole);
        const above = rect.y - box.y;
        const below = box.y + box.height - (rect.y + shown);
        const outside = rect.y < view.y || rect.y + shown > view.y + view.height;
        if (outside || (above < CARD_ROOM && below < CARD_ROOM)) {
          scrollNode.scrollTo({ y: Math.max(0, handle.offset.current + rect.y - view.y - GAP), animated: true });
          await wait(SETTLE_MS);
          box = (await measure(root.current)) ?? box;
          rect = await measure(node);
          if (cancelled) return;
        }
      }

      const hole = rect && {
        x: Math.max(0, rect.x - box.x - PAD),
        y: Math.max(0, rect.y - box.y - PAD),
        width: Math.min(box.width, rect.width + PAD * 2),
        height: Math.min(maxHole, rect.height) + PAD * 2,
      };
      setLayout({ width: box.width, height: box.height, hole });
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    })();

    return () => {
      cancelled = true;
    };
  }, [root, targets, scroll, step, index, fade]);

  const hole = layout?.hole;
  let cardPlace: ViewStyle = styles.cardCenter;
  if (layout && hole) {
    const below = layout.height - (hole.y + hole.height);
    cardPlace =
      below >= hole.y
        ? { top: hole.y + hole.height + GAP }
        : { bottom: layout.height - hole.y + GAP };
  }

  return (
    // Takes every touch, hole included.
    <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => true}>
      {layout && (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} pointerEvents="box-none">
          {hole ? (
            <>
              <View style={[styles.mask, styles.maskTop, { height: hole.y }]} />
              <View style={[styles.mask, styles.maskBottom, { top: hole.y + hole.height }]} />
              <View
                style={[styles.mask, styles.maskLeft, { top: hole.y, width: hole.x, height: hole.height }]}
              />
              <View
                style={[
                  styles.mask,
                  styles.maskRight,
                  { left: hole.x + hole.width, top: hole.y, height: hole.height },
                ]}
              />
              <View
                style={[styles.ring, { left: hole.x, top: hole.y, width: hole.width, height: hole.height }]}
              />
            </>
          ) : (
            <View style={[styles.mask, StyleSheet.absoluteFill]} />
          )}

          <View style={[styles.card, cardPlace]}>
            {steps.length > 1 && (
              <Text style={styles.counter}>
                {index + 1} of {steps.length}
              </Text>
            )}
            <Text style={styles.title}>{step.title}</Text>
            <Text style={styles.body}>{step.body}</Text>

            <View style={styles.buttons}>
              {index > 0 && (
                <Pressable
                  onPress={() => onIndex(index - 1)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.button, styles.buttonOutline, pressed && styles.pressed]}
                >
                  <Icon name="arrow-back" size={20} color={colors.navy} />
                </Pressable>
              )}
              {!last && (
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.button, styles.buttonMain, pressed && styles.pressed]}
                >
                  <Text style={styles.buttonText}>Skip</Text>
                </Pressable>
              )}
              <Pressable
                onPress={onSkipAll}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, styles.buttonMain, pressed && styles.pressed]}
              >
                <Text style={styles.buttonText}>Skip All</Text>
              </Pressable>
              <Pressable
                onPress={last ? onClose : () => onIndex(index + 1)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, styles.buttonMain, pressed && styles.pressed]}
              >
                <Text style={styles.buttonText}>{last ? 'Got it' : 'Next'}</Text>
                <Icon name={last ? 'checkmark' : 'arrow-forward'} size={20} color={colors.surface} />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      )}
    </View>
  );
};

// Marks a View a tip can point at.
export function useSpotTarget(id: string) {
  const registerTarget = useContext(SpotlightContext)?.registerTarget;
  return useCallback((node: View | null) => registerTarget?.(id, node), [id, registerTarget]);
}

export const SpotTarget: React.FC<{
  id: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}> = ({ id, style, children }) => (
  <View ref={useSpotTarget(id)} style={style} collapsable={false}>
    {children}
  </View>
);

// The chapter's step is on screen while `active` (shown the first time).
export function useTourChapter(id: ChapterId | null, active = true) {
  const setChapterActive = useContext(SpotlightContext)?.setChapterActive;
  useEffect(() => {
    if (!setChapterActive || !id || !active) return;
    setChapterActive(id, true);
    return () => setChapterActive(id, false);
  }, [setChapterActive, id, active]);
}

// Props for the screen's ScrollView, so tips can scroll to what they point at.
export function useTourScroll() {
  const registerScroll = useContext(SpotlightContext)?.registerScroll;
  const ref = useRef<ScrollView>(null);
  const offset = useRef(0);
  useEffect(() => {
    if (!registerScroll) return;
    registerScroll({ ref, offset });
    return () => registerScroll(null);
  }, [registerScroll]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { ref, onScroll, scrollEventThrottle: 32 };
}

// True while a tip is on screen (false outside a SpotlightProvider).
export function useTipShowing() {
  return useContext(SpotlightContext)?.tipShowing ?? false;
}

// "?" in the header: the tips for what's on screen again.
export const TourHelpButton: React.FC = () => {
  const api = useContext(SpotlightContext);
  const ref = useSpotTarget('layout.help');
  if (!api?.current) return null;
  return (
    <Pressable
      ref={ref}
      onPress={api.replay}
      accessibilityRole="button"
      accessibilityLabel="Show tips"
      hitSlop={8}
      style={({ pressed }) => [styles.help, pressed && styles.helpPressed]}
    >
      <Icon name="help" size={22} color={colors.surface} />
    </Pressable>
  );
};

// A chapter that lasts as long as the screen (ProcessLayout's `tour`).
export const ScreenChapter: React.FC<{ id: ChapterId }> = ({ id }) => {
  useTourChapter(id);
  return null;
};

const styles = StyleSheet.create({
  mask: {
    position: 'absolute',
    backgroundColor: 'rgba(10, 22, 40, 0.75)',
  },
  maskTop: {
    left: 0,
    right: 0,
    top: 0,
  },
  maskBottom: {
    left: 0,
    right: 0,
    bottom: 0,
  },
  maskLeft: {
    left: 0,
  },
  maskRight: {
    right: 0,
  },
  ring: {
    position: 'absolute',
    borderRadius: 16,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  cardCenter: {
    top: '30%',
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    gap: 8,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  counter: {
    fontSize: 14,
    color: colors.orange,
    letterSpacing: 0.5,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  title: {
    fontFamily: fonts.title,
    fontSize: 23,
    color: colors.navy,
  },
  body: {
    fontSize: 18,
    lineHeight: 25,
    color: colors.text,
    fontFamily: fonts.regular,
    fontWeight: '400',
  },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  button: {
    height: 52,
    minWidth: 45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  // Same width each, however many fit on the card.
  buttonMain: {
    flex: 1,
    backgroundColor: colors.navy,
    paddingHorizontal: 10,
  },
  buttonOutline: {
    borderWidth: 1,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
  },
  buttonText: {
    flexShrink: 1,
    fontSize: 18,
    color: colors.surface,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
  help: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpPressed: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
});
