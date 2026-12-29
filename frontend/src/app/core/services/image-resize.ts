/** Plus grand côté d'une photo envoyée (publication, story, message, demande de travaux). */
export const PHOTO_MAX = 1600;
/** Plus grand côté d'une photo de profil. */
export const AVATAR_MAX = 640;

/** En dessous de ce poids, une image déjà aux bonnes dimensions est envoyée telle quelle. */
const LIGHT = 400 * 1024;
/** Images déjà traitées : ne pas les recompresser (perte de qualité). */
const done = new WeakSet<File>();

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/heic': 'heic',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm'
};

/** Extensions acceptées par le serveur (« photo.jfif », « photo.jpg_large » ne passeraient pas). */
const OK_EXT = /\.(jpe?g|png|webp|gif|mp4|webm|mov|m4v|ogg|oga|mp3|m4a|wav|aac)$/i;

/** Type réel d'une photo ou d'une vidéo, lu dans ses premiers octets. */
async function sniff(file: File): Promise<string> {
  const text = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (text.startsWith('\xFF\xD8')) return 'image/jpeg';
  if (text.startsWith('\x89PNG')) return 'image/png';
  if (text.startsWith('GIF8')) return 'image/gif';
  if (text.startsWith('RIFF') && text.slice(8) === 'WEBP') return 'image/webp';
  if (text.startsWith('\x1A\x45\xDF\xA3')) return 'video/webm';
  if (text.slice(4, 8) !== 'ftyp') return '';
  const brand = text.slice(8);
  return /^(heic|heix|hevc|mif1|msf1)$/.test(brand) ? 'image/heic' : brand === 'qt  ' ? 'video/quicktime' : 'video/mp4';
}

/** Certains téléphones donnent une photo sans type ou sans extension : on les complète, sinon elle serait refusée. */
export async function identify(file: File): Promise<File> {
  const typed = /^(image|video|audio)\/./.test(file.type);
  const named = OK_EXT.test(file.name);
  if (typed && named && file.type !== 'image/jpg') return file;
  try {
    const type = file.type === 'image/jpg' ? 'image/jpeg' : typed ? file.type : await sniff(file);
    if (!EXT[type]) return file;
    return new File([file], named ? file.name : `${file.name.replace(/\.[a-z0-9]{2,5}$/i, '') || 'photo'}.${EXT[type]}`, { type });
  } catch { return file; }
}

/** Lit l'image ; certains navigateurs refusent les très grandes photos par la voie rapide. */
async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    // « from-image » applique l'orientation enregistrée par l'appareil photo.
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: b, width: b.width, height: b.height, close: () => b.close() };
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { URL.revokeObjectURL(url); throw e; }
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  }
}

/**
 * Réduit une photo avant l'envoi : une photo de téléphone de 5 Mo descend à quelques centaines de Ko.
 * Les GIF et WebP (peut-être animés), vidéos et sons sont laissés tels quels, comme toute image que le
 * navigateur ne sait pas lire : le serveur garde le dernier mot sur les formats acceptés.
 */
export async function shrinkImage(file: File, max = PHOTO_MAX): Promise<File> {
  if (done.has(file)) return file;
  file = await identify(file);
  if (!/^image\/(?!gif|webp|svg)/.test(file.type)) return file;
  let bitmap: Awaited<ReturnType<typeof decode>> | undefined;
  try {
    bitmap = await decode(file);
    const ratio = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const readable = file.type === 'image/jpeg' || file.type === 'image/png';
    if (ratio === 1 && file.size <= LIGHT && readable) return file;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap.source, 0, 0, canvas.width, canvas.height);

    // WebP garde la transparence des PNG ; un navigateur qui ne sait pas l'écrire rend un PNG.
    const wanted = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, wanted, 0.8));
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
