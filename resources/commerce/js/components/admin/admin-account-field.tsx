import { useEffect, useRef, type ReactNode } from 'react';

export const adminAccountInput = 'admin-glass-input min-h-11 w-full rounded-xl px-3.5 text-sm';

export function adminAccountError(id: string, error?: string) {
    return error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {};
}

export function useAdminAccountErrorFocus(errors: Record<string, string | undefined>) {
    const form = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (Object.keys(errors).length) {
            form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        }
    }, [errors]);

    return form;
}

export function AdminAccountField({ id, label, error, children }: {
    id: string;
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <label className="block text-sm font-medium text-admin-ink" htmlFor={id}>{label}</label>
            {children}
            {error && <p id={`${id}-error`} role="alert" className="text-sm text-admin-danger">{error}</p>}
        </div>
    );
}
