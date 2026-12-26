import { normalizeSearch } from '@/data/catalogue';
import { ChevronDown } from 'lucide-react';
import { useRef, useState } from 'react';

const batchSize = 8;

export function CatalogueFacet({
    id,
    label,
    options,
    selected,
    defaultOpen = false,
    onChange,
}: {
    id: string;
    label: string;
    options: { value: string; label: string }[];
    selected: string[];
    defaultOpen?: boolean;
    onChange: (values: string[]) => void;
}) {
    const [open, setOpen] = useState(defaultOpen || selected.length > 0);
    const [query, setQuery] = useState('');
    const [limit, setLimit] = useState(batchSize);
    const list = useRef<HTMLDivElement>(null);
    const search = normalizeSearch(query);
    const matches = options.filter((option) =>
        normalizeSearch(option.label).includes(search),
    );

    return (
        <details
            className="listing-facet"
            open={open}
            onToggle={(event) => setOpen(event.currentTarget.open)}
        >
            <summary className="listing-facet-heading" id={`${id}-label`}>
                <span>{label}</span>
                {selected.length > 0 && (
                    <span
                        className="listing-facet-count"
                        aria-label={`${selected.length} selected`}
                    >
                        {selected.length}
                    </span>
                )}
                <ChevronDown aria-hidden="true" />
            </summary>
            <div className="listing-facet-content">
                <input
                    type="search"
                    id={`${id}-search`}
                    className="listing-facet-search"
                    name={`${id}-search`}
                    aria-label={`Search ${label.toLowerCase()}`}
                    placeholder="Search…"
                    autoComplete="off"
                    value={query}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setLimit(batchSize);
                        if (list.current) list.current.scrollTop = 0;
                    }}
                />
                {matches.length ? (
                    <div
                        ref={list}
                        className="listing-facet-options"
                        role="group"
                        aria-labelledby={`${id}-label`}
                        onScroll={(event) => {
                            const { scrollHeight, clientHeight, scrollTop } =
                                event.currentTarget;
                            if (
                                limit < matches.length &&
                                scrollHeight - clientHeight - scrollTop < 60
                            ) {
                                setLimit(
                                    Math.min(limit + batchSize, matches.length),
                                );
                            }
                        }}
                    >
                        {matches
                            .slice(0, limit)
                            .map(({ value, label: optionLabel }, index) => (
                                <label
                                    className="listing-facet-check"
                                    key={value}
                                >
                                    <input
                                        type="checkbox"
                                        name={id}
                                        value={value}
                                        checked={selected.includes(value)}
                                        onFocus={() => {
                                            if (
                                                index === limit - 1 &&
                                                limit < matches.length
                                            ) {
                                                setLimit(
                                                    Math.min(
                                                        limit + batchSize,
                                                        matches.length,
                                                    ),
                                                );
                                            }
                                        }}
                                        onChange={(event) =>
                                            onChange(
                                                event.target.checked
                                                    ? [...selected, value]
                                                    : selected.filter(
                                                          (entry) =>
                                                              entry !== value,
                                                      ),
                                            )
                                        }
                                    />
                                    <span>{optionLabel}</span>
                                </label>
                            ))}
                    </div>
                ) : (
                    <p className="listing-facet-empty" role="status">
                        No matches
                    </p>
                )}
            </div>
        </details>
    );
}
