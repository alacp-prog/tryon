import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { Accent } from '@/constants/theme';
import { sliderRatio, sliderValueAt } from '@/features/ui/slider';
import { useTheme } from '@/hooks/use-theme';

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Read by screen readers, e.g. « Taille du pinceau ». */
  accessibilityLabel: string;
  /** Spoken value, e.g. « 24 pixels ». */
  valueText: string;
}

const THUMB = 24;

/** Horizontal slider: drag or tap on the track; screen readers adjust it by one step. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  accessibilityLabel,
  valueText,
}: SliderProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  const update = (event: GestureResponderEvent) => {
    const next = sliderValueAt(event.nativeEvent.locationX - THUMB / 2, width - THUMB, min, max, step);
    if (next !== value) onChange(next);
  };

  const adjust = (direction: 1 | -1) => {
    const next = Math.min(Math.max(value + direction * step, min), max);
    if (next !== value) onChange(next);
  };

  const left = sliderRatio(value, min, max) * Math.max(width - THUMB, 0);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min, max, now: value, text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        adjust(event.nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={update}
      onResponderMove={update}
      style={styles.hitArea}>
      <View pointerEvents="none" style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: left }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.thumb, { left, borderColor: theme.background }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    height: 44,
    justifyContent: 'center',
  },
  track: {
    height: 6,
    borderRadius: 3,
    marginHorizontal: THUMB / 2,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    backgroundColor: Accent,
  },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
    backgroundColor: Accent,
  },
});
