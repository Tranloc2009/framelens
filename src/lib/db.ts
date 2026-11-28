import type {
  AnnotationDocument,
  BenchmarkRun,
  FailureCase,
  LabSettings,
  ModelRegistryEntry,
  TrainingJob,
  VideoRecord,
} from '../types/lab';

const DB_NAME = 'framelens_training_lab_v1';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: LabSettings = {
  language: 'vi',
  workerUrl: 'http://127.0.0.1:8765',
  defaultToleranceMs: 150,
  defaultFps: 30,
  datasetVersionTag: 'v0.1.0',
};

type StoreName =
  | 'videos'
  | 'videoBlobs'
  | 'annotations'
  | 'benchmarks'
  | 'failures'
  | 'models'
  | 'trainingJobs'
  | 'settings';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const stores: Array<{ name: StoreName; keyPath: string }> = [
        { name: 'videos', keyPath: 'id' },
        { name: 'videoBlobs', keyPath: 'videoId' },
        { name: 'annotations', keyPath: 'videoId' },
        { name: 'benchmarks', keyPath: 'id' },
        { name: 'failures', keyPath: 'id' },
        { name: 'models', keyPath: 'id' },
        { name: 'trainingJobs', keyPath: 'id' },
        { name: 'settings', keyPath: 'key' },
      ];
      for (const s of stores) {
        if (!db.objectStoreNames.contains(s.name)) {
          db.createObjectStore(s.name, { keyPath: s.keyPath });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function getAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function getOne<T>(storeName: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putOne<T>(storeName: StoreName, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteOne(storeName: StoreName, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const labDb = {
  async loadWorkspace() {
    const [videos, annotationsList, benchmarks, failures, models, trainingJobs, settingsRow] =
      await Promise.all([
        getAll<VideoRecord>('videos'),
        getAll<AnnotationDocument>('annotations'),
        getAll<BenchmarkRun>('benchmarks'),
        getAll<FailureCase>('failures'),
        getAll<ModelRegistryEntry>('models'),
        getAll<TrainingJob>('trainingJobs'),
        getOne<{ key: string; value: LabSettings }>('settings', 'app_settings'),
      ]);

    const annotations: Record<string, AnnotationDocument> = {};
    for (const doc of annotationsList) {
      annotations[doc.videoId] = doc;
    }

    return {
      videos: videos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      annotations,
      benchmarks: benchmarks.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      failures: failures.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      models: models.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      trainingJobs: trainingJobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      settings: { ...DEFAULT_SETTINGS, ...(settingsRow?.value ?? {}) },
    };
  },

  async saveVideo(video: VideoRecord, blob?: Blob): Promise<void> {
    await putOne('videos', video);
    if (blob) {
      await putOne('videoBlobs', { videoId: video.id, blob });
    }
  },

  async getVideoBlob(videoId: string): Promise<Blob | null> {
    const row = await getOne<{ videoId: string; blob: Blob }>('videoBlobs', videoId);
    return row?.blob ?? null;
  },

  async deleteVideo(videoId: string): Promise<void> {
    await Promise.all([
      deleteOne('videos', videoId),
      deleteOne('videoBlobs', videoId),
      deleteOne('annotations', videoId),
    ]);
  },

  async saveAnnotation(doc: AnnotationDocument): Promise<void> {
    await putOne('annotations', doc);
  },

  async saveBenchmark(run: BenchmarkRun): Promise<void> {
    await putOne('benchmarks', run);
  },

  async deleteBenchmark(id: string): Promise<void> {
    await deleteOne('benchmarks', id);
  },

  async saveFailure(failure: FailureCase): Promise<void> {
    await putOne('failures', failure);
  },

  async deleteFailure(id: string): Promise<void> {
    await deleteOne('failures', id);
  },

  async saveModel(model: ModelRegistryEntry): Promise<void> {
    await putOne('models', model);
  },

  async deleteModel(id: string): Promise<void> {
    await deleteOne('models', id);
  },

  async saveTrainingJob(job: TrainingJob): Promise<void> {
    await putOne('trainingJobs', job);
  },

  async saveSettings(settings: LabSettings): Promise<void> {
    await putOne('settings', { key: 'app_settings', value: settings });
  },

  async clearAll(): Promise<void> {
    const db = await openDb();
    const stores: StoreName[] = [
      'videos',
      'videoBlobs',
      'annotations',
      'benchmarks',
      'failures',
      'models',
      'trainingJobs',
    ];
    await Promise.all(
      stores.map(
        (storeName) =>
          new Promise<void>((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).clear();
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          }),
      ),
    );
  },
};
