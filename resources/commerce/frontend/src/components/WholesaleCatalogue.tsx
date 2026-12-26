import { useState } from 'react';
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
    SelectLabel,
} from '@ui-sdk/react/select';
import type { Product } from '../catalogue';
import { cartonCount, useQuote } from '../quote';
import { CartonQuantity } from './CartonQuantity';
import { loadWholesale, useWholesale } from '../wholesale';
import './wholesale.css';

function Icon({ name }: { name: string }) {
    return (
        <svg className="icon" aria-hidden="true">
            <use href={`#icon-${name}`} />
        </svg>
    );
}

function ProductRow({ product, count }: { product: Product; count: number }) {
    return (
        <li className="trade-row" data-selected={count > 0}>
            <button
                type="button"
                className="trade-product"
                data-product={product.code}
                aria-haspopup="dialog"
            >
                {product.image ? <img src={product.image} width="92" height="76" alt="" loading="lazy" /> : <span className="trade-product-placeholder" aria-hidden="true"><Icon name="bag" /></span>}
                <span>
                    <strong>{product.name}</strong>
                    <small>
                        {product.brand} · {product.sku}
                    </small>
                </span>
            </button>
            <span className="trade-pack">
                <strong>{product.pack}</strong>
                {product.weight && <small>{product.weight} per carton</small>}
            </span>
            <CartonQuantity product={product} count={count} />
        </li>
    );
}

export function WholesaleCatalogue() {
    const quantities = useQuote();
    const { catalogue: wholesale, error } = useWholesale();
    const catalogue = wholesale?.groups ?? [];
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('all');
    const tokens = query.trim().toLowerCase().split(/\s+/);
    const groups = catalogue
        .filter((group) => category === 'all' || group.id === category)
        .map((group) => ({
            ...group,
            products: group.products.filter((p) => {
                const text = [p.name, p.brand, p.sku, p.code, p.category].join(' ').toLowerCase();
                return tokens.every((token) => text.includes(token));
            }),
        }))
        .filter((group) => group.products.length > 0);
    const matches = groups.reduce((n, group) => n + group.products.length, 0);
    const total = cartonCount();

    return (
        <section
            className="trade trade-catalogue"
            id="wholesale"
            aria-labelledby="trade-heading"
            tabIndex={-1}
        >
            <div className="page-width">
                <div className="trade-links">
                    <a href="/">
                        <Icon name="left" />
                        Back to Meridian
                    </a>
                    <a
                        href="/meridian-assets/assets/Meridian_Russian_Catalogue_Without_Prices.pdf"
                        download
                    >
                        Download PDF
                        <svg className="icon" aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
                        </svg>
                    </a>
                </div>
                <div className="trade-intro">
                    <div>
                        <h1 id="trade-heading">Wholesale catalogue</h1>
                        <p>Choose your carton quantities. Our team will email your quotation.</p>
                    </div>
                </div>
                <div className="trade-layout">
                    <div className="trade-products">
                        <div className="trade-tools">
                            <label className="trade-search">
                                <Icon name="search" />
                                <input
                                    type="search"
                                    name="product"
                                    autoComplete="off"
                                    spellCheck={false}
                                    placeholder="Search by product, brand or SKU…"
                                    aria-label="Search wholesale products by name, brand or SKU"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />
                            </label>
                            <div className="trade-filter">
                                <Select
                                    value={category}
                                    onValueChange={(value) => setCategory(value ?? 'all')}
                                >
                                    <SelectLabel className="sr-only">Product category</SelectLabel>
                                    <SelectTrigger className="trade-trigger">
                                        <SelectValue />
                                        <Icon name="down" />
                                    </SelectTrigger>
                                    <SelectContent className="trade-options">
                                        <SelectItem value="all">All categories</SelectItem>
                                        {catalogue.map((group) => (
                                            <SelectItem key={group.id} value={group.id}>
                                                {group.title}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="trade-results">
                            <span role="status">
                                {!wholesale
                                    ? error ? 'The wholesale catalogue could not be loaded.' : 'Loading catalogue…'
                                    : matches
                                    ? `${matches} ${matches === 1 ? 'SKU' : 'SKUs'}`
                                    : catalogue.length ? 'No products match your search.' : 'No products are currently available for wholesale.'}
                            </span>
                            {error && !wholesale && (
                                <button type="button" className="text-link" onClick={() => { void loadWholesale(); }}>Try again</button>
                            )}
                            {(query || category !== 'all') && (
                                <button
                                    type="button"
                                    className="text-link"
                                    onClick={() => {
                                        setQuery('');
                                        setCategory('all');
                                    }}
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                        {groups.map((group) => (
                            <div className="trade-group" key={group.id}>
                                <div className="trade-columns">
                                    <h2 id={group.id}>{group.title}</h2>
                                    <span aria-hidden="true">Carton size</span>
                                    <span aria-hidden="true">Cartons</span>
                                </div>
                                <ul aria-labelledby={group.id} className="trade-list">
                                    {group.products.map((product) => (
                                        <ProductRow
                                            key={product.code}
                                            product={product}
                                            count={quantities.get(product.sku) ?? 0}
                                        />
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                    <aside className="trade-summary" aria-label="Wholesale selection">
                        <div className="trade-tally">
                            <Icon name="bag" />
                            <div aria-live="polite" aria-atomic="true">
                                <strong>
                                    {total} {total === 1 ? 'carton' : 'cartons'}
                                </strong>
                                <span>
                                    {quantities.size}{' '}
                                    {quantities.size === 1 ? 'SKU' : 'SKUs'} selected
                                </span>
                            </div>
                        </div>
                        <button
                            type="button"
                            className="button button-gold"
                            data-open="quote"
                            aria-haspopup="dialog"
                            disabled={!total}
                        >
                            Request a quote <Icon name="right" />
                        </button>
                    </aside>
                </div>
            </div>
        </section>
    );
}
