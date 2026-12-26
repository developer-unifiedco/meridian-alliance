import { Dialog, DialogBackdrop, DialogContent } from '@ui-sdk/react/dialog';
import type { ReactNode } from 'react';

type AdminModalProps = {
    open: boolean;
    onClose: () => void;
    ariaLabel: string;
    maxWidthClass?: string;
    className?: string;
    closeOnOutsidePress?: boolean;
    children: ReactNode;
};

export function AdminModal({
    open,
    onClose,
    ariaLabel,
    maxWidthClass = 'max-w-lg',
    className = '',
    closeOnOutsidePress,
    children,
}: AdminModalProps) {
    return (
        <Dialog
            open={open}
            closeOnOutsidePress={closeOnOutsidePress}
            onOpenChange={(next) => {
                if (!next) onClose();
            }}
        >
            <DialogBackdrop className="admin-modal-backdrop" />
            <DialogContent
                aria-label={ariaLabel}
                initialFocus="content"
                className={`admin-glass-dialog fixed inset-0 z-[61] m-auto flex h-fit max-h-[88dvh] w-[calc(100%-2rem)] flex-col overflow-hidden ${maxWidthClass} ${className}`}
            >
                {children}
            </DialogContent>
        </Dialog>
    );
}
