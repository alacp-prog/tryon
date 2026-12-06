import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Accent, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Optional color dot shown before the label (US15 couleurs). */
  swatch?: string | null;
}

/** Small toggleable pill, used for filters, sizes and colors. */
export function Chip({ label, selected = false, onPress, swatch }: ChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? Accent : theme.backgroundElement,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      {swatch ? (
        <View style={[styles.swatch, { backgroundColor: swatch, borderColor: theme.textSecondary }]} />
      ) : null}
      <Text style={[styles.label, { color: selected ? '#FFFFFF' : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 36,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: 14,
    fontWeight: 600,
  },
});
