import { router } from 'expo-router';
import { Alert } from 'react-native';

import { EMPTY_PRODUCT_FORM, ProductForm } from '@/components/admin/product-form';
import { createProduct } from '@/services/products';

/** US12 : le responsable ajoute un produit au catalogue. */
export default function NewProductScreen() {
  return (
    <ProductForm
      initialValues={EMPTY_PRODUCT_FORM}
      submitLabel="Enregistrer le produit"
      onSubmit={async (values, image) => {
        const created = await createProduct(
          values,
          image ? { uri: image.uri, mimeType: image.mimeType } : null
        );
        Alert.alert('Produit ajouté', 'Ajoutez maintenant ses couleurs, tailles et stock.', [
          {
            text: 'Plus tard',
            style: 'cancel',
            onPress: () => router.back(),
          },
          {
            text: 'Continuer',
            onPress: () =>
              router.replace({
                pathname: '/admin/products/[id]/variants',
                params: { id: created.id },
              }),
          },
        ]);
      }}
    />
  );
}
