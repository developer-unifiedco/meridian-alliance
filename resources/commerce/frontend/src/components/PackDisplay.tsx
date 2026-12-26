const products = {
    blue: ['packs/parkur-blue.jpg', 1193 / 1280, 'parkur'],
    orange: ['packs/parkur-orange.jpg', 1193 / 1280, 'parkur'],
    green: ['packs/parkur-green.jpg', 1193 / 1280, 'parkur'],
    lemon: ['packs/azov-lemon.jpg', 1, 'azov'],
    pistachio: ['packs/dubai-pistachio.jpg', 1, 'pistachio'],
    dates: ['packs/dubai-dates.jpg', 1, 'dates'],
    nano: ['motion/56543.webp', 410 / 518],
    azov: ['motion/M063.webp', 410 / 518],
    dokanto: ['motion/S551.webp', 344 / 519],
    fruit: ['motion/M081.webp', 649 / 483],
    citrus: ['motion/M247.webp', 653 / 517],
} as const;

// Coordinates refer to the centre and full height of each original photograph.
type Placement = [
    product: keyof typeof products,
    x: number,
    y: number,
    height: number,
    angle: number,
];
const wide: Placement[] = [
    ['pistachio', 176, 310, 471, -24],
    ['orange', 1245, 328, 380, 24],
    ['green', 348, 352, 398, -15],
    ['lemon', 1096, 360, 393, 15],
    ['azov', 202, 461, 252, -12],
    ['dates', 1240, 432, 340, 14],
    ['nano', 486, 407, 368, -9],
    ['dokanto', 946, 409, 375, 9],
    ['blue', 720, 401, 445, -2],
    ['fruit', 452, 576, 198, 5],
    ['citrus', 995, 575, 192, -5],
];
const compact: Placement[] = [
    ['green', 88, 167, 237, -16],
    ['orange', 330, 167, 237, 16],
    ['lemon', 207, 177, 233, 5],
    ['azov', 51, 275, 150, -12],
    ['dates', 364, 262, 211, 12],
    ['nano', 121, 266, 189, -11],
    ['dokanto', 301, 264, 196, 10],
    ['blue', 209, 286, 220, -3],
    ['fruit', 95, 378, 104, 4],
    ['citrus', 316, 376, 101, -4],
];

function PackDefinitions() {
    return (
        <defs>
            {/* Trace the seams on the original catalogue photos, retaining full resolution. */}
            <clipPath id="pack-parkur" clipPathUnits="objectBoundingBox">
                <path d="M.083 .042 H.933 V.10 L.906 .25 Q.883 .50 .906 .75 L.933 .9 V.958 H.077 V.9 L.115 .75 V.25 L.083 .1 Z" />
            </clipPath>
            <clipPath id="pack-azov" clipPathUnits="objectBoundingBox">
                <path d="M.149 .04 H.874 V.09 Q.758 .5 .87 .9 V.954 H.146 V.9 Q.27 .5 .149 .09 Z" />
            </clipPath>
            <clipPath id="pack-pistachio" clipPathUnits="objectBoundingBox">
                <path d="M.245 .176 H.754 Q.75 .49 .718 .82 V.895 Q.50 .926 .28 .895 V.82 Q.248 .49 .245 .176 Z" />
            </clipPath>
            <clipPath id="pack-dates" clipPathUnits="objectBoundingBox">
                <path d="M.246 .241 H.753 Q.75 .55 .718 .88 V.955 Q.50 .987 .281 .955 V.88 Q.248 .55 .246 .241 Z" />
            </clipPath>
            <radialGradient id="pack-contact">
                <stop stopColor="#020f26" stopOpacity=".94" />
                <stop offset="1" stopColor="#020f26" stopOpacity="0" />
            </radialGradient>
        </defs>
    );
}

function Pack({ placement }: { placement: Placement }) {
    const [product, x, y, height, angle] = placement;
    const [file, ratio, clip] = products[product];
    const width = height * ratio;
    return (
        <g transform={`translate(${x} ${y}) rotate(${angle})`}>
            <g className="pack-shadow">
                <image
                    href={`/meridian-assets/assets/${file}`}
                    x={-width / 2}
                    y={-height / 2}
                    width={width}
                    height={height}
                    clipPath={clip && `url(#pack-${clip})`}
                />
            </g>
        </g>
    );
}

export function PackDisplay({ portrait }: { portrait: boolean }) {
    const layout = portrait ? compact : wide;
    const packs = layout.map((placement) => <Pack key={placement[0]} placement={placement} />);
    return (
        <svg
            className="pack-display"
            viewBox={portrait ? '0 0 420 448' : '0 0 1440 700'}
            aria-hidden="true"
            focusable="false"
        >
            <PackDefinitions />
            <ellipse
                cx="50%"
                cy={portrait ? '87%' : '82%'}
                rx="48%"
                ry="11%"
                fill="url(#pack-contact)"
            />
            <g fill="url(#pack-contact)" opacity=".8">
                <ellipse cx={portrait ? '23%' : '31%'} cy="95%" rx="10%" ry="3%" />
                <ellipse cx={portrait ? '76%' : '69%'} cy="95%" rx="10%" ry="3%" />
                <ellipse cx="50%" cy={portrait ? '88%' : '86%'} rx="17%" ry="4%" />
            </g>
            {packs}
        </svg>
    );
}
