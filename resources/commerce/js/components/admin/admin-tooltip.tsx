import type { ComponentProps } from 'react';
import { TooltipContent } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function AdminTooltipContent({
    className,
    side = 'top',
    sideOffset = side === 'right' ? 14 : 8,
    ...props
}: ComponentProps<typeof TooltipContent>) {
    return (
        <TooltipContent
            {...props}
            side={side}
            sideOffset={sideOffset}
            showArrow={false}
            className={cn('admin-tooltip', className)}
        />
    );
}
