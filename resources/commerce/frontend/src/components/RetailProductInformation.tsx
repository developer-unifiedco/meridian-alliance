import { brandProfile } from '../../../js/data/brand-profiles';
import { useStorefrontContent } from '../storefront-translation';
import './retail-product-info.css';

const catalogueFlavours: Record<string, string> = {
    'Parkur Mini – Peanut': 'Peanut',
    'Parkur Mini – Peanut & Hazelnut': 'Peanut & hazelnut',
    'Parkur Mini – Peanut & Puffed Rice': 'Peanut & puffed rice',
    'Parkur Mini – Peanut & Sunflower Seeds': 'Peanut & sunflower seeds',
    'Dolce Villa Citrus Slices': 'Citrus',
};

type Fact = [string, string | number | null | undefined, fallback?: string];

const packageLabel = 'See package label';

function Facts({ rows }: { rows: Fact[] }) {
    return (
        <dl className="retail-product-facts">
            {rows.map(([label, value, fallback]) => {
                const text = typeof value === 'number' ? value : value?.trim() || fallback;
                if (text === undefined) return null;

                return (
                    <div key={label}>
                        <dt>{label}</dt>
                        <dd>{text}</dd>
                    </div>
                );
            })}
        </dl>
    );
}

export function RetailProductInformation({
    name,
    brand,
    brandHref,
    brandDescription,
    category,
    size,
    retailUnit,
    pieces,
    pieceWeight,
    description,
    useCases,
    food = {},
    earliestExpiry,
}: {
    name: string;
    brand?: string;
    brandHref?: string | null;
    brandDescription?: string | null;
    category?: string;
    size?: string;
    retailUnit?: 'piece' | 'pack' | null;
    pieces?: number | null;
    pieceWeight?: string;
    description?: string | null;
    useCases?: string | null;
    food?: Record<string, string>;
    earliestExpiry?: string | null;
}) {
    const expiryDate = earliestExpiry ? new Date(`${earliestExpiry.slice(0, 10)}T00:00:00Z`) : null;
    const expiry =
        expiryDate && Number.isFinite(expiryDate.getTime())
            ? new Intl.DateTimeFormat('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'UTC',
              }).format(expiryDate)
            : null;
    const flavour = food.Flavour || catalogueFlavours[name];
    const language = useStorefrontContent()?.language ?? 'en';
    const profile = brandDescription || (brand && brandProfile(brand, language));

    return (
        <section
            className="retail-product-information"
            aria-labelledby="retail-product-information"
        >
            <h2 id="retail-product-information" tabIndex={-1}>
                Product details
            </h2>
            <div className="retail-product-info-grid">
                <div className="retail-product-overview">
                    {description?.trim() && (
                        <p className="retail-product-description">{description}</p>
                    )}
                    {useCases?.trim() && (
                        <section className="retail-product-brand-profile">
                            <h3>Use cases</h3>
                            <p>{useCases}</p>
                        </section>
                    )}
                    <Facts
                        rows={[
                            ['Brand', brand],
                            ['Flavour', flavour],
                            ['Net weight', size],
                            [
                                'Sold by',
                                retailUnit === 'pack'
                                    ? 'Pack'
                                    : retailUnit === 'piece'
                                      ? 'Piece'
                                      : null,
                            ],
                            ['Pieces per pack', retailUnit === 'pack' ? pieces : null],
                            ['Weight per piece', retailUnit === 'pack' ? pieceWeight : null],
                            ['Country of origin', food['Country of origin'], packageLabel],
                            ['Category', category],
                        ]}
                    />
                    {brand && (profile || brandHref) && (
                        <section className="retail-product-brand-profile">
                            <h3>
                                About <span translate="no">{brand}</span>
                            </h3>
                            {profile && <p>{profile}</p>}
                            {brandHref && (
                                <a href={brandHref}>
                                    Shop more from <span translate="no">{brand}</span>
                                </a>
                            )}
                        </section>
                    )}
                </div>
                <div className="retail-product-label">
                    <section>
                        <h3>Ingredients &amp; nutrition</h3>
                        <Facts
                            rows={[
                                ['Allergens', food.Allergens, packageLabel],
                                ['Ingredients', food.Ingredients, packageLabel],
                                ['Nutrition facts', food['Nutrition facts'], packageLabel],
                            ]}
                        />
                    </section>
                    <section>
                        <h3>Expiry &amp; storage</h3>
                        <Facts
                            rows={[
                                ['Earliest expiry in stock', expiry],
                                ['Shelf life', food['Shelf life'], packageLabel],
                                ['Storage instructions', food['Storage instructions'], packageLabel],
                            ]}
                        />
                        <p>Check the expiry date printed on your pack.</p>
                    </section>
                </div>
            </div>
        </section>
    );
}

export function RetailWholesaleLink() {
    return (
        <aside className="retail-wholesale-link" aria-label="Wholesale">
            <strong>Looking for wholesale?</strong>
            <a href="/wholesale">Browse Wholesale</a>
        </aside>
    );
}
