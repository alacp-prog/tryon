import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Accent, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface SearchBarProps {
  value: string;
  onChangeText: (value: string) => void;
  activeFilterCount: number;
  filtersOpen: boolean;
  onToggleFilters: () => void;
}

/** US02 : champ de recherche + bouton d'ouverture des filtres (US03). */
export function SearchBar({
  value,
  onChangeText,
  activeFilterCount,
  filtersOpen,
  onToggleFilters,
}: SearchBarProps) {
  const theme = useTheme();

  return (
    <View style={styles.row}>
      <View style={[styles.field, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="search" size={18} color={theme.textSecondary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Rechercher un vêtement…"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Rechercher un vêtement"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={80}
          style={[styles.input, { color: theme.text }]}
        />
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Effacer la recherche"
            hitSlop={8}
            onPress={() => onChangeText('')}>
            <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Filtres${activeFilterCount ? `, ${activeFilterCount} actifs` : ''}`}
        accessibilityState={{ expanded: filtersOpen }}
        onPress={onToggleFilters}
        style={[
          styles.filterButton,
          { backgroundColor: filtersOpen || activeFilterCount ? Accent : theme.backgroundElement },
        ]}>
        <Ionicons
          name="options-outline"
          size={20}
          color={filtersOpen || activeFilterCount ? '#FFFFFF' : theme.text}
        />
        {activeFilterCount ? <Text style={styles.count}>{activeFilterCount}</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: Spacing.two,
  },
  filterButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
  },
  count: {
    color: '#FFFFFF',
    fontWeight: 700,
    fontSize: 14,
  },
});
