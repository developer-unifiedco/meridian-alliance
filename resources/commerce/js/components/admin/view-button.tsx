import { Link } from '@inertiajs/react';
import { Eye } from 'lucide-react';
import { AdminTooltipContent } from '@/components/admin/admin-tooltip';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';

export function ViewButton({
    href,
    label,
    title = label,
    className = '',
}: {
    href: string;
    label: string;
    title?: string;
    className?: string;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Link
                    href={href}
                    aria-label={label}
                    className={`${className} inline-flex size-8 shrink-0 items-center justify-center rounded-full text-admin-muted transition-[transform,background-color,color] duration-150 ease-out hover:bg-admin-ink/15 hover:text-admin-ink active:scale-[0.95] motion-reduce:transform-none`}
                >
                    <Eye aria-hidden="true" className="size-4" />
                </Link>
            </TooltipTrigger>
            <AdminTooltipContent>{title}</AdminTooltipContent>
        </Tooltip>
    );
}
