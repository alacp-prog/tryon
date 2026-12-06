import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Danger, Spacing } from '@/constants/theme';
import { pickImageFile, type PickedFile } from '@/services/admin-image-picker';
import {
  CATEGORY_LABELS,
  PRODUCT_CATEGORIES,
  firstIssueMessage,
  productFormSchema,
  type ProductCategory,
  type ProductFormValues,
} from '@/types/product';

export interface ProductFormInitialValues {
  name: string;
  description: string;
  price: string;
  category: ProductCategory | null;
  imageUrl: string | null;
}

export const EMPTY_PRODUCT_FORM: ProductFormInitialValues = {
  name: '',
  description: '',
  price: '',
  category: null,
  imageUrl: null,
};

interface ProductFormProps {
  initialValues: ProductFormInitialValues;
  submitLabel: string;
  onSubmit: (values: ProductFormValues, image: PickedFile | null) => Promise<void>;
  /** Extra content shown above the submit button (e.g. the active switch in US14). */
  children?: ReactNode;
}

/** Formulaire produit partagé par US12 (ajout) et US13 (modification). */
export function ProductForm({ initialValues, submitLabel, onSubmit, children }: ProductFormProps) {
  const [name, setName] = useState(initialValues.name);
  const [description, setDescription] = useState(initialValues.description);
  const [price, setPrice] = useState(initialValues.price);
  const [category, setCategory] = useState<ProductCategory | null>(initialValues.category);
  const [image, setImage] = useState<PickedFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const previewUri = image?.uri ?? initialValues.imageUrl;

  const chooseImage = async () => {
    try {
      const picked = await pickImageFile();
      if (picked) setImage(picked);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const submit = async () => {
    const parsed = productFormSchema.safeParse({ name, description, price, category });
    if (!parsed.success) {
      setError(firstIssueMessage(parsed.error));
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(parsed.data, image);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'L’enregistrement a échoué.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <FormField label="Nom" value={name} onChangeText={setName} maxLength={120} />
          <FormField
            label="Description"
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={2000}
            style={styles.multiline}
          />
          <FormField
            label="Prix (TND)"
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
          />

          <ThemedText type="smallBold">Catégorie</ThemedText>
          <View style={styles.categories}>
            {PRODUCT_CATEGORIES.map((value) => (
              <Button
                key={value}
                label={CATEGORY_LABELS[value]}
                variant={category === value ? 'primary' : 'secondary'}
                onPress={() => setCategory(value)}
              />
            ))}
          </View>

          <ThemedText type="smallBold">Photo catalogue</ThemedText>
          {previewUri ? (
            <Image source={{ uri: previewUri }} style={styles.preview} contentFit="cover" />
          ) : null}
          <Button
            label={previewUri ? 'Changer la photo' : 'Choisir une photo'}
            variant="secondary"
            onPress={chooseImage}
          />

          {children}

          {error ? (
            <ThemedText type="small" style={{ color: Danger }} accessibilityLiveRegion="polite">
              {error}
            </ThemedText>
          ) : null}
          <Button label={submitLabel} onPress={submit} loading={isSubmitting} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.six * 2,
  },
  multiline: {
    minHeight: 96,
    paddingTop: Spacing.two,
    textAlignVertical: 'top',
  },
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  preview: {
    width: 160,
    aspectRatio: 3 / 4,
    borderRadius: 12,
  },
});
