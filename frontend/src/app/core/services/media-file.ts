import { t } from '../i18n/i18n';
import { identify, shrinkImage } from './image-resize';

const PHOTO_BYTES = 5 * 1024 * 1024;
const VIDEO_BYTES = 50 * 1024 * 1024;

/** Fichier que le serveur n'accepterait pas ; le message est déjà traduit. */
export class MediaRefused extends Error {}

/** Photo ou vidéo prête à partir : type complété, photo réduite. Refuse ce que le serveur n'accepterait pas. */
export async function prepareMedia(picked: File): Promise<File> {
  let file = await identify(picked);
  if (!/^(image|video)\//.test(file.type)) throw new MediaRefused(t('Ce fichier n’est ni une image ni une vidéo.'));
  if (file.type.startsWith('image/')) {
    file = await shrinkImage(file);
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new MediaRefused(t('Format de photo non reconnu. Choisissez une photo JPG ou PNG.'));
    if (file.size > PHOTO_BYTES) throw new MediaRefused(t('Photo trop lourde (5 Mo maximum).'));
  } else if (file.size > VIDEO_BYTES) throw new MediaRefused(t('Vidéo trop lourde (50 Mo maximum).'));
  return file;
}
