import { useAsyncOptions } from '@ui-sdk/react/async-options';
import {
    Autocomplete,
    AutocompleteContent,
    AutocompleteEmpty,
    AutocompleteInput,
    AutocompleteItem,
    AutocompleteLabel,
    AutocompleteList,
    AutocompleteStatus,
} from '@ui-sdk/react/autocomplete';
import { useEffect, type Ref } from 'react';
import { loadChoicePage, type Choice } from '@/components/choice-dropdown';

export function CatalogueSearch({
    value,
    onChange,
    inputRef,
    popupClassName = 'catalogue-choice-popup',
}: {
    value: string;
    onChange: (value: string) => void;
    inputRef: Ref<HTMLInputElement>;
    popupClassName?: string;
}) {
    const results = useAsyncOptions<Choice>(async (query, context) =>
        query
            ? loadChoicePage(
                  '/api/storefront/catalogue/options/products',
                  query,
                  context,
              )
            : { items: [], hasMore: false },
    );
    const { query: requestedQuery, setQuery } = results;
    const query = value.trim();
    useEffect(() => {
        if (query !== requestedQuery) setQuery(query);
    }, [query, requestedQuery, setQuery]);

    return (
        <Autocomplete
            name="q"
            value={value}
            onValueChange={(next) => {
                onChange(next);
                setQuery(next.trim());
            }}
            items={results.items}
            filter={false}
            status={results.status}
            onLoadMore={results.hasMore ? results.loadMore : undefined}
        >
            <div className="catalogue-field">
                <AutocompleteLabel>Search products</AutocompleteLabel>
                <AutocompleteInput
                    id="catalogue-search"
                    ref={inputRef}
                    placeholder="Name or scent note…"
                    maxLength={200}
                    autoComplete="off"
                />
            </div>
            <AutocompleteContent
                align="start"
                sideOffset={4}
                className={`choice-popup ${popupClassName}`}
            >
                <AutocompleteList>
                    {(state) =>
                        (state.items as Choice[]).map((item) => (
                            <AutocompleteItem
                                key={item.value}
                                value={item.value}
                                label={item.label}
                            >
                                {item.label}
                            </AutocompleteItem>
                        ))
                    }
                </AutocompleteList>
                <AutocompleteStatus>
                    {(state) => (state.loading ? 'Searching…' : '')}
                </AutocompleteStatus>
                {results.status === 'error' && (
                    <p role="status">
                        Couldn’t load suggestions.{' '}
                        <button type="button" onClick={results.reload}>
                            Retry
                        </button>
                    </p>
                )}
                <AutocompleteEmpty>
                    {(state) =>
                        query &&
                        state.empty &&
                        !state.loading &&
                        results.status !== 'error'
                            ? 'No suggestions'
                            : null
                    }
                </AutocompleteEmpty>
            </AutocompleteContent>
        </Autocomplete>
    );
}
