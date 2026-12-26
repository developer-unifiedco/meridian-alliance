import { router, usePoll } from '@inertiajs/react';
import { useEffect, useRef } from 'react';

export function useOrderUpdates(...only: string[]) {
    const cancelRefresh = useRef<VoidFunction | null>(null);
    const { start, stop } = usePoll(
        5_000,
        () => {
            let cancelThisRefresh: VoidFunction;

            return {
                only,
                preserveUrl: true,
                onCancelToken: ({ cancel }) => {
                    cancelThisRefresh = cancel;
                    cancelRefresh.current = cancel;
                },
                onFinish: () => {
                    if (cancelRefresh.current === cancelThisRefresh) {
                        cancelRefresh.current = null;
                    }
                },
                onHttpException: () => false,
                onNetworkError: () => false,
            };
        },
        { background: 'pause', mode: 'rest' },
    );

    useEffect(() => {
        const visits = new Set<string>();
        const onStart = router.on('start', ({ detail: { visit } }) => {
            if (visit.prefetch || (visit.async && visit.method === 'get')) return;

            visits.add(visit.id);
            stop();
            cancelRefresh.current?.();
        });
        const onFinish = router.on('finish', ({ detail: { visit } }) => {
            if (visits.delete(visit.id) && visits.size === 0) start();
        });

        return () => {
            onStart();
            onFinish();
            cancelRefresh.current?.();
        };
    }, [start, stop]);
}
