import { useEffect, useState } from 'react';

export type AdminCounts = {
    unread: number;
    orders: number;
    pendingShipment: number;
    inTransit: number;
    supportPending: number;
};

export function useAdminCounts(
    initial: AdminCounts | null | undefined,
    poll: boolean,
) {
    const [snapshot, setSnapshot] = useState<{
        initial: AdminCounts;
        counts: AdminCounts;
    }>();

    useEffect(() => {
        if (!initial || !poll) return;

        const controller = new AbortController();
        let pending = false;
        const refresh = async () => {
            if (pending || document.hidden) return;
            pending = true;
            try {
                const response = await fetch('/admin/notifications/counts', {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                });
                if (!response.ok) return;
                const counts = (await response.json()) as AdminCounts;
                if (!controller.signal.aborted)
                    setSnapshot({ initial, counts });
            } catch {
                // Keep the last counts while the admin is offline.
            } finally {
                pending = false;
            }
        };

        const timer = window.setInterval(refresh, 10_000);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('focus', refresh);

        return () => {
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('focus', refresh);
        };
    }, [initial, poll]);

    return poll && snapshot && snapshot.initial === initial
        ? snapshot.counts
        : initial;
}
