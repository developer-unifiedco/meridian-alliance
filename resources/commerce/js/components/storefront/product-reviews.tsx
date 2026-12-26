import { useForm, usePage } from '@inertiajs/react';
import { ChevronDown, Star } from 'lucide-react';
import { useState, type FormEvent, type Ref } from 'react';
import { CataloguePagination } from './catalogue-pagination';

type Review = { rating: number; body: string | null };

export type ProductReviewsData = {
    count: number;
    average: number | null;
    items: (Review & { id: number; date: string })[];
    page: number;
    lastPage: number;
    canReview: boolean;
    own: Review | null;
};

const reviewDate = new Intl.DateTimeFormat('en-QA', {
    dateStyle: 'medium',
    timeZone: 'UTC',
});

export function ratingCount(count: number) {
    return `${count} ${count === 1 ? 'rating' : 'ratings'}`;
}

export function ProductReviews({
    href,
    variantId,
    reviews,
    panelRef,
}: {
    href: string;
    variantId?: number;
    reviews: ProductReviewsData;
    panelRef: Ref<HTMLDetailsElement>;
}) {
    const { url } = usePage();
    const [editing, setEditing] = useState(false);
    const [saved, setSaved] = useState(false);
    const form = useForm({
        rating: reviews.own?.rating ?? 0,
        body: reviews.own?.body ?? '',
        variant: variantId ?? null,
    });
    const [initiallyOpen] = useState(
        () =>
            url.includes('reviews_page=') ||
            (typeof window !== 'undefined' &&
                window.location.hash === '#product-reviews'),
    );

    function publish(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.transform((data) => ({ ...data, variant: variantId ?? null }));
        form.post(`${href}/review`, {
            preserveScroll: true,
            onSuccess: () => {
                setEditing(false);
                setSaved(true);
                document
                    .getElementById('product-reviews-summary')
                    ?.focus({ preventScroll: true });
            },
        });
    }

    return (
        <details
            id="product-reviews"
            data-translation-private=""
            ref={panelRef}
            open={initiallyOpen || undefined}
        >
            <summary id="product-reviews-summary">
                <div className="product-detail-review-heading">
                    <span>Reviews &amp; ratings</span>
                    <small>
                        {reviews.count
                            ? `${reviews.average?.toFixed(1)} out of 5 · ${ratingCount(reviews.count)}`
                            : 'No ratings yet'}
                    </small>
                </div>
                <ChevronDown aria-hidden="true" />
            </summary>
            <div className="product-detail-review-content">
                {reviews.items.length ? (
                    <ul className="product-detail-review-list">
                        {reviews.items.map((review) => (
                            <li key={review.id}>
                                <div className="product-detail-review-meta">
                                    <strong className="product-detail-review-stars">
                                        <Star aria-hidden="true" />
                                        {review.rating} / 5
                                    </strong>
                                    <span>Verified purchase</span>
                                    <time dateTime={review.date}>
                                        {reviewDate.format(
                                            new Date(review.date),
                                        )}
                                    </time>
                                </div>
                                {review.body && <p>{review.body}</p>}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p>No reviews yet.</p>
                )}
                <CataloguePagination
                    label="Review pages"
                    anchor="#product-reviews"
                    pages={{
                        current_page: reviews.page,
                        last_page: reviews.lastPage,
                        prev_page_url: null,
                        next_page_url: null,
                    }}
                    pageUrl={(page) =>
                        `${href}?${new URLSearchParams({ reviews_page: String(page), ...(variantId ? { variant: String(variantId) } : {}) })}`
                    }
                />
                {reviews.canReview && !editing && (
                    <button
                        type="button"
                        className="product-detail-review-action"
                        onClick={() => {
                            setEditing(true);
                            setSaved(false);
                            requestAnimationFrame(() =>
                                document
                                    .querySelector<HTMLInputElement>(
                                        '#product-review-form input[type="radio"]:checked, #product-review-form input[type="radio"]',
                                    )
                                    ?.focus(),
                            );
                        }}
                    >
                        {reviews.own ? 'Edit your review' : 'Write a review'}
                    </button>
                )}
                {reviews.canReview && editing && (
                    <form
                        id="product-review-form"
                        className="product-detail-review-form"
                        onSubmit={publish}
                    >
                        <fieldset disabled={form.processing}>
                            <legend>Your rating</legend>
                            <div className="product-detail-review-options">
                                {[1, 2, 3, 4, 5].map((rating) => (
                                    <label className="focus-field" key={rating}>
                                        <input
                                            className="sr-only"
                                            type="radio"
                                            name="rating"
                                            required
                                            value={rating}
                                            checked={
                                                form.data.rating === rating
                                            }
                                            onChange={() =>
                                                form.setData('rating', rating)
                                            }
                                        />
                                        <Star aria-hidden="true" />
                                        {rating}
                                        <span className="sr-only">
                                            {' '}
                                            {rating === 1 ? 'star' : 'stars'}
                                        </span>
                                    </label>
                                ))}
                            </div>
                            {form.errors.rating && (
                                <p role="alert">{form.errors.rating}</p>
                            )}
                            <label htmlFor="product-review-body">
                                Your review (optional)
                            </label>
                            <textarea
                                id="product-review-body"
                                name="body"
                                rows={3}
                                maxLength={1200}
                                value={form.data.body}
                                onChange={(event) =>
                                    form.setData('body', event.target.value)
                                }
                            />
                            {form.errors.body && (
                                <p role="alert">{form.errors.body}</p>
                            )}
                        </fieldset>
                        <button
                            type="submit"
                            className="product-detail-review-action"
                            disabled={form.processing}
                        >
                            {form.processing ? 'Publishing…' : 'Publish review'}
                        </button>
                    </form>
                )}
                {saved && <p role="status">Your review was published.</p>}
            </div>
        </details>
    );
}
