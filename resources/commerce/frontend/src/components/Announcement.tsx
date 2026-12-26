export function Announcement({ wholesaleHref = '#wholesale' }: { wholesaleHref?: string }) {
    return (
        <div className="announcement" data-storefront-translate="">
            <div className="page-width announcement-items">
                <button type="button" data-announcement="-1" aria-label="Previous announcement">
                    <svg className="icon" aria-hidden="true">
                        <use href="#icon-chevron-left"></use>
                    </svg>
                </button>
                <a id="announcement-message" href={wholesaleHref} aria-live="polite">
                    Wholesale sweets &amp; snacks for the UAE and export
                </a>
                <button type="button" data-announcement="1" aria-label="Next announcement">
                    <svg className="icon" aria-hidden="true">
                        <use href="#icon-chevron-right"></use>
                    </svg>
                </button>
            </div>
        </div>
    );
}
