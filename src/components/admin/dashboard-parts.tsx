import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent, Danger, Spacing, Warning } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type TileStatus = 'warning' | 'critical';

const STATUS = {
  warning: { color: Warning, icon: 'warning-outline' },
  critical: { color: Danger, icon: 'alert-circle-outline' },
} as const;

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  /** Alert tiles only (stock): colored icon + label, never color alone. */
  status?: TileStatus | null;
}

/** US17 : un chiffre clé du tableau de bord. */
export function StatTile({ label, value, hint, status = null }: StatTileProps) {
  const theme = useTheme();
  const tone = status ? STATUS[status] : null;

  return (
    <View
      accessible
      accessibilityLabel={`${label} : ${value}${hint ? `, ${hint}` : ''}`}
      style={[
        styles.tile,
        { backgroundColor: theme.backgroundElement, borderColor: tone?.color ?? 'transparent' },
      ]}>
      <View style={styles.tileLabel}>
        {tone ? <Ionicons name={tone.icon} size={16} color={tone.color} /> : null}
        <ThemedText type="small" themeColor="textSecondary" style={styles.flexShrink}>
          {label}
        </ThemedText>
      </View>
      <ThemedText style={styles.value}>{value}</ThemedText>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

interface BarRowProps {
  label: string;
  /** Text shown after the bar (the exact value, so the bar is never the only cue). */
  valueText: string;
  /** 0..1, relative to the largest row. */
  ratio: number;
}

/** Single-series horizontal bar with its value written out. */
export function BarRow({ label, valueText, ratio }: BarRowProps) {
  const theme = useTheme();
  const width = `${Math.round(Math.min(Math.max(ratio, 0), 1) * 100)}%` as const;

  return (
    <View accessible accessibilityLabel={`${label} : ${valueText}`} style={styles.barRow}>
      <View style={styles.barHeader}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.flexShrink}>
          {label}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {valueText}
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        {ratio > 0 ? <View style={[styles.bar, { width }]} /> : null}
      </View>
    </View>
  );
}

export function DashboardSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 88,
    borderRadius: 12,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  tileLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  value: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: 700,
    fontVariant: ['tabular-nums'],
  },
  flexShrink: {
    flexShrink: 1,
  },
  barRow: {
    gap: Spacing.one,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  bar: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Accent,
  },
  section: {
    gap: Spacing.two,
  },
  sectionTitle: {
    fontSize: 16,
    marginTop: Spacing.two,
  },
});
