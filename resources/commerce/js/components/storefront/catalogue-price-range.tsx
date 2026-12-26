import { formatMoney, STORE_CURRENCY } from '@/lib/money';
import {
    Slider,
    SliderControl,
    SliderIndicator,
    SliderThumb,
    SliderTrack,
} from '@ui-sdk/react/slider';

export function CataloguePriceRange({
    bounds,
    currency,
    min,
    max,
    error,
    onChange,
}: {
    bounds: [number, number];
    currency: string | null;
    min: number;
    max: number;
    error: string;
    onChange: (min: string, max: string) => void;
}) {
    const [floor, ceiling] = bounds;
    const from = Number.isNaN(min) ? floor : min;
    const to = Number.isNaN(max) ? ceiling : max;
    const clamp = (value: number) => Math.max(floor, Math.min(ceiling, value));

    return (
        <fieldset className="listing-price">
            <legend id="catalogue-price-label">Price range</legend>
            <div className="listing-price-values" aria-hidden="true">
                <span>
                    {formatMoney(
                        from,
                        Number.isInteger(from) ? 0 : undefined,
                        currency,
                    )}
                </span>
                <span>
                    {formatMoney(
                        to,
                        Number.isInteger(to) ? 0 : undefined,
                        currency,
                    )}
                </span>
            </div>
            {floor !== ceiling && (
                <Slider<number[]>
                    aria-labelledby="catalogue-price-label"
                    min={floor}
                    max={ceiling}
                    value={[
                        clamp(Math.min(from, to)),
                        clamp(Math.max(from, to)),
                    ]}
                    step={0.01}
                    largeStep={10}
                    format={{
                        style: 'currency',
                        currency: currency ?? STORE_CURRENCY,
                        currencyDisplay: 'code',
                        maximumFractionDigits: 2,
                    }}
                    onValueChange={([low, high]) =>
                        onChange(
                            low === floor ? '' : String(low),
                            high === ceiling ? '' : String(high),
                        )
                    }
                >
                    <SliderControl className="listing-price-control">
                        <SliderTrack className="listing-price-track">
                            <SliderIndicator className="listing-price-fill" />
                            <SliderThumb
                                className="listing-price-thumb"
                                index={0}
                                aria-label="Minimum price"
                            />
                            <SliderThumb
                                className="listing-price-thumb"
                                index={1}
                                aria-label="Maximum price"
                            />
                        </SliderTrack>
                    </SliderControl>
                </Slider>
            )}
            {error && <p role="status">{error}</p>}
        </fieldset>
    );
}
