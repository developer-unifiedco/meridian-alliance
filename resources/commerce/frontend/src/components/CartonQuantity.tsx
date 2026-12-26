import { useState } from 'react';
import type { Product } from '../catalogue';
import { setCartons } from '../quote';

export function CartonQuantity({
    product,
    count,
    disabled = false,
}: {
    product: Pick<Product, 'name' | 'sku'>;
    count: number;
    disabled?: boolean;
}) {
    const [blank, setBlank] = useState(false);
    function set(value: number) {
        setBlank(false);
        setCartons(product.sku, value);
    }
    return (
        <div className="carton-stepper" role="group" aria-label={`Cartons of ${product.name}`}>
            <button
                type="button"
                aria-label={`Remove one carton of ${product.name}`}
                disabled={disabled || !count}
                onClick={() => set(count - 1)}
            >
                <svg className="icon" aria-hidden="true">
                    <use href="#icon-minus" />
                </svg>
            </button>
            <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                disabled={disabled}
                aria-label={`Carton quantity for ${product.name}`}
                value={blank ? '' : count}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={() => {
                    if (blank) set(0);
                }}
                onChange={(e) => {
                    const value = e.currentTarget.value;
                    if (!/^\d{0,3}$/.test(value)) return;
                    setBlank(!value);
                    if (value) setCartons(product.sku, Number(value));
                }}
            />
            <button
                type="button"
                aria-label={`Add one carton of ${product.name}`}
                disabled={disabled || count >= 999}
                onClick={() => set(count + 1)}
            >
                <svg className="icon" aria-hidden="true">
                    <use href="#icon-plus" />
                </svg>
            </button>
        </div>
    );
}
