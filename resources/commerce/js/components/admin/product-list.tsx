import { Search } from 'lucide-react';

export const productListClass =
    'admin-glass-card flex min-h-0 flex-1 flex-col overflow-hidden p-5';
export const productListToolbarClass =
    'flex shrink-0 flex-wrap items-center gap-2.5 pb-4';
export const productListHeadClass =
    'admin-data-list-head text-admin-muted hidden shrink-0 items-center gap-3 px-4 py-2.5 text-[14px] font-semibold lg:grid';
export const productListRowsClass =
    'admin-data-list min-h-0 flex-1 space-y-2 overflow-y-auto pr-1';
export const productListRowClass =
    'admin-data-row border-admin-line bg-admin-ink/[0.055] hover:border-admin-muted hover:bg-admin-ink/[0.1] grid grid-cols-1 items-center gap-3 rounded-[16px] border px-4 py-2.5 transition-[background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]';
export const productListFilterClass =
    'admin-glass-input h-10 rounded-full px-3.5 text-[13px]';
export const productListPrimaryClass =
    'admin-btn-primary bg-admin-accent text-admin-on-accent flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-[13px] font-medium shadow-[0_6px_18px_rgba(79,162,255,0.3)] transition-transform active:scale-[0.97]';
export const productListActionClass =
    'hover:bg-admin-ink/15 flex size-8 cursor-pointer items-center justify-center rounded-full transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.95]';

export function ProductListSearch({
    label,
    placeholder,
    value,
    onChange,
    onSubmit,
}: {
    label: string;
    placeholder: string;
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
}) {
    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
            }}
            className="admin-glass-input focus-field flex h-10 min-w-0 basis-full items-center gap-2.5 rounded-full px-4 sm:min-w-[240px] sm:flex-1"
        >
            <button
                type="submit"
                aria-label={label}
                className="text-admin-subtle hover:text-admin-ink flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full"
            >
                <Search aria-hidden="true" className="size-4" />
            </button>
            <input
                type="search"
                name="search"
                aria-label={label}
                autoComplete="off"
                value={value}
                onChange={(event) => onChange(event.currentTarget.value)}
                placeholder={placeholder}
                className="placeholder:text-admin-subtle w-full min-w-0 bg-transparent text-[14px] font-medium outline-none"
            />
        </form>
    );
}

export function ProductListStatus({
    active,
    activeLabel = 'Active',
}: {
    active: boolean;
    activeLabel?: string;
}) {
    return (
        <span
            className={`border-admin-line inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold ${
                active
                    ? 'bg-admin-ink/12 text-admin-ink'
                    : 'bg-admin-ink/[0.06] text-admin-subtle'
            }`}
        >
            <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${active ? 'bg-admin-positive' : 'bg-admin-ink/45'}`}
            />
            {active ? activeLabel : 'Hidden'}
        </span>
    );
}
