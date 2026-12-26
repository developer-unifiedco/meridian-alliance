export const STORE_CURRENCY = 'QAR';

const STORE_LOCALE = 'en-QA';
const fractionDigits = {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
};

const currencyOptions = {
    style: 'currency',
    currency: STORE_CURRENCY,
    currencyDisplay: 'code',
} as const;

const currencyFormatters = {
    0: new Intl.NumberFormat(STORE_LOCALE, {
        ...currencyOptions,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }),
    2: new Intl.NumberFormat(STORE_LOCALE, {
        ...currencyOptions,
        ...fractionDigits,
    }),
    3: new Intl.NumberFormat(STORE_LOCALE, {
        ...currencyOptions,
        ...fractionDigits,
        maximumFractionDigits: 3,
    }),
};

const inputFormatter = new Intl.NumberFormat(STORE_LOCALE, {
    ...fractionDigits,
    useGrouping: false,
});

export function formatMoney(
    value: number | string,
    precision?: keyof typeof currencyFormatters,
    currency: string | null = STORE_CURRENCY,
): string {
    if (!currency || currency === STORE_CURRENCY) {
        return currencyFormatters[precision ?? 2].format(Number(value));
    }

    const key = `${currency}:${precision ?? 'native'}`;
    let formatter = marketFormatters.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat('en', {
            style: 'currency',
            currency,
            currencyDisplay: 'code',
            ...(precision === undefined ? {} : {
                minimumFractionDigits: precision === 3 ? 2 : precision,
                maximumFractionDigits: precision,
            }),
        });
        marketFormatters.set(key, formatter);
    }
    return formatter.format(Number(value));
}

const marketFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoneyInput(value: number | string): string {
    if (value === '' || !Number.isFinite(Number(value))) return String(value);
    return inputFormatter.format(Number(value));
}

export function isValidMoneyInput(value: string): boolean {
    return (
        value === '' ||
        (/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value) &&
            Number.isFinite(Number(value)))
    );
}
