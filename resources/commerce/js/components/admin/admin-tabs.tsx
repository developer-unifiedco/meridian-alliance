import {
    TabsIndicator,
    TabsList,
    TabsPanel,
    TabsTab,
} from '@ui-sdk/react/tabs';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function AdminTabsList({
    className,
    children,
    ...props
}: Omit<ComponentProps<typeof TabsList>, 'children'> & {
    children: ReactNode;
}) {
    return (
        <TabsList
            {...props}
            className={cn('admin-segment-group admin-tabs-list', className)}
        >
            <TabsIndicator className="admin-tabs-indicator" />
            {children}
        </TabsList>
    );
}

export function AdminTab({
    className,
    ...props
}: ComponentProps<typeof TabsTab>) {
    return (
        <TabsTab
            {...props}
            className={cn('admin-segment-btn admin-tab', className)}
        />
    );
}

export function AdminTabsPanel({
    className,
    ...props
}: ComponentProps<typeof TabsPanel>) {
    return (
        <TabsPanel {...props} className={cn('admin-tabs-panel', className)} />
    );
}
