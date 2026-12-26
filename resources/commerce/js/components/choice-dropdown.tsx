import { useAsyncOptions } from '@ui-sdk/react/async-options';
import {
    Select,
    SelectContent,
    SelectEmpty,
    SelectInput,
    SelectItem,
    SelectItemIndicator,
    SelectList,
    SelectTrigger,
} from '@ui-sdk/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';

export type Choice = {
    value: string;
    label: string;
    disabled?: boolean;
    keywords?: string[];
    parentLabel?: string;
    depth?: number;
};
export const choicesFromLabels = (labels: Record<string, string>): Choice[] =>
    Object.entries(labels).map(([value, label]) => ({ value, label }));

export async function loadChoicePage(
    source: string,
    query: string,
    { page, signal }: { page: number; signal: AbortSignal },
): Promise<{ items: Choice[]; hasMore: boolean }> {
    const url = new URL(source, window.location.origin);
    url.searchParams.set('q', query);
    url.searchParams.set('page', String(page + 1));
    const response = await fetch(url, {
        signal,
        headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Could not load options.');
    return response.json();
}

type Props = {
    id?: string;
    name?: string;
    label: string;
    options?: Choice[];
    source?: string;
    selectedLabel?: string;
    placeholder?: string;
    searchable?: boolean;
    filterByLabel?: boolean;
    renderItem?: (item: Choice) => ReactNode;
    leadingIcon?: ReactNode;
    triggerValue?: ReactNode;
    popupNote?: string;
    popupClassName?: string;
    spaceBelow?: number;
    alignItemWithTrigger?: boolean;
    className?: string;
    required?: boolean;
    disabled?: boolean;
    'aria-describedby'?: string;
    'aria-invalid'?: boolean;
} & (
    | {
          multiple?: false;
          value: string | number;
          onChange: (value: string, choice?: Choice) => void;
      }
    | {
          multiple: true;
          value: string[];
          onChange: (value: string[], selectedOptions: Choice[]) => void;
      }
);

export function ChoiceDropdown(props: Props) {
    // A dependent picker starts a new search when its parent record changes.
    return <Dropdown key={props.source} {...props} />;
}

function Dropdown(props: Props) {
    const {
        id,
        name,
        label,
        options = [],
        source,
        selectedLabel,
        placeholder = `Choose ${label.toLowerCase()}`,
        searchable = true,
        filterByLabel = !source,
        popupNote,
        popupClassName = '',
        spaceBelow,
        className = '',
        required,
        disabled,
    } = props;
    const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
    const [open, setOpen] = useState(false);
    const [searching, setSearching] = useState(false);
    const [lastChoice, setLastChoice] = useState<Choice>();
    const results = useAsyncOptions<Choice>((query, context) =>
        loadChoicePage(source!, query, context),
    );

    const query = results.query.toLowerCase();
    const items = source
        ? Array.from(
              new Map(
                  [
                      ...options.filter((item) =>
                          item.label.toLowerCase().includes(query),
                      ),
                      // Keep selected options in place and refresh their data from the server.
                      ...results.items,
                  ].map((item) => [item.value, item]),
              ).values(),
          )
        : options;
    const hasNestedOptions = items.some((item) => item.parentLabel);
    const value = props.multiple ? props.value : String(props.value);
    const selected = items.find((item) => item.value === value);
    const caption = props.multiple
        ? props.value.length
            ? `${props.value.length} selected`
            : placeholder
        : (selected?.label ??
          (lastChoice?.value === value ? lastChoice.label : selectedLabel) ??
          placeholder);

    return (
        <Select<string, boolean>
            multiple={props.multiple}
            name={name}
            required={required}
            disabled={disabled}
            value={value}
            items={items}
            onValueChange={(next) => {
                if (props.multiple) {
                    const values = Array.isArray(next) ? next : [];
                    props.onChange(
                        values,
                        items.filter((item) => values.includes(item.value)),
                    );
                } else if (typeof next === 'string') {
                    const choice = items.find((item) => item.value === next);
                    setLastChoice(choice);
                    props.onChange(next, choice);
                }
            }}
            open={open}
            onOpenChange={(next) => {
                if (next && spaceBelow && trigger && window.innerHeight - trigger.getBoundingClientRect().bottom < spaceBelow) {
                    trigger.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
                }
                setOpen(next);
                if (!next) setSearching(false);
                if (next && source) results.reload();
            }}
            filter={filterByLabel ? 'contains' : false}
            query={source ? results.query : undefined}
            onQueryChange={
                source
                    ? results.setQuery
                    : hasNestedOptions
                      ? (query) => setSearching(Boolean(query.trim()))
                      : undefined
            }
            onLoadMore={
                source && results.hasMore ? results.loadMore : undefined
            }
            status={source ? results.status : undefined}
        >
            <SelectTrigger
                ref={setTrigger}
                id={id}
                aria-label={label}
                aria-describedby={props['aria-describedby']}
                aria-invalid={props['aria-invalid']}
                className={`choice-trigger ${className}`}
            >
                {props.leadingIcon}
                {props.triggerValue ?? <span>{caption}</span>}
                <ChevronDown aria-hidden="true" size={15} />
            </SelectTrigger>
            <SelectContent
                container={trigger?.closest('dialog, [role="dialog"]')}
                side="bottom"
                alignItemWithTrigger={spaceBelow ? false : props.alignItemWithTrigger}
                align="start"
                sideOffset={4}
                className={`choice-popup ${popupClassName}`}
                onKeyDownCapture={(event) => {
                    if (event.key === 'Escape') {
                        event.stopPropagation();
                        event.preventDefault();
                        setSearching(false);
                        setOpen(false);
                        trigger?.focus();
                    }
                }}
            >
                {searchable && (
                    <SelectInput
                        aria-label={`Search ${label.toLowerCase()}`}
                        placeholder="Search…"
                        maxLength={200}
                        autoComplete="off"
                    />
                )}
                <SelectList>
                    {(state) =>
                        (state.items as Choice[]).map((item) => (
                            <SelectItem
                                key={item.value}
                                value={item.value}
                                label={item.label}
                                disabled={item.disabled}
                                aria-label={
                                    item.parentLabel ? `${item.label}, ${item.parentLabel}` : undefined
                                }
                                data-indented={item.depth && !searching ? '' : undefined}
                                style={
                                    item.depth
                                        ? ({ '--choice-depth': item.depth } as CSSProperties)
                                        : undefined
                                }
                            >
                                {props.renderItem
                                    ? props.renderItem(item)
                                    : item.parentLabel && searching
                                      ? (
                                          <span className="choice-option-caption">
                                              <span>{item.label}</span>
                                              <span className="choice-option-parent">
                                                  {item.parentLabel}
                                              </span>
                                          </span>
                                        )
                                      : item.label}
                                <SelectItemIndicator>
                                    <Check aria-hidden="true" size={15} />
                                </SelectItemIndicator>
                            </SelectItem>
                        ))
                    }
                </SelectList>
                <SelectEmpty>
                    {(state) =>
                        state.empty &&
                        !state.loading &&
                        results.status !== 'error'
                            ? 'No matches'
                            : null
                    }
                </SelectEmpty>
                {source && results.status === 'loading' && (
                    <p role="status">Loading…</p>
                )}
                {source && results.status === 'error' && (
                    <p role="status">
                        Couldn’t load options.{' '}
                        <button type="button" onClick={results.reload}>
                            Retry
                        </button>
                    </p>
                )}
                {source && results.hasMore && results.status !== 'loading' && (
                    <button
                        className="choice-more"
                        type="button"
                        onClick={results.loadMore}
                    >
                        Load more
                    </button>
                )}
                {popupNote && <p className="choice-popup-note">{popupNote}</p>}
            </SelectContent>
        </Select>
    );
}
