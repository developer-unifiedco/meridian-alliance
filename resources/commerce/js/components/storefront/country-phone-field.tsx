export type MobilePlan = {
    callingCode: string | null;
    mobileDigits: number | null;
};

export function phoneForInput(phone: string, callingCode?: string | null) {
    const compact = phone.replace(/[ ()-]/g, '');
    return callingCode && compact.startsWith(callingCode)
        ? compact.slice(callingCode.length)
        : phone;
}

export function phoneForCountry(
    phone: string,
    previous?: MobilePlan,
    next?: MobilePlan,
) {
    const compact = phone.replace(/[ ()-]/g, '');
    const callingCode = previous?.callingCode;
    const localPhone = compact && !compact.startsWith('+') && callingCode;
    const hasTrunkPrefix =
        compact.startsWith('0') && compact.length === (previous?.mobileDigits ?? 0) + 1;
    const international = localPhone
        ? callingCode + (hasTrunkPrefix ? compact.slice(1) : compact)
        : phone;

    return phoneForInput(international, next?.callingCode);
}

export function CountryPhoneField({
    id,
    value,
    plan,
    onChange,
    error,
    readOnly,
    inputMode = 'tel',
}: {
    id: string;
    value: string;
    plan?: MobilePlan;
    onChange: (value: string) => void;
    error?: string;
    readOnly?: boolean;
    inputMode?: 'tel' | 'numeric';
}) {
    const compact = value.replace(/[ ()-]/g, '');
    const callingCode = plan?.callingCode;
    const showPrefix = callingCode && (!compact.startsWith('+') || compact.startsWith(callingCode));

    return (
        <div className="meridian-form-field">
            <label htmlFor={id}>Mobile number</label>
            <div className="meridian-form-phone meridian-form-input">
                {showPrefix && (
                    <span className="meridian-form-phone-code" aria-hidden="true">
                        {callingCode}
                    </span>
                )}
                <input
                    id={id}
                    name="phone"
                    type="tel"
                    inputMode={inputMode}
                    autoComplete={showPrefix ? 'tel-national' : 'tel'}
                    readOnly={readOnly}
                    required
                    maxLength={32}
                    value={value}
                    onChange={(event) => onChange(phoneForInput(event.target.value, callingCode))}
                    aria-invalid={!!error}
                    aria-describedby={error ? id + '-error' : id + '-hint'}
                />
            </div>
            {error ? (
                <p id={id + '-error'} className="meridian-form-error">{error}</p>
            ) : (
                <p id={id + '-hint'} className="meridian-profile-help">
                    {showPrefix && plan?.mobileDigits
                        ? `${plan.mobileDigits} digits after ${callingCode}`
                        : 'Include the country calling code, such as +974.'}
                </p>
            )}
        </div>
    );
}
