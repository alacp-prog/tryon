import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Accent, Spacing } from '@/constants/theme';
import type { PickedImage } from '@/services/image-picker-service';

interface CameraCaptureProps {
  onClose: () => void;
  onCapture: (image: PickedImage) => void;
}

/**
 * In-app camera (expo-camera). The photo is taken inside the app, so Android
 * never sends it to the background and cannot kill it (which caused the reload).
 */
export function CameraCapture({ onClose, onCapture }: CameraCaptureProps) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [isReady, setIsReady] = useState(false);
  const [isTaking, setIsTaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const takePicture = async () => {
    if (!cameraRef.current || !isReady || isTaking) return;
    setIsTaking(true);
    setError(null);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7, exif: false });
      if (!photo?.uri) throw new Error('empty photo');
      onCapture({ uri: photo.uri, base64: null, width: photo.width, height: photo.height });
    } catch {
      setError('La photo n’a pas pu être prise. Réessayez.');
    } finally {
      setIsTaking(false);
    }
  };

  const flip = () => {
    setIsReady(false);
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  };

  let content: ReactNode;

  if (!permission) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  } else if (!permission.granted) {
    content = (
      <View style={styles.centered}>
        <MaterialCommunityIcons name="camera-off-outline" size={48} color="#fff" />
        <Text style={styles.message}>
          L’application a besoin d’accéder à la caméra pour prendre une photo de votre corps.
        </Text>
        <Pressable
          accessibilityRole="button"
          style={styles.primaryButton}
          onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}>
          <Text style={styles.primaryButtonText}>
            {permission.canAskAgain ? 'Autoriser la caméra' : 'Ouvrir les réglages'}
          </Text>
        </Pressable>
      </View>
    );
  } else {
    content = (
      <>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          mode="picture"
          mirror={facing === 'front'}
          onCameraReady={() => setIsReady(true)}
          onMountError={() => setError('Impossible de démarrer la caméra.')}
        />

        <View style={styles.guide} pointerEvents="none" />

        <View style={styles.bottomBar}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.controls}>
            <View style={styles.sideSlot} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Prendre la photo"
              onPress={takePicture}
              disabled={!isReady || isTaking}
              style={[styles.shutter, (!isReady || isTaking) && styles.disabled]}>
              {isTaking ? <ActivityIndicator color={Accent} /> : <View style={styles.shutterInner} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Changer de caméra"
              onPress={flip}
              style={styles.sideSlot}>
              <MaterialCommunityIcons name="camera-flip-outline" size={32} color="#fff" />
            </Pressable>
          </View>
        </View>
      </>
    );
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.container}>
        {content}
        <SafeAreaView style={styles.topBar} edges={['top']} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer la caméra"
            onPress={onClose}
            style={styles.closeButton}>
            <MaterialCommunityIcons name="close" size={28} color="#fff" />
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  message: {
    color: '#fff',
    textAlign: 'center',
    fontSize: 16,
  },
  primaryButton: {
    backgroundColor: Accent,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.three,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
    marginTop: Spacing.two,
  },
  guide: {
    position: 'absolute',
    top: '12%',
    bottom: '22%',
    left: '18%',
    right: '18%',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.6)',
    borderRadius: 24,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingBottom: 40,
    paddingTop: Spacing.three,
    gap: Spacing.two,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  error: {
    color: '#fff',
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideSlot: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  disabled: {
    opacity: 0.5,
  },
});
