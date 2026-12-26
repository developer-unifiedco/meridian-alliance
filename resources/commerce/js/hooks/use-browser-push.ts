import { useEffect, useState } from 'react';
import {
    inspectPushDevice,
    PushDeviceConflict,
    removePushDevice,
    savePushDevice,
    subscribeToPush,
    type PushDeviceState,
} from '@/lib/browser-push';

export function useBrowserPush(
    publicKey: string | null,
    config?: Parameters<typeof inspectPushDevice>[1],
    active = true,
) {
    const [state, setState] = useState<PushDeviceState>({ mode: 'checking' });
    const [attempt, setAttempt] = useState(0);
    const [pending, setPending] = useState<'enabling' | 'disabling' | null>(
        null,
    );
    const [message, setMessage] = useState('');

    useEffect(() => {
        if (!active) return;

        let current = true;
        void inspectPushDevice(publicKey, config).then(
            (device) => {
                if (current) setState(device);
            },
            () => {
                if (current) setState({ mode: 'error' });
            },
        );
        return () => {
            current = false;
        };
    }, [active, publicKey, config, attempt]);

    function refresh() {
        setState({ mode: 'checking' });
        setMessage('');
        setAttempt((count) => count + 1);
    }

    async function changeSubscription() {
        if (
            pending ||
            (state.mode !== 'enabled' && (state.mode !== 'off' || !publicKey))
        )
            return;
        const enable = state.mode === 'off';
        setPending(enable ? 'enabling' : 'disabling');
        setMessage('');
        let subscription = state.subscription;

        try {
            if (state.mode === 'enabled') {
                await removePushDevice(state.subscription, config);
                await state.subscription.unsubscribe().catch(() => false);
                setState(
                    publicKey
                        ? {
                              mode: 'off',
                              registration: state.registration,
                              subscription: null,
                          }
                        : { mode: 'unavailable' },
                );
                setMessage('Notifications turned off for this device.');
            } else if (publicKey) {
                subscription ??= await subscribeToPush(
                    state.registration,
                    publicKey,
                );
                await savePushDevice(subscription, config);
                setState({ ...state, mode: 'enabled', subscription });
            }
        } catch (failure) {
            if (failure instanceof PushDeviceConflict) {
                setState({ mode: 'conflict' });
            } else if (enable && Notification.permission === 'denied') {
                setState({ mode: 'blocked' });
            } else {
                if (state.mode === 'off') setState({ ...state, subscription });
                setMessage(
                    enable
                        ? 'Couldn’t enable notifications. Try again.'
                        : 'Couldn’t turn off notifications. Try again.',
                );
            }
        } finally {
            setPending(null);
        }
    }

    return { state, pending, message, refresh, changeSubscription };
}
