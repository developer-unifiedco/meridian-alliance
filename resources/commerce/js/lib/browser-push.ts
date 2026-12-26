export type PushDeviceState =
    | {
          mode:
              | 'checking'
              | 'unsupported'
              | 'install'
              | 'unavailable'
              | 'blocked'
              | 'conflict'
              | 'error';
      }
    | {
          mode: 'off';
          registration: ServiceWorkerRegistration;
          subscription: PushSubscription | null;
      }
    | {
          mode: 'enabled';
          registration: ServiceWorkerRegistration;
          subscription: PushSubscription;
      };

export class PushDeviceConflict extends Error {}

const adminPush = {
    endpoint: '/admin/push-subscriptions',
    scope: '/admin',
};

export const customerPush = {
    endpoint: '/customer-push-subscriptions',
    scope: '/my-orders/',
};

export function supportsPush() {
    return (
        window.isSecureContext &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

async function pushRequest(
    endpoint: string,
    method: 'POST' | 'DELETE',
    data: object,
    status = false,
) {
    const token = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith('XSRF-TOKEN='));
    const response = await fetch(`${endpoint}${status ? '/status' : ''}`, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(token && {
                'X-XSRF-TOKEN': decodeURIComponent(
                    token.slice('XSRF-TOKEN='.length),
                ),
            }),
        },
        body: JSON.stringify(data),
    });

    if (response.status === 409) {
        throw new PushDeviceConflict();
    }
    if (!response.ok) {
        throw new Error('Browser notification request failed.');
    }
    return response;
}

async function activeRegistration(
    scope: string,
): Promise<ServiceWorkerRegistration> {
    const registration = await navigator.serviceWorker.register('/commerce-sw.js', {
        scope,
    });
    if (registration.active?.state === 'activated') {
        return registration;
    }

    const worker =
        registration.installing ?? registration.waiting ?? registration.active;
    if (!worker) throw new Error('The notification worker is unavailable.');

    await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(fail, 8000);
        function cleanup() {
            clearTimeout(timer);
            worker?.removeEventListener('statechange', check);
        }
        function fail() {
            cleanup();
            reject(new Error('The notification worker did not start.'));
        }
        function check() {
            if (worker?.state === 'activated') {
                cleanup();
                resolve();
            } else if (worker?.state === 'redundant') {
                fail();
            }
        }
        worker.addEventListener('statechange', check);
        check();
    });

    return registration;
}

export async function inspectPushDevice(
    publicKey: string | null,
    config = adminPush,
): Promise<PushDeviceState> {
    const appleMobile =
        /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        ('standalone' in navigator && navigator.standalone === true);
    if (appleMobile && !standalone && window.isSecureContext) {
        return { mode: 'install' };
    }

    if (!supportsPush()) {
        return { mode: 'unsupported' };
    }

    const registration = await navigator.serviceWorker.getRegistration(
        config.scope,
    );
    const existing =
        registration?.scope === new URL(config.scope, location.origin).href
            ? registration
            : undefined;
    const subscription = await existing?.pushManager.getSubscription();
    if (existing && subscription) {
        if (config === customerPush) void existing.update().catch(() => {});
        const response = await pushRequest(
            config.endpoint,
            'POST',
            { endpoint: subscription.endpoint },
            true,
        );
        const { state } = (await response.json()) as {
            state: 'enabled' | 'off' | 'conflict';
        };
        if (state === 'enabled') {
            return { mode: 'enabled', registration: existing, subscription };
        }
        if (state === 'conflict') {
            return { mode: 'conflict' };
        }
    }

    if (Notification.permission === 'denied') {
        return { mode: 'blocked' };
    }
    if (!publicKey) {
        return { mode: 'unavailable' };
    }

    return {
        mode: 'off',
        registration:
            existing?.active?.state === 'activated'
                ? existing
                : await activeRegistration(config.scope),
        subscription: subscription ?? null,
    };
}

export function subscribeToPush(
    registration: ServiceWorkerRegistration,
    publicKey: string,
) {
    const key = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'));

    return registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(key, (character) =>
            character.charCodeAt(0),
        ),
    });
}

export async function savePushDevice(
    subscription: PushSubscription,
    config = adminPush,
) {
    await pushRequest(config.endpoint, 'POST', subscription.toJSON());
}

export async function removePushDevice(
    subscription: PushSubscription,
    config = adminPush,
) {
    await pushRequest(config.endpoint, 'DELETE', {
        endpoint: subscription.endpoint,
    });
}
