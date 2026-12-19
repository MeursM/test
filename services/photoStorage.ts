export interface MatchPhotos {
  id: string;
  startPhoto?: string;
  endPhoto?: string;
  updatedAt: number;
  player1?: string;
  player2?: string;
  date?: string; // YYYY-MM-DD
}

export interface PhotoMatchRef {
  id: string | number;
  photoKey?: string;
  player1?: string;
  player2?: string;
  date?: string;
}

const DB_NAME = 'battleforge_photos_v1';
const DB_VERSION = 1;
const STORE_NAME = 'match_photos';
export const DRAFT_PHOTO_ID = '__current_draft__';

const normalizeDate = (raw?: string): string => {
  if (!raw) return '';
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-CA');
  }
  return '';
};

const openDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Photo storage is not supported in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open photo database.'));
  });
};

const getById = async (id: string): Promise<MatchPhotos | null> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve((req.result as MatchPhotos) || null);
    req.onerror = () => reject(req.error || new Error('Failed to read photo record.'));
  });
};

const getAllRecords = async (): Promise<MatchPhotos[]> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as MatchPhotos[]) || []);
    req.onerror = () => reject(req.error || new Error('Failed to list photo records.'));
  });
};

const putRecord = async (record: MatchPhotos): Promise<void> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to save photo record.'));
  });
};

const deleteById = async (id: string): Promise<void> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to delete photo record.'));
  });
};

export const compressImageFile = (
  file: File,
  maxDimension = 1280,
  initialQuality = 0.76
): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (!width || !height) {
          reject(new Error('Could not read image dimensions.'));
          return;
        }

        const scale = Math.min(1, maxDimension / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to process image on this device.'));
          return;
        }

        ctx.fillStyle = '#0B0D11';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const qualities = [initialQuality, 0.62, 0.5];
        let result = canvas.toDataURL('image/jpeg', qualities[0]);
        for (let i = 1; i < qualities.length && result.length > 350_000; i++) {
          result = canvas.toDataURL('image/jpeg', qualities[i]);
        }

        resolve(result);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to compress image.'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load the selected image.'));
    };

    img.src = objectUrl;
  });
};

export const getDraftPhotos = async (): Promise<{ startPhoto?: string; endPhoto?: string }> => {
  try {
    const rec = await getById(DRAFT_PHOTO_ID);
    return {
      startPhoto: rec?.startPhoto,
      endPhoto: rec?.endPhoto
    };
  } catch {
    return {};
  }
};

export const saveDraftPhoto = async (
  slot: 'start' | 'end',
  dataUrl: string | null
): Promise<void> => {
  await saveMatchPhoto(DRAFT_PHOTO_ID, slot, dataUrl);
};

export const clearDraftPhotos = async (): Promise<void> => {
  try {
    await deleteById(DRAFT_PHOTO_ID);
  } catch {
    // Ignore missing draft
  }
};

export const saveMatchPhoto = async (
  matchId: string,
  slot: 'start' | 'end',
  dataUrl: string | null,
  meta?: { player1?: string; player2?: string; date?: string }
): Promise<void> => {
  const existing = (await getById(matchId)) || {
    id: matchId,
    updatedAt: Date.now()
  };

  const next: MatchPhotos = {
    ...existing,
    id: matchId,
    updatedAt: Date.now(),
    ...(meta?.player1 !== undefined ? { player1: meta.player1 } : {}),
    ...(meta?.player2 !== undefined ? { player2: meta.player2 } : {}),
    ...(meta?.date !== undefined ? { date: normalizeDate(meta.date) } : {})
  };

  if (slot === 'start') {
    if (dataUrl) next.startPhoto = dataUrl;
    else delete next.startPhoto;
  } else {
    if (dataUrl) next.endPhoto = dataUrl;
    else delete next.endPhoto;
  }

  if (!next.startPhoto && !next.endPhoto) {
    await deleteById(matchId);
    return;
  }

  await putRecord(next);
};

export const archiveDraftPhotos = async (
  matchId: string,
  meta?: { player1?: string; player2?: string; date?: string }
): Promise<boolean> => {
  try {
    const draft = await getById(DRAFT_PHOTO_ID);
    if (!draft || (!draft.startPhoto && !draft.endPhoto)) {
      return false;
    }

    const archived: MatchPhotos = {
      id: matchId,
      startPhoto: draft.startPhoto,
      endPhoto: draft.endPhoto,
      updatedAt: Date.now(),
      player1: meta?.player1?.trim(),
      player2: meta?.player2?.trim(),
      date: normalizeDate(meta?.date)
    };

    await putRecord(archived);
    await deleteById(DRAFT_PHOTO_ID);
    return true;
  } catch {
    return false;
  }
};

export const getPhotosForMatch = async (match: PhotoMatchRef): Promise<MatchPhotos | null> => {
  try {
    if (match.photoKey) {
      const byKey = await getById(match.photoKey);
      if (byKey) return byKey;
    }

    const byId = await getById(String(match.id));
    if (byId) return byId;

    const p1 = String(match.player1 || '').trim().toLowerCase();
    const p2 = String(match.player2 || '').trim().toLowerCase();
    const matchDate = normalizeDate(match.date);

    if (!p1 || !p2 || !matchDate) return null;

    const all = await getAllRecords();
    const candidates = all.filter(rec => {
      if (rec.id === DRAFT_PHOTO_ID) return false;
      if (!rec.startPhoto && !rec.endPhoto) return false;
      const rp1 = String(rec.player1 || '').trim().toLowerCase();
      const rp2 = String(rec.player2 || '').trim().toLowerCase();
      return rp1 === p1 && rp2 === p2 && rec.date === matchDate;
    });

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return candidates[0];
  } catch {
    return null;
  }
};
