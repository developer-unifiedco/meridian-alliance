import { usePage } from '@inertiajs/react';
import {
    Dialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@ui-sdk/react/dialog';
import { X } from 'lucide-react';
import { useState } from 'react';
import googleSignInButton from '@/storefront/google-sign-in.png';

type SignInPrompt = { checkout: boolean; error: string | null };

export function CustomerSignInDialog({
    container,
}: {
    container: HTMLDialogElement | null;
}) {
    const { flash, props } = usePage<{
        googleSignIn: { available: boolean; redirect: string };
    }>();
    const prompt = flash?.customerSignIn as SignInPrompt | undefined;
    const [dismissedPrompt, setDismissedPrompt] = useState<SignInPrompt>();
    if (!prompt) return null;

    const { available, redirect } = props.googleSignIn;
    const googleButton = (
        <img
            src={googleSignInButton}
            width={198}
            height={44}
            alt="Sign in with Google"
        />
    );

    return (
        <Dialog
            container={container}
            open={prompt !== dismissedPrompt}
            onOpenChange={(open) => {
                if (!open) setDismissedPrompt(prompt);
            }}
        >
            <DialogBackdrop className="customer-sign-in-backdrop" />
            <DialogContent
                className="customer-sign-in-dialog"
                initialFocus={
                    available ? '.customer-sign-in-action' : undefined
                }
            >
                <DialogClose
                    className="customer-sign-in-close"
                    aria-label="Close sign-in"
                >
                    <X aria-hidden="true" />
                </DialogClose>
                <DialogTitle>
                    {prompt.checkout
                        ? 'Sign in to check out'
                        : 'Sign in to your account'}
                </DialogTitle>
                <DialogDescription>
                    {prompt.checkout
                        ? 'Your selected items will be ready after you sign in.'
                        : 'Use your Google account to continue.'}
                </DialogDescription>
                {available ? (
                    <a className="customer-sign-in-action" href={redirect}>
                        {googleButton}
                    </a>
                ) : (
                    <button
                        className="customer-sign-in-action"
                        type="button"
                        disabled
                    >
                        {googleButton}
                    </button>
                )}
                {prompt.error ? (
                    <p className="customer-sign-in-message" role="alert">
                        {prompt.error}
                    </p>
                ) : (
                    !available && (
                        <p className="customer-sign-in-message" role="status">
                            Google Sign-In is currently unavailable.
                        </p>
                    )
                )}
            </DialogContent>
        </Dialog>
    );
}
