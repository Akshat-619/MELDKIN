import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { storage } from './firebase';

export const MAX_POST_IMAGES = 20;
export const MAX_VIDEO_DURATION_SEC = 300; // 5 minutes
export const MAX_VIDEO_BYTES = 120 * 1024 * 1024; // 120 MB

export interface CompressImageOptions {
  maxDim?: number;
  targetMaxChars?: number;
  initialQuality?: number;
}

const loadImageElement = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode this image file.'));
    img.src = src;
  });

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

/**
 * Resize and compress an image file into a JPEG data URL that stays strictly
 * under the Firestore document/subcollection field limit.
 */
export async function compressImageToDataUrl(
  file: File,
  opts: CompressImageOptions = {}
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a supported image file.`);
  }

  const targetMaxChars = opts.targetMaxChars ?? 320_000;
  let maxDim = opts.maxDim ?? 1080;
  const startQuality = opts.initialQuality ?? 0.78;
  const qualities = [startQuality, 0.64, 0.52, 0.4, 0.3];

  const sourceUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(sourceUrl);

  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;

  for (let pass = 0; pass < 3; pass++) {
    const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not available in this browser.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= targetMaxChars) {
        return dataUrl;
      }
    }

    maxDim = Math.max(360, Math.round(maxDim * 0.72));
  }

  throw new Error(
    `"${file.name}" is still too large after compression. Try a smaller photo.`
  );
}

/**
 * Read the duration (in seconds) of a local video file using metadata only.
 */
export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('video/')) {
      reject(new Error(`"${file.name}" is not a supported video file.`));
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Could not read video duration. Try an MP4 or WebM file.'));
    }, 12_000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = video.duration;
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Could not determine video length. Try an MP4 or WebM file.'));
        return;
      }
      resolve(duration);
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new Error('Could not load this video format. Try an MP4 or WebM file.'));
    };

    video.src = url;
  });
}

export function formatVideoDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function validateVideoFile(file: File, durationSec: number): void {
  if (!file.type.startsWith('video/')) {
    throw new Error('Please choose a valid video file (MP4, WebM, or MOV).');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error(
      `Video is too large (${Math.round(file.size / (1024 * 1024))} MB). Max size is 120 MB.`
    );
  }
  if (durationSec > MAX_VIDEO_DURATION_SEC + 0.5) {
    throw new Error(
      `Video is ${formatVideoDuration(durationSec)}. Videos can be up to 5:00 long.`
    );
  }
}

/**
 * Upload a validated video file (<= 5 min, <= 120 MB) to Firebase Storage.
 */
export function uploadVideoToStorage(
  uid: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'video.mp4';
    const path = `posts/${uid}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, path);

    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'video/mp4',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.min(99, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          onProgress(pct);
        }
      },
      (err: unknown) => {
        const code = (err as { code?: string })?.code || '';
        if (
          code === 'storage/unauthorized' ||
          code === 'storage/unauthenticated'
        ) {
          reject(
            new Error(
              'Video upload is blocked by Firebase Storage rules. Enable Firebase Storage with signed-in read/write rules in the Firebase Console.'
            )
          );
          return;
        }
        if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
          reject(
            new Error(
              'Firebase Storage is not enabled yet for this project. Turn on Storage in the Firebase Console to upload videos.'
            )
          );
          return;
        }
        if (code === 'storage/retry-limit-exceeded') {
          reject(
            new Error(
              'Video upload timed out. Check your connection and make sure Firebase Storage is enabled.'
            )
          );
          return;
        }
        reject(new Error('Could not upload this video right now. Please try again.'));
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(downloadUrl);
        } catch {
          reject(new Error('Video uploaded, but could not load its playback URL.'));
        }
      }
    );
  });
}
