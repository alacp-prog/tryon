import { requireOptionalNativeModule } from 'expo';
import { TurboModuleRegistry } from 'react-native';

import { TRYON_CUTOUT_MODULE_NAME } from '../../modules/tryon-cutout';

/** Native modules this app needs; they only exist in a binary built after they were installed. */
export const NATIVE_MODULES = {
  sqlite: 'ExpoSQLite',
  imagePicker: 'ExponentImagePicker',
  camera: 'ExpoCamera',
  pose: 'ExpoMediaPipePose',
  /** US19 : détourage sur l'appareil (module local modules/tryon-cutout). */
  cutout: TRYON_CUTOUT_MODULE_NAME,
} as const;

/** Libraries that register a React Native TurboModule instead of an Expo module. */
export const TURBO_MODULES = {
  /** US20 : @shopify/react-native-skia (éditeur de détourage). */
  skia: 'RNSkiaModule',
} as const;

export type NativeModuleKey = keyof typeof NATIVE_MODULES | keyof typeof TURBO_MODULES;

function isTurboModuleKey(key: NativeModuleKey): key is keyof typeof TURBO_MODULES {
  return key in TURBO_MODULES;
}

export function isNativeModuleAvailable(key: NativeModuleKey): boolean {
  // react-native-web has no TurboModuleRegistry.
  if (isTurboModuleKey(key)) return TurboModuleRegistry?.get(TURBO_MODULES[key]) != null;
  return requireOptionalNativeModule(NATIVE_MODULES[key]) != null;
}

export const OUTDATED_BUILD_MESSAGE =
  'Cette version de l’application ne contient pas tous les modules natifs. Installez le dernier build de développement (EAS) puis relancez.';
