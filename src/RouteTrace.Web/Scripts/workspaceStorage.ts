import type { ImageTransform } from "./Map/imageTransform.js";
import type { Calibration } from "./Map/imageCalibration.js";

export interface StoredWorkspaceImage {
    version: 1 | 2;
    blob: Blob;
    name: string;
    width: number;
    height: number;
    transform: ImageTransform;
    calibration?: Calibration;
    opacity: number;
}

interface StoredWorkspaceRecord {
    id: string;
    name: string;
    payload: string;
    updatedAt?: number;
    image?: StoredWorkspaceImage | null;
}

interface SavedWorkspaceSummary {
    id: string;
    name: string;
}

const databaseName = "route-trace";
const storeName = "workspaces";

function openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(storeName)) {
                request.result.createObjectStore(storeName, { keyPath: "id" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export async function listWorkspaces(): Promise<SavedWorkspaceSummary[]> {
    const database = await openDatabase();
    try {
        const records = await requestResult(database.transaction(storeName, "readonly").objectStore(storeName).getAll()) as StoredWorkspaceRecord[];
        return records.map(record => ({ id: record.id, name: record.name }))
            .sort((left, right) => left.name.localeCompare(right.name));
    } finally {
        database.close();
    }
}

export async function saveWorkspace(record: StoredWorkspaceRecord): Promise<void> {
    const database = await openDatabase();
    try {
        await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction(storeName, "readwrite");
            const store = transaction.objectStore(storeName);
            const request = store.get(record.id);
            request.onsuccess = () => {
                try { store.put({ ...record, image: request.result?.image, updatedAt: Date.now() }); }
                catch (error) { reject(error); transaction.abort(); }
            };
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error ?? new Error("Workspace save aborted."));
            transaction.onerror = () => reject(transaction.error);
        });
    } finally {
        database.close();
    }
}

export async function loadWorkspaceImage(id: string): Promise<StoredWorkspaceImage | null> {
    const database = await openDatabase();
    try {
        const record = await requestResult(database.transaction(storeName, "readonly").objectStore(storeName).get(id)) as StoredWorkspaceRecord | undefined;
        return record?.image ?? null;
    } finally { database.close(); }
}

export async function saveWorkspaceImage(id: string, image: StoredWorkspaceImage | null): Promise<void> {
    const database = await openDatabase();
    try {
        await new Promise<void>((resolve, reject) => {
            const transaction = database.transaction(storeName, "readwrite");
            const store = transaction.objectStore(storeName);
            const request = store.get(id);
            request.onsuccess = () => {
                const record = request.result as StoredWorkspaceRecord | undefined;
                if (!record) { transaction.abort(); return; }
                try { store.put({ ...record, image, updatedAt: Date.now() }); }
                catch (error) { reject(error); transaction.abort(); }
            };
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error ?? new Error("Workspace no longer exists."));
            transaction.onerror = () => reject(transaction.error);
        });
    } finally { database.close(); }
}

export async function openMostRecentWorkspace(): Promise<string | null> {
    const database = await openDatabase();
    try {
        const records = await requestResult(
            database.transaction(storeName, "readonly").objectStore(storeName).getAll()) as StoredWorkspaceRecord[];
        const mostRecent = records.sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0];
        return mostRecent?.payload ?? null;
    } finally {
        database.close();
    }
}

export async function openWorkspace(id: string): Promise<string | null> {
    const database = await openDatabase();
    try {
        const record = await requestResult(database.transaction(storeName, "readonly").objectStore(storeName).get(id)) as StoredWorkspaceRecord | undefined;
        return record?.payload ?? null;
    } finally {
        database.close();
    }
}

export async function deleteWorkspace(id: string): Promise<void> {
    const database = await openDatabase();
    try {
        await requestResult(database.transaction(storeName, "readwrite").objectStore(storeName).delete(id));
    } finally {
        database.close();
    }
}
