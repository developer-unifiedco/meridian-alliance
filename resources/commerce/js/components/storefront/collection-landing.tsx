import { Link, router } from '@inertiajs/react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { BrandTile } from '@/components/storefront/brand-tile';
import {
    CataloguePagination,
    type CataloguePages,
} from '@/components/storefront/catalogue-pagination';
import { CatalogueSort } from '@/components/storefront/catalogue-sort';
import { ProductCard } from '@/components/storefront/product-card';
import { brandProfile } from '@/data/brand-profiles';
import { shoppingProductFromCard, type CatalogueCard } from '@/data/homepage';

type FilterOption = { value: string; label: string; href: string };
type CategoryOption = FilterOption & { parentId: string | null };
type Filters = {
    category: string | null;
    collection: string | null;
    sort: string | null;
};

export type CollectionLandingProps = {
    source: 'brands' | 'categories' | 'collections';
    memberSource: 'brands' | 'products';
    record: CatalogueCard & { slug: string };
    description?: string | null;
    language: 'en' | 'ar';
    brand: CatalogueCard | null;
    related: { categories: CategoryOption[]; collections: FilterOption[] };
    filters: Filters;
    members: CataloguePages & { data: CatalogueCard[]; total: number };
};

const directoryLabels = {
    en: {
        brands: 'Brands',
        categories: 'Categories',
        collections: 'Collections',
    },
    ar: {
        brands: 'العلامات التجارية',
        categories: 'الفئات',
        collections: 'المجموعات',
    },
};

