const storeName = 'backgrounds';
const imageKey = 'glass';
export const backgroundImageTypes =
    'image/jpeg,image/png,image/webp,image/avif';

function openBackgroundStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('nafeesathul-admin-appearance', 1);
        request.onupgradeneeded = () =>
            request.result.createObjectStore(storeName);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function withBackgroundStore<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
    const database = await openBackgroundStore();
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = database.transaction(storeName, mode);
            const request = operation(transaction.objectStore(storeName));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onabort = () => reject(transaction.error);
            transaction.onerror = () => reject(transaction.error);
        });
    } finally {
        database.close();
    }
}

export async function getGlassBackgroundImage(): Promise<File | undefined> {
    return withBackgroundStore('readonly', (store) => store.get(imageKey));
}

export async function saveGlassBackgroundImage(file: File): Promise<void> {
    const maxBytes = 15 * 1024 * 1024;
    if (
        !backgroundImageTypes.split(',').includes(file.type) ||
        file.size > maxBytes
    ) {
        throw new Error('Choose a JPG, PNG, WebP, or AVIF image up to 15 MB.');
    }

    const image = await createImageBitmap(file).catch(() => {
        throw new Error('This image could not be opened. Choose another file.');
    });
    image.close();

    await withBackgroundStore('readwrite', (store) =>
        store.put(file, imageKey),
    );
}

export async function deleteGlassBackgroundImage(): Promise<void> {
    await withBackgroundStore('readwrite', (store) => store.delete(imageKey));
}
