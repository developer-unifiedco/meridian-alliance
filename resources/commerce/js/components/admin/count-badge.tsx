import { cn } from '@/lib/utils';

export function AdminCountBadge({
    count,
    className,
    showZero = false,
}: {
    count?: number;
    className?: string;
    showZero?: boolean;
}) {
    if (count === undefined || (count === 0 && !showZero)) return null;

    return (
        <span
            aria-hidden="true"
            data-slot="admin-count-badge"
            className={cn(
                'inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-admin-accent px-1 text-[10px] font-semibold text-admin-on-accent tabular-nums',
                className,
            )}
        >
            {count > 99 ? '99+' : count}
        </span>
    );
}
