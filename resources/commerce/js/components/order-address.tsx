export type ShippingAddress = { delivery_area?: string | null } & Partial<
    Record<
        | 'recipient_name'
        | 'phone'
        | 'address_line'
        | 'flat'
        | 'house_number'
        | 'apartment'
        | 'area'
        | 'sector_or_village'
        | 'city'
        | 'zone_number'
        | 'street_number'
        | 'building_number'
        | 'unit'
        | 'state'
        | 'pincode'
        | 'country_name'
        | 'landmark'
        | 'address_type'
        | 'delivery_instructions',
        string | number | null
    >
>;

function isNumbered(address: ShippingAddress) {
    return Boolean(
        address.zone_number || address.street_number || address.building_number,
    );
}

export function formatAddressStreet(address: ShippingAddress) {
    const parts = isNumbered(address)
        ? [
              address.zone_number && `Zone ${address.zone_number}`,
              address.street_number && `Street ${address.street_number}`,
              address.building_number && `Building ${address.building_number}`,
              address.unit && `Unit ${address.unit}`,
          ]
        : [
              address.address_line,
              address.unit && `Unit ${address.unit}`,
              address.flat,
              address.house_number,
              address.apartment,
          ];
    return parts.filter(Boolean).join(', ');
}

export function OrderAddress({
    address,
    compact = false,
}: {
    address: ShippingAddress;
    compact?: boolean;
}) {
    const locality = isNumbered(address)
        ? [address.city, address.country_name]
        : [
              address.area,
              address.sector_or_village,
              address.city,
              address.state,
              address.pincode,
              address.country_name,
          ];
    const lines = Object.entries({
        recipient: compact ? null : address.recipient_name,
        street: formatAddressStreet(address),
        locality: locality.filter(Boolean).join(', '),
        landmark: address.landmark && `Landmark: ${address.landmark}`,
        phone: address.phone,
    }).filter(([, line]) => Boolean(line));

    const label = compact
        ? [address.address_type, address.recipient_name]
              .filter(Boolean)
              .join(' · ')
        : address.address_type;
    return (
        <div className="space-y-2 wrap-anywhere">
            {label && <p className="font-semibold">{label}</p>}
            {lines.length ? (
                <address className="not-italic">
                    {lines.map(([key, line]) => (
                        <div key={key}>{line}</div>
                    ))}
                </address>
            ) : (
                <p>Delivery address unavailable.</p>
            )}
            {address.delivery_instructions && (
                <p className="whitespace-pre-line">
                    {address.delivery_instructions}
                </p>
            )}
        </div>
    );
}
