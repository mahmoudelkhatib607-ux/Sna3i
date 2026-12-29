/** Plus grand côté d'une photo envoyée (publication, story, message, demande de travaux). */
export const PHOTO_MAX = 1920;
/** Plus grand côté d'une photo de profil. */
export const AVATAR_MAX = 640;

/** En dessous de ce poids, une image déjà aux bonnes dimensions est envoyée telle quelle. */
const LIGHT = 600 * 1024;
/** Images déjà traitées : ne pas les recompresser (perte de qualité). */
const done = new WeakSet<File>();

/**
 * Réduit une photo avant l'envoi : une photo de téléphone de 5 Mo descend à quelques centaines de Ko.
 * Les GIF et WebP (peut-être animés), vidéos et sons sont laissés tels quels, comme toute image que le
 * navigateur ne sait pas lire : le serveur garde le dernier mot sur les formats acceptés.
 */
export async function shrinkImage(file: File, max = PHOTO_MAX): Promise<File> {
  if (done.has(file) || !/^image\/(jpeg|png|heic|heif)$/.test(file.type)) return file;
  let bitmap: ImageBitmap | undefined;
  try {
    // « from-image » applique l'orientation enregistrée par l'appareil photo.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const readable = file.type === 'image/jpeg' || file.type === 'image/png';
    if (ratio === 1 && file.size <= LIGHT && readable) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // WebP garde la transparence des PNG ; un navigateur qui ne sait pas l'écrire rend un PNG.
    const wanted = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, wanted, 0.85));
    if (!blob || (readable && blob.size >= file.size)) return file;

    const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
    const small = new File([blob], `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.${ext}`, { type: blob.type });
    done.add(small);
    return small;
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export function shrinkImages(files: File[], max = PHOTO_MAX): Promise<File[]> {
  return Promise.all(files.map(f => shrinkImage(f, max)));
}
