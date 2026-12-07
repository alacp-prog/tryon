import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Accent, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface StudioHeaderProps {
  /** False on the web, on iOS < 17 and in a build without the cutout module. */
  cutoutAvailable: boolean;
}

export function StudioHeader({ cutoutAvailable }: StudioHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.header}>
      <ThemedText type="subtitle">Studio</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Analysez une photo de vous : détection de la silhouette et fond studio pour l’essayage.
      </ThemedText>
      <View style={[styles.engineChip, { backgroundColor: theme.backgroundElement }]}>
        <MaterialCommunityIcons name="cellphone" size={14} color={Accent} />
        <ThemedText type="smallBold" style={{ color: Accent }}>
          {cutoutAvailable
            ? 'Détourage et analyse sur l’appareil'
            : 'Analyse sur l’appareil'}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
  },
  engineChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 999,
  },
});
