import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/**
 * Same contract as the Ionic app's capturePhoto() (which wrapped @capacitor/camera),
 * implemented with Expo modules. Screens don't know which native API is underneath.
 */

export interface CapturedPhoto {
  mimeType: 'image/jpeg';
  dataBase64: string;
  /** Local file, with its size in pixels. */
  uri: string;
  width: number;
  height: number;
}

const MAX_PHOTO_EDGE = 1280;

/** Opens the camera and returns a compressed JPEG, or null if the user cancels. */
export async function capturePhoto(): Promise<CapturedPhoto | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Camera permission denied. Enable it in Settings > Apps > Permissions.');
  }

  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new Error('The camera returned no image.');

  // Resize natively (no canvas in React Native): longest edge 1280px, JPEG 90% (stamping compresses it again).
  const landscape = asset.width >= asset.height;
  const context = ImageManipulator.manipulate(asset.uri);
  context.resize(
    landscape
      ? { width: Math.min(MAX_PHOTO_EDGE, asset.width), height: null }
      : { width: null, height: Math.min(MAX_PHOTO_EDGE, asset.height) },
  );
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  if (!saved.base64) throw new Error('Could not encode the photo.');

  return { mimeType: 'image/jpeg', dataBase64: saved.base64, uri: saved.uri, width: saved.width, height: saved.height };
}
