import type { StorageAdapter } from '../types';

const databaseName = 'solyield-localization';
const storeName = 'records';
let databasePromise: Promise<IDBDatabase> | undefined;

function database(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB.'));
  });
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB operation failed.'));
  });
}

export const indexedDbStorage: StorageAdapter = {
  async get<T>(key: string) {
    const db = await database();
    const record = await requestResult<{ key: string; value: T } | undefined>(db.transaction(storeName).objectStore(storeName).get(key));
    return record?.value;
  },
  async set<T>(key: string, value: T) {
    const db = await database();
    await requestResult(db.transaction(storeName, 'readwrite').objectStore(storeName).put({ key, value }));
  },
  async remove(key: string) {
    const db = await database();
    await requestResult(db.transaction(storeName, 'readwrite').objectStore(storeName).delete(key));
  },
};

