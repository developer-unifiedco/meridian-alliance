self.addEventListener('install', (event) => {
    event.waitUntil(self.skipWaiting());
});

const isCustomer = new URL(self.registration.scope).pathname === '/my-orders/';
const home = isCustomer ? '/my-notifications' : '/admin';
const allowedAreas = isCustomer ? [home, '/my-orders', '/my-support'] : [home];

self.addEventListener('push', (event) => {
    let message = {};
    try {
        message = event.data?.json() ?? {};
    } catch {
        // A malformed payload still needs a visible notification.
    }

    event.waitUntil(
        self.registration.showNotification(
            message.title ||
                (isCustomer
                    ? 'Meridian Alliance'
                    : 'Meridian Alliance Admin'),
            {
                body: message.body,
                icon:
                    message.icon || '/meridian-assets/assets/icons/meridian-192.png',
                data: message.data,
            },
        ),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const fallback = new URL(home, self.location.origin);
    let destination = fallback;

    try {
        const url = new URL(event.notification.data?.url, fallback);
        if (
            url.origin === fallback.origin &&
            allowedAreas.some(
                (area) =>
                    url.pathname === area ||
                    url.pathname.startsWith(`${area}/`),
            )
        ) {
            destination = url;
        }
    } catch {
        // Use the notification area's home when the payload contains an invalid URL.
    }

    event.waitUntil(
        self.clients
            .matchAll({ type: 'window', includeUncontrolled: true })
            .then((windows) => {
                const existing = windows.find(
                    (window) => window.url === destination.href,
                );
                return existing
                    ? existing.focus()
                    : self.clients.openWindow(destination.href);
            }),
    );
});
