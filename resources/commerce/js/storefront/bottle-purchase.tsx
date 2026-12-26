import { ChoiceDropdown } from '@/components/choice-dropdown';
import { OfferPrice } from '@/components/storefront/offer-price';
import type { ProductVariant } from '@/data/catalogue';
import type { HouseProduct } from './homepage-content';

export function BottlePurchase({
    product,
    selected,
    onChoose,
    onAdd,
    addLabel,
}: {
    product: HouseProduct;
    selected: ProductVariant;
    onChoose: (variant: ProductVariant) => void;
    onAdd: () => void;
    addLabel: string;
}) {
    return (
        <div className="bottle-purchase">
            {product.variants.length > 1 ? (
                <ChoiceDropdown
                    label={`Retail option for ${product.name}`}
                    value={selected.id}
                    options={product.variants.map((option) => ({ value: String(option.id), label: option.name }))}
                    onChange={(id) => {
                        const option = product.variants.find((variant) => String(variant.id) === id);
                        if (option) onChoose(option);
                    }}
                    searchable={product.variants.length > 6}
                    className="size-trigger"
                />
            ) : <span className="size-trigger">{selected.name}</span>}
            <OfferPrice variant={selected} />
            <button
                type="button"
                className="purchase-add"
                onClick={onAdd}
                aria-label={`${addLabel}: ${product.name}, ${selected.name}`}
            >
                {addLabel} <span aria-hidden="true">+</span>
            </button>
        </div>
    );
}
