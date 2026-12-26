import { Check } from 'lucide-react';

export function GlassCheckbox({
    checked,
    onChange,
    ariaLabel,
}: {
    checked: boolean;
    onChange: () => void;
    ariaLabel: string;
}) {
    return (
        <button
            type="button"
            data-slot="admin-checkbox"
            role="checkbox"
            aria-checked={checked}
            aria-label={ariaLabel}
            onClick={onChange}
            className={`flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] ${
                checked
                    ? 'border-admin-accent bg-admin-accent text-admin-on-accent shadow-[0_2px_8px_rgba(79,162,255,0.4)]'
                    : 'border-admin-control bg-transparent text-transparent hover:border-admin-muted hover:bg-admin-ink/[0.06]'
            }`}
        >
            <Check className="size-3" strokeWidth={2.75} />
        </button>
    );
}
