import { router } from '@inertiajs/react';
import { useEffect } from 'react';

export function useWarehouseDraft(isDirty: boolean, processing: boolean) {
    useEffect(
        () => router.on('before', ({ detail: { visit } }) => {
            if (visit.url.pathname !== '/admin/warehouse-preference') return;
            if (processing) return false;
            if (isDirty) return window.confirm('Discard unsaved changes and switch warehouses?');
        }),
        [isDirty, processing],
    );
}
