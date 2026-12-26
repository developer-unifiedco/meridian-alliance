const letters = [
    {
        placement: 'translate(8 70) rotate(-9 82 260)',
        path: 'M8 520V0H43L83 223 122 0H157V520H122V228L94 405H71L44 228V520Z',
    },
    {
        placement: 'translate(179 46) rotate(-5 82 260)',
        path: 'M10 0H145V84H56V210H125V294H56V436H148V520H10Z',
    },
    {
        placement: 'translate(350 30) rotate(-3 82 260)',
        path: 'M8 0H77Q146 0 146 105V220Q146 282 111 302L157 520H106L68 310H55V520H8ZM55 80V228H75Q100 228 100 194V113Q100 80 75 80Z',
    },
    {
        placement: 'translate(521 24)',
        path: 'M12 0H127V82H93V438H127V520H12V438H46V82H12Z',
    },
    {
        placement: 'translate(692 25) rotate(2 82 260)',
        path: 'M8 0H78Q150 0 150 116V404Q150 520 78 520H8ZM55 82V438H77Q102 438 102 399V120Q102 82 77 82Z',
    },
    {
        placement: 'translate(863 33) rotate(4 82 260)',
        path: 'M12 0H127V82H93V438H127V520H12V438H46V82H12Z',
    },
    {
        placement: 'translate(1034 48) rotate(7 82 260)',
        path: 'M53 0H109L158 520H109L98 407H61L50 520H3ZM68 327H91L79 158Z',
    },
    {
        placement: 'translate(1205 68) rotate(10 82 260)',
        path: 'M8 0H50L110 291V0H155V520H111L53 226V520H8Z',
    },
];

export function MeridianWordmark() {
    return (
        <svg
            className="topas-wordmark"
            viewBox="0 0 1389.96 632.97"
            aria-hidden="true"
            focusable="false"
        >
            {letters.map(({ placement, path }, index) => (
                <g key={placement} transform={placement}>
                    <g data-hero-letter={index} style={{ animationDelay: `${index * 32}ms` }}>
                        <path d={path} />
                    </g>
                </g>
            ))}
        </svg>
    );
}
