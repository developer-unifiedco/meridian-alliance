import { activityVisitor } from '../../storefront/activity';
import { Form } from '@inertiajs/react';

type Props = {
    items: { variantId: number; quantity: number }[];
    label: string;
    className: string;
    formClassName?: string;
    disabled?: boolean;
    bagQuote?: {
        country: string;
        currency?: string;
        prices: Record<number, number>;
    };
    onError?: () => void;
    onSuccess?: () => void;
};

export function CheckoutButton({
    items,
    label,
    className,
    formClassName,
    disabled,
    bagQuote,
    onError,
    onSuccess,
}: Props) {
    return (
        <Form
            action="/checkout"
            method="post"
            className={formClassName}
            transform={() => ({
                items,
                from_bag: Boolean(bagQuote),
                ...(bagQuote ? { analytics_visitor: activityVisitor() } : {}),
                ...(bagQuote ? { bag_quote: bagQuote } : {}),
            })}
            options={{
                preserveScroll: (page) => Boolean(page.flash?.customerSignIn),
            }}
            onError={onError}
            onSuccess={(page) => {
                if (!page.flash?.customerSignIn) onSuccess?.();
            }}
        >
            {({ processing, errors }) => (
                <>
                    <button
                        className={className}
                        type="submit"
                        disabled={disabled || processing || items.length === 0}
                    >
                        {processing ? 'Opening checkout…' : label}
                    </button>
                    {Object.values(errors)[0] && (
                        <p
                            className="mt-2 text-sm text-nm-rose-dark"
                            role="alert"
                        >
                            {Object.values(errors)[0]}
                        </p>
                    )}
                </>
            )}
        </Form>
    );
}
