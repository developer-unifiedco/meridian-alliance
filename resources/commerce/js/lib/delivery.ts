export type DeliveryEstimate = { min: number | null; max: number | null };

export function deliveryEstimateLabel(
    estimate: DeliveryEstimate,
): string | null {
    const { min, max } = estimate;
    if (min === null || max === null) return null;
    if (max === 0) return 'Same day';
    if (min === max) return `${max} ${max === 1 ? 'day' : 'days'}`;
    return `${min}–${max} days`;
}
