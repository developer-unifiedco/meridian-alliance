import { Button } from '@ui-sdk/react/button';
import { Bell } from 'lucide-react';
import { useId } from 'react';
import { useBrowserPush } from '@/hooks/use-browser-push';
import { customerPush, type PushDeviceState } from '@/lib/browser-push';

const descriptions: Record<PushDeviceState['mode'], string> = {
    checking: 'Checking this browser…',
    unsupported: 'Browser notifications are unavailable on this device or connection.',
    install: 'On iPhone or iPad, open this site from your Home Screen to enable notifications.',
    unavailable: 'Browser notifications are currently unavailable.',
    blocked: 'Allow notifications in your browser settings, then reload this page.',
    conflict: 'Another account has enabled notifications in this browser.',
    error: 'Couldn’t check browser settings.',
    off: 'Off on this browser.',
    enabled: 'On for this browser.',
};

const compactDescriptions = {
    checking: 'Checking…',
    unsupported: 'Unavailable in this browser',
    install: 'Open from your Home Screen to turn on',
    unavailable: 'Currently unavailable',
    blocked: 'Blocked in browser settings',
    conflict: 'Already enabled for another account',
    error: '',
    off: '',
    enabled: '',
} satisfies Record<PushDeviceState['mode'], string>;

export function BrowserNotificationSettings({
    publicKey,
    admin = false,
    compact = false,
}: {
    publicKey: string | null;
    admin?: boolean;
    compact?: boolean;
}) {
    const heading = useId();
    const { state, pending, message, refresh, changeSubscription } = useBrowserPush(
        publicKey,
        admin ? undefined : customerPush,
    );
    const actionClass = admin
        ? 'admin-glass-pill min-h-11 rounded-xl px-3.5 text-sm font-semibold text-admin-ink enabled:hover:bg-admin-ink/10'
        : 'text-link inline-flex min-h-11 items-center disabled:opacity-60';
    const enabled = state.mode === 'enabled';

    if (compact) {
        const canToggle = state.mode === 'off' || enabled;
        return (
            <div className="order-delivery-updates">
                <Bell aria-hidden="true" />
                <span role="status">
                    {enabled ? 'Delivery updates are on' : 'Get delivery updates'}
                </span>
                <span aria-hidden="true" className="order-update-separator">
                    ·
                </span>
                {canToggle && (
                    <Button
                        type="button"
                        className="order-inline-action"
                        disabled={pending !== null}
                        onClick={() => void changeSubscription()}
                    >
                        {enabled ? 'Turn off' : 'Turn on'}
                    </Button>
                )}
                {state.mode === 'error' && (
                    <Button type="button" className="order-inline-action" onClick={refresh}>
                        Try again
                    </Button>
                )}
                <span role="status" className="empty:hidden">
                    {message || (pending ? 'Updating…' : compactDescriptions[state.mode])}
                </span>
            </div>
        );
    }

    return (
        <section
            className={
                admin
                    ? 'admin-glass-card rounded-xl p-4 sm:p-5'
                    : 'rounded-xl border border-nm-line bg-nm-paper p-4 sm:p-6'
            }
            aria-labelledby={heading}
        >
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
                <div className="min-w-0">
                    <h2
                        id={heading}
                        className={`flex items-center gap-2 ${admin ? 'text-base font-semibold text-admin-ink' : '[font-family:Georgia,serif]! text-xl'}`}
                    >
                        <Bell aria-hidden="true" className="size-4 shrink-0" />
                        Browser notifications
                    </h2>
                    <p className={`mt-2 text-sm ${admin ? 'text-admin-muted' : 'text-nm-muted'}`}>
                        {admin
                            ? 'Get alerts for new tickets, customer replies, and store activity.'
                            : 'Get alerts for support updates, unsuccessful deliveries, and completed refunds.'}
                    </p>
                    <p role="status" className="mt-1 text-sm">
                        {message ||
                            (pending
                                ? 'Updating browser notifications…'
                                : descriptions[state.mode])}
                    </p>
                </div>
                {(state.mode === 'off' || state.mode === 'enabled') && (
                    <Button
                        className={actionClass}
                        type="button"
                        disabled={pending !== null}
                        onClick={() => void changeSubscription()}
                    >
                        {enabled ? 'Turn off on this browser' : 'Enable on this browser'}
                    </Button>
                )}
                {state.mode === 'error' && (
                    <Button className={actionClass} type="button" onClick={refresh}>
                        Try again
                    </Button>
                )}
            </div>
        </section>
    );
}