export function CollectionLanding({
    source,
    memberSource,
    record,
    description,
    language,
    brand,
    related,
    filters,
    members,
}: CollectionLandingProps) {
    const [failedImage, setFailedImage] = useState('');
    const image = record.image !== failedImage ? record.image : '';
    const summary =
        description?.trim() ||
        (source === 'brands' ? brandProfile(record.slug, language) : undefined);
    const isArabic = language === 'ar';
    const brands = memberSource === 'brands';
    const itemsLabel = brands
        ? directoryLabels[language].brands
        : isArabic
          ? 'المنتجات'
          : 'Products';
    const countNoun = isArabic
        ? brands
            ? 'علامة تجارية'
            : 'منتج'
        : (brands ? 'brand' : 'product') + (members.total === 1 ? '' : 's');
    const count =
        new Intl.NumberFormat(language).format(members.total) + ' ' + countNoun;

    const categoryIds = new Set(related.categories.map(({ value }) => value));
    const categories = related.categories.filter(
        ({ parentId }) => !parentId || !categoryIds.has(parentId),
    );
    const selectedCategory = related.categories.find(
        ({ value }) => value === filters.category,
    );
    const parent =
        selectedCategory?.parentId && categoryIds.has(selectedCategory.parentId)
            ? selectedCategory.parentId
            : selectedCategory?.value;
    const children = parent
        ? related.categories.filter(({ parentId }) => parentId === parent)
        : [];
    const hasFilters = categories.length > 0 || related.collections.length > 0;
    const all = { category: null, collection: null };

    function pageHref(next: Partial<Filters> = {}) {
        const params = new URLSearchParams();
        const state = { ...filters, ...next };
        if (brand) params.set('brand', brand.value);
        for (const [name, value] of Object.entries(state)) {
            if (value) params.set(name, value);
        }
        return params.size
            ? record.href + '?' + params.toString()
            : record.href;
    }

    function chip(option: FilterOption, active: boolean) {
        return (
            <Link
                key={option.value}
                href={option.href}
                className="shop-collection"
                aria-current={active ? 'true' : undefined}
                preserveScroll
                preserveState
            >
                {option.label}
            </Link>
        );
    }

    return (
        <main id="main" tabIndex={-1} className="collection-page wrap">
            <nav
                className="product-detail-breadcrumbs"
                aria-label={isArabic ? 'مسار التنقل' : 'Breadcrumb'}
            >
                <ol>
                    <li>
                        <Link href="/">{isArabic ? 'الرئيسية' : 'Home'}</Link>
                    </li>
                    <li>
                        <ChevronRight aria-hidden="true" />
                        <Link href={'/' + source}>
                            {directoryLabels[language][source]}
                        </Link>
                    </li>
                    <li aria-current="page">
                        <ChevronRight aria-hidden="true" />
                        <span>{record.label}</span>
                    </li>
                </ol>
            </nav>
            <header className="collection-hero">
                <div className="collection-intro">
                    <h1>{record.label}</h1>
                    {summary && (
                        <p className="collection-description">{summary}</p>
                    )}
                    <div className="collection-meta">
                        <span aria-live="polite" aria-atomic="true">
                            {count}
                        </span>
                        {brand && (
                            <Link
                                className="collection-link collection-scope"
                                href={brand.href}
                            >
                                {isArabic ? 'المزيد من ' : 'More from '}
                                {brand.label}
                                <ArrowRight aria-hidden="true" />
                            </Link>
                        )}
                    </div>
                </div>
                {image && (
                    <div className="collection-cover">
                        <img
                            src={image}
                            alt=""
                            width={720}
                            height={360}
                            fetchPriority="high"
                            onError={() => setFailedImage(image)}
                        />
                    </div>
                )}
            </header>

            <section
                id="collection-contents"
                aria-label={itemsLabel}
                className="collection-contents"
            >
                {!brands && (
                    <div className="discovery-toolbar">
                        {hasFilters && (
                            <nav
                                className="discovery-filters"
                                aria-label={
                                    isArabic
                                        ? 'فلاتر المنتجات'
                                        : 'Product filters'
                                }
                            >
                                {chip(
                                    {
                                        value: 'all',
                                        label: isArabic ? 'الكل' : 'All',
                                        href: pageHref(all),
                                    },
                                    !filters.category && !filters.collection,
                                )}
                                {categories.map((category) =>
                                    chip(category, parent === category.value),
                                )}
                                {children.length > 0 && (
                                    <div
                                        className="discovery-chip-group"
                                        role="group"
                                        aria-label={
                                            isArabic
                                                ? 'الفئات الفرعية'
                                                : 'Subcategories'
                                        }
                                    >
                                        {children.map((category) =>
                                            chip(
                                                category,
                                                filters.category ===
                                                    category.value,
                                            ),
                                        )}
                                    </div>
                                )}
                                {related.collections.length > 0 && (
                                    <div
                                        className="discovery-chip-group"
                                        role="group"
                                        aria-label={
                                            directoryLabels[language]
                                                .collections
                                        }
                                    >
                                        {related.collections.map((collection) =>
                                            chip(
                                                collection,
                                                filters.collection ===
                                                    collection.value,
                                            ),
                                        )}
                                    </div>
                                )}
                            </nav>
                        )}
                        <div className="discovery-sort">
                            <CatalogueSort
                                language={language}
                                value={filters.sort ?? ''}
                                onChange={(sort) =>
                                    router.visit(pageHref({ sort }), {
                                        preserveScroll: true,
                                        preserveState: true,
                                    })
                                }
                            />
                        </div>
                    </div>
                )}
                {members.data.length ? (
                    <div
                        className={
                            brands
                                ? 'collection-brand-grid'
                                : 'product-grid catalogue-products-grid'
                        }
                    >
                        {members.data.map((item) =>
                            brands ? (
                                <BrandTile brand={item} key={item.value} />
                            ) : (
                                <ProductCard
                                    product={shoppingProductFromCard(item)}
                                    key={item.value}
                                />
                            ),
                        )}
                    </div>
                ) : (
                    <div className="collection-empty">
                        <p>
                            {brands
                                ? isArabic
                                    ? 'لا توجد علامات تجارية في هذه المجموعة.'
                                    : 'No brands are available in this collection.'
                                : isArabic
                                  ? 'لا توجد منتجات متاحة لهذا الاختيار.'
                                  : 'No products are available for this selection.'}
                        </p>
                        <Link
                            className="collection-link"
                            href={
                                filters.category || filters.collection
                                    ? pageHref(all)
                                    : '/products'
                            }
                            preserveScroll={Boolean(
                                filters.category || filters.collection,
                            )}
                        >
                            {filters.category || filters.collection
                                ? isArabic
                                    ? 'مسح الفلاتر'
                                    : 'Clear filters'
                                : isArabic
                                  ? 'تصفّح جميع المنتجات'
                                  : 'Browse all products'}
                            <ArrowRight aria-hidden="true" />
                        </Link>
                    </div>
                )}
                <CataloguePagination
                    pages={members}
                    label={
                        brands
                            ? isArabic
                                ? 'صفحات العلامات التجارية'
                                : 'Brand pages'
                            : isArabic
                              ? 'صفحات المنتجات'
                              : 'Product pages'
                    }
                    anchor="#collection-contents"
                />
            </section>
        </main>
    );
}
