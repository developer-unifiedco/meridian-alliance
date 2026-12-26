import { ChoiceDropdown } from '@/components/choice-dropdown';
import { formatMoney } from '@/lib/money';
import {
    Slider,
    SliderControl,
    SliderThumb,
    SliderTrack,
} from '@ui-sdk/react/slider';
import { useId, useState, type CSSProperties } from 'react';

const number = new Intl.NumberFormat('en-QA');
const compactNumber = new Intl.NumberFormat('en-QA', {
    notation: 'compact',
    maximumFractionDigits: 1,
});
const percentage = new Intl.NumberFormat('en-QA', {
    style: 'percent',
    maximumFractionDigits: 1,
});
const dropdownClass = 'admin-glass-input min-h-9 rounded-full px-3 text-xs';
const chartEntrance =
    'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300';

const metrics = [
    { value: 'revenue', label: 'Paid revenue' },
    { value: 'orders', label: 'Orders placed' },
    { value: 'paidOrders', label: 'Paid orders' },
] as const;

export type SalesPoint = {
    date: string;
    revenue: number;
    orders: number;
    paidOrders: number;
};

export function SalesTrend({
    points,
    date,
    currency,
}: {
    currency: string;
    points: SalesPoint[];
    date: Intl.DateTimeFormat;
}) {
    const [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0]);
    const [selectedDay, selectDay] = useState<string | null>(null);
    const [chartHovered, setChartHovered] = useState(false);
    const [chartFocused, setChartFocused] = useState(false);
    const gradient = useId();
    const last = points.length - 1;
    const selectedIndex = points.findIndex(
        ({ date: day }) => day === selectedDay,
    );
    const active = selectedIndex === -1 ? last : selectedIndex;
    const selectIndex = (index: number) => selectDay(points[index].date);
    const top = Math.max(...points.map((point) => point[metric.value]));
    const roughStep = Math.max(1, top / 3);
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const step =
        ([1, 2, 5, 10].find((size) => size * magnitude >= roughStep) ?? 10) *
        magnitude;
    const ceiling = step * 3;
    const coordinates = points.map((point, index) => ({
        x: (100 * index) / last,
        y: 100 * (1 - point[metric.value] / ceiling),
    }));
    const line = coordinates.map(({ x, y }) => `${x},${y}`).join(' ');
    const formatValue = (value: number) =>
        metric.value === 'revenue'
            ? formatMoney(value, 3, currency)
            : number.format(value);
    const dateAt = (index: number) => date.format(new Date(points[index].date));
    const describeDay = (index: number) =>
        `${dateAt(index)}, ${formatValue(points[index][metric.value])}`;

    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="trend-heading" className="text-base font-semibold">
                    Sales Trend
                </h2>
                <ChoiceDropdown
                    value={metric.value}
                    onChange={(value) =>
                        setMetric(
                            metrics.find((option) => option.value === value) ??
                                metrics[0],
                        )
                    }
                    options={[...metrics]}
                    label="Sales chart metric"
                    className={dropdownClass}
                />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <p className="text-2xl font-semibold tracking-tight tabular-nums">
                    {formatValue(points[active][metric.value])}
                </p>
                <time
                    dateTime={points[active].date}
                    className="text-xs text-admin-muted"
                >
                    {dateAt(active)}
                    {metric.value === 'revenue' && ' · by order date'}
                </time>
            </div>

            <div className="admin-sales-plot mt-4 flex gap-2 pb-1 sm:gap-3">
                <div
                    aria-hidden="true"
                    className="relative h-36 w-8 shrink-0 text-right text-[11px] text-admin-muted tabular-nums sm:h-44"
                >
                    {[3, 2, 1, 0].map((tick) => (
                        <span
                            key={tick}
                            className="absolute right-0 -translate-y-1/2"
                            style={{ top: `${((3 - tick) * 100) / 3}%` }}
                        >
                            {compactNumber.format(tick * step)}
                        </span>
                    ))}
                </div>

                <div className="min-w-0 flex-1">
                    <div className="relative isolate h-36 sm:h-44">
                        <div
                            aria-hidden="true"
                            className="absolute inset-0 flex flex-col justify-between"
                        >
                            {[3, 2, 1, 0].map((tick) => (
                                <div
                                    key={tick}
                                    className="border-t border-dashed border-admin-line"
                                />
                            ))}
                        </div>
                        <svg
                            key={`${metric.value}-${points.length}`}
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className={`admin-sales-line absolute inset-0 size-full overflow-visible ${chartEntrance} motion-safe:slide-in-from-bottom-1`}
                        >
                            <defs>
                                <linearGradient
                                    id={gradient}
                                    x1="0"
                                    x2="0"
                                    y1="0"
                                    y2="1"
                                >
                                    <stop
                                        offset="0%"
                                        stopColor="var(--admin-chart-fill)"
                                        stopOpacity="0.32"
                                    />
                                    <stop
                                        offset="100%"
                                        stopColor="var(--admin-chart-fill)"
                                        stopOpacity="0.03"
                                    />
                                </linearGradient>
                            </defs>
                            <polygon
                                points={`0,100 ${line} 100,100`}
                                fill={`url(#${gradient})`}
                            />
                            <polyline
                                points={line}
                                pathLength={1}
                                fill="none"
                                stroke="var(--admin-chart-stroke)"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                vectorEffect="non-scaling-stroke"
                            />
                        </svg>

                        <div
                            key={metric.value}
                            className="admin-sales-bars"
                            aria-hidden="true"
                        >
                            {points.map((day, index) => {
                                const paid =
                                    metric.value === 'orders'
                                        ? day.paidOrders
                                        : day[metric.value];
                                const unpaid = day[metric.value] - paid;

                                return (
                                    <div
                                        key={day.date}
                                        className="admin-sales-bar"
                                        data-current={index === active}
                                        style={
                                            {
                                                left: `${coordinates[index].x}%`,
                                                width: `${72 / points.length}%`,
                                                '--bar-delay': `${Math.min(index, 12) * 70}ms`,
                                            } as CSSProperties
                                        }
                                    >
                                        {paid > 0 && (
                                            <span
                                                style={{
                                                    height: `${(100 * paid) / ceiling}%`,
                                                }}
                                            />
                                        )}
                                        {unpaid > 0 && (
                                            <span
                                                data-unpaid
                                                style={{
                                                    height: `${(100 * unpaid) / ceiling}%`,
                                                }}
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div
                            aria-hidden="true"
                            className="admin-sales-cursor pointer-events-none absolute inset-y-0 border-l border-admin-accent/55"
                            style={{ left: `${coordinates[active].x}%` }}
                        >
                            <span
                                className="absolute size-2.5 -translate-1/2 rounded-full bg-admin-accent ring-2 ring-[var(--surface)]"
                                style={{ top: `${coordinates[active].y}%` }}
                            />
                        </div>

                        {(chartHovered || chartFocused) && (
                            <div
                                aria-hidden="true"
                                className="admin-chart-tooltip"
                                style={
                                    {
                                        '--chart-x': `${coordinates[active].x}%`,
                                        '--chart-y': `${coordinates[active].y}%`,
                                    } as CSSProperties
                                }
                            >
                                <b>{dateAt(active)}</b>
                                <span>
                                    {metric.label}
                                    <strong>
                                        {formatValue(
                                            points[active][metric.value],
                                        )}
                                    </strong>
                                </span>
                            </div>
                        )}

                        <Slider
                            min={0}
                            max={last}
                            value={active}
                            onValueChange={selectIndex}
                            format={describeDay}
                            className="absolute inset-0"
                        >
                            <SliderControl
                                className="focus-field flex h-full cursor-crosshair touch-pan-y items-center rounded-sm"
                                onPointerEnter={(event) =>
                                    setChartHovered(
                                        event.pointerType === 'mouse',
                                    )
                                }
                                onPointerLeave={() => setChartHovered(false)}
                                onPointerMove={(event) => {
                                    if (
                                        event.pointerType !== 'mouse' ||
                                        event.buttons !== 0
                                    )
                                        return;
                                    const { left, width } =
                                        event.currentTarget.getBoundingClientRect();
                                    selectIndex(
                                        Math.max(
                                            0,
                                            Math.min(
                                                last,
                                                Math.round(
                                                    (last *
                                                        (event.clientX -
                                                            left)) /
                                                        width,
                                                ),
                                            ),
                                        ),
                                    );
                                }}
                            >
                                <SliderTrack className="relative h-px w-full">
                                    <SliderThumb
                                        aria-label="Inspect daily sales"
                                        className="size-px"
                                        onFocus={() => setChartFocused(true)}
                                        onBlur={() => setChartFocused(false)}
                                    />
                                </SliderTrack>
                            </SliderControl>
                        </Slider>
                    </div>
                    <div
                        aria-hidden="true"
                        className="mt-2 flex justify-between text-[11px] text-admin-muted"
                    >
                        {[0, Math.floor(last / 2), last].map((index) => (
                            <span key={points[index].date}>
                                {dateAt(index)}
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export type StatusCount = { id: number; label: string; count: number };

const breakdownModes = [
    { value: 'fulfillment', label: 'Fulfillment' },
    { value: 'payment', label: 'Payment' },
];

const chartColors = [
    'var(--accent)',
    'var(--positive)',
    'var(--warning)',
    'var(--danger)',
    'var(--text-muted)',
    'color-mix(in srgb, var(--accent) 45%, var(--text))',
    'color-mix(in srgb, var(--warning) 55%, var(--text))',
    'color-mix(in srgb, var(--positive) 55%, var(--text))',
];

export function OrderMix({
    orderStatuses,
    paymentStatuses,
}: {
    orderStatuses: StatusCount[];
    paymentStatuses: StatusCount[];
}) {
    const [mode, setMode] = useState('fulfillment');
    const [selected, setSelected] = useState<number | null>(null);
    const [hovered, setHovered] = useState<number | null>(null);
    const statuses = mode === 'payment' ? paymentStatuses : orderStatuses;
    const total = statuses.reduce((sum, status) => sum + status.count, 0);
    const counts = statuses.filter(({ count }) => count > 0);
    const active = counts.find(({ id }) => id === (hovered ?? selected));
    let offset = 0;
    const segments = counts.map((status, index) => {
        const share = (status.count / total) * 100;
        const segment = {
            ...status,
            share,
            offset,
            color: chartColors[index % chartColors.length],
        };
        offset += share;
        return segment;
    });

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id="order-summary-heading"
                    className="text-base font-semibold"
                >
                    Order Summary
                </h2>
                <ChoiceDropdown
                    value={mode}
                    onChange={(value) => {
                        setMode(value);
                        setSelected(null);
                        setHovered(null);
                    }}
                    options={breakdownModes}
                    label="Order breakdown"
                    className={dropdownClass}
                />
            </div>
            {total > 0 ? (
                <div className="mt-3 grid grid-cols-[6.25rem_minmax(0,1fr)] items-center gap-2 min-[380px]:grid-cols-[7.25rem_minmax(0,1fr)] sm:gap-3">
                    <div
                        className="relative grid aspect-square place-items-center"
                        aria-hidden="true"
                    >
                        <svg
                            viewBox="0 0 120 120"
                            className="absolute inset-0 size-full"
                        >
                            <circle
                                cx="60"
                                cy="60"
                                r="48"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="11"
                                className="text-admin-ink/10"
                            />
                            <g
                                key={mode}
                                className={`${chartEntrance} origin-center [transform-box:fill-box] motion-safe:zoom-in-95`}
                            >
                                {segments.map(
                                    (
                                        { id, share, offset: start, color },
                                        index,
                                    ) => (
                                        <circle
                                            key={id}
                                            cx="60"
                                            cy="60"
                                            r="48"
                                            pathLength="100"
                                            transform="rotate(-90 60 60)"
                                            fill="none"
                                            stroke={color}
                                            strokeWidth="11"
                                            strokeDasharray={`${Math.max(0, share - (segments.length > 1 ? Math.min(1.5, share / 3) : 0))} 100`}
                                            strokeDashoffset={-start}
                                            style={
                                                {
                                                    '--segment-delay': `${index * 110}ms`,
                                                } as CSSProperties
                                            }
                                            className={`admin-chart-segment motion-safe:transition-opacity motion-safe:duration-200 ${active && active.id !== id ? 'opacity-25' : 'opacity-100'}`}
                                        />
                                    ),
                                )}
                            </g>
                        </svg>
                        <div className="relative text-center">
                            <p className="text-xl font-semibold tabular-nums">
                                {number.format(active?.count ?? total)}
                            </p>
                            <p className="text-[11px] text-admin-muted">
                                {active
                                    ? percentage.format(active.count / total)
                                    : 'Orders'}
                            </p>
                        </div>
                    </div>

                    <ul
                        aria-label="Order status counts"
                        className="min-w-0 space-y-0.5"
                    >
                        {segments.map(({ id, label, count, color }) => (
                            <li key={id}>
                                <button
                                    type="button"
                                    aria-pressed={selected === id}
                                    aria-label={`${label}, ${number.format(count)} orders, ${percentage.format(count / total)}`}
                                    onClick={() =>
                                        setSelected(selected === id ? null : id)
                                    }
                                    onPointerEnter={(event) => {
                                        if (event.pointerType === 'mouse')
                                            setHovered(id);
                                    }}
                                    onPointerLeave={() => setHovered(null)}
                                    className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs hover:bg-admin-ink/10 aria-pressed:bg-admin-selected aria-pressed:text-admin-on-selected"
                                >
                                    <span
                                        aria-hidden="true"
                                        className="size-2 shrink-0 rounded-full bg-admin-ink"
                                        style={{
                                            backgroundColor:
                                                selected === id
                                                    ? 'currentColor'
                                                    : color,
                                        }}
                                    />
                                    <span className="min-w-0 flex-1 wrap-anywhere">
                                        {label}
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                        {number.format(count)}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <p className="grid min-h-32 place-items-center py-4 text-sm text-admin-muted">
                    No orders in this period.
                </p>
            )}
        </>
    );
}

export type TopProduct = { name: string; units: number; sales: number };

export function BestSellers({
    products,
    currency,
}: {
    products: TopProduct[];
    currency: string;
}) {
    const peak = Math.max(1, ...products.map(({ units }) => units));

    return (
        <>
            <h2 id="products-heading" className="text-base font-semibold">
                Best Sellers
            </h2>
            <p className="mt-1 text-xs text-admin-muted">
                Ranked by units sold on paid orders.
            </p>
            {products.length ? (
                <ol className="mt-2 divide-y divide-admin-line">
                    {products.map(({ name, units, sales }) => (
                        <li key={name} className="py-2.5">
                            <div className="mb-1 flex justify-between gap-2 text-xs">
                                <span className="min-w-0 font-medium wrap-anywhere">
                                    {name}
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums">
                                    {number.format(units)} sold
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <div
                                    aria-hidden="true"
                                    className="h-1.5 min-w-0 flex-1 rounded-full bg-admin-ink/10"
                                >
                                    <div
                                        className="size-full origin-left rounded-full bg-admin-accent motion-safe:transition-transform motion-safe:duration-300"
                                        style={{
                                            transform: `scaleX(${units / peak})`,
                                        }}
                                    />
                                </div>
                                <span className="text-xs text-admin-muted tabular-nums">
                                    {formatMoney(sales, 3, currency)}
                                </span>
                            </div>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="mt-4 border-t border-admin-line py-5 text-sm text-admin-muted">
                    No units sold in this period.
                </p>
            )}
        </>
    );
}
