import { StorefrontLink } from '@/components/storefront/storefront-link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { Records } from '@/data/homepage';
import { FragranceEdit, Photo } from './fragrance-edits';
import type { Fragrance } from './fragrances';
import { HouseHero } from './house-hero';
import type { HouseHomepage, Shelf } from './homepage-content';
import {
    occasions,
    sectionContent,
    sectionText,
    sectionTitle,
    selectedCards,
    type HouseSection,
} from './house-sections';

function OccasionLinks({
    section,
    homepage,
    label,
}: {
    section: HouseSection;
    homepage: HouseHomepage;
    label: string;
}) {
    return (
        <nav className="occasion-links" id={section.occasionAnchor} aria-label={label}>
            <span>{label}</span>
            {homepage.sections
                .filter((item) => occasions.has(item.template))
                .map((item) => (
                    <StorefrontLink href={'#' + item.anchor} key={item.id}>
                        {sectionTitle(sectionContent(homepage, item)) || item.name} ↗
                    </StorefrontLink>
                ))}
        </nav>
    );
}

export function HouseSectionView({
    section,
    homepage,
    records,
    productFor,
    detailHref,
    renderCard,
    purchaseControls,
    openShelf,
    linkTo,
    preview = false,
    primary = false,
}: {
    section: HouseSection;
    homepage: HouseHomepage;
    records: Records;
    productFor: (id: string) => Fragrance | undefined;
    detailHref: (product: Fragrance) => string | undefined;
    renderCard: (product: Fragrance, showFamily?: boolean) => ReactNode;
    purchaseControls?: (product: Fragrance) => ReactNode;
    openShelf?: (shelf: Shelf) => void;
    linkTo: (href: string) => string;
    preview?: boolean;
    primary?: boolean;
}) {
    const headingId = useId();
    const content = sectionContent(homepage, section);
    const { anchor, template } = section;
    const Heading = primary ? 'h1' : 'h2';

    if (section.source !== 'preset') {
        const cards = selectedCards(section, records);
        const title = sectionTitle(content) || section.name;
        const description = sectionText(content.introduction || content.notes);
        const photo = sectionText(content.image || content.backgroundImage);
        const photoAlt = sectionText(content.imageAlt);
        if (!cards.length && !preview) return null;

        const renderedCards = cards.map((card) => {
            const product =
                section.source === 'products' ? productFor('catalogue:' + card.value) : undefined;
            return product ? (
                renderCard(
                    {
                        ...product,
                        name: card.item.label || product.name,
                        image: card.item.image || product.image,
                        family: card.item.detail || product.family,
                    },
                    !Object.hasOwn(homepage.edits, template) || !!card.item.detail,
                )
            ) : (
                <StorefrontLink className="category-tile" href={card.href} key={card.value}>
                    <span className="tile-photo">
                        <Photo src={card.image} />
                    </span>
                    <span>
                        {card.label} <ArrowUpRight aria-hidden="true" size={14} />
                    </span>
                    {card.detail && <span className="house-catalogue-detail">{card.detail}</span>}
                </StorefrontLink>
            );
        });

        if (cards.length && Object.hasOwn(homepage.edits, template) && section.source === 'products') {
            return (
                <FragranceEdit
                    edit={{ id: template, name: title, image: photo }}
                    anchor={anchor}
                    primary={primary}
                    showImage={section.content?.image !== undefined}
                >
                    {renderedCards}
                </FragranceEdit>
            );
        }

        return (
            <section className="wrap house-catalogue-section" id={anchor} aria-labelledby={headingId}>
                <div
                    className={photo ? 'house-catalogue-heading with-photo' : 'house-catalogue-heading'}
                >
                    {photo && <Photo src={photo} alt={photoAlt} />}
                    <Heading id={headingId}>{title}</Heading>
                    {description && <p>{description}</p>}
                </div>
                {cards.length ? (
                    <div className="house-catalogue-grid">{renderedCards}</div>
                ) : (
                    <p className="house-catalogue-empty">
                        Choose catalogue entries to preview this section.
                    </p>
                )}
                {template === 'categories' && (
                    <OccasionLinks
                        section={section}
                        homepage={homepage}
                        label={sectionText(content.occasionTitle)}
                    />
                )}
            </section>
        );
    }

    if (template === 'hero') {
        const hero = content as HouseHomepage['hero'];
        return (
            <HouseHero
                anchor={anchor}
                primary={primary}
                preview={preview}
                hero={{ ...hero, actionHref: linkTo(hero.actionHref) }}
                productHref={(id) => productFor(id)?.product?.href}
            />
        );
    }

    if (template === 'categories') {
        const categories = content as HouseHomepage['categories'];
        return (
            <section id={anchor} className="category-section wrap" aria-labelledby={headingId}>
                <Heading id={headingId} data-reveal>
                    {categories.title} <span className="heading-accent">{categories.accent}</span>
                </Heading>
                <div className="category-tiles" data-reveal>
                    {Object.entries(categories.tiles).map(([id, tile]) => {
                        const card = (
                            <>
                                <span className="tile-photo">
                                    <Photo src={tile.image} />
                                </span>
                                <span>
                                    {tile.label} <span aria-hidden="true">↗</span>
                                </span>
                            </>
                        );
                        return !tile.href && id !== 'all' && Object.hasOwn(homepage.shelves, id) ? (
                            <button
                                type="button"
                                className="category-tile"
                                onClick={() => openShelf?.(id as Shelf)}
                                key={id}
                            >
                                {card}
                            </button>
                        ) : (
                            <StorefrontLink
                                className="category-tile"
                                href={linkTo(tile.href || (id === 'all' ? '/products' : '#' + anchor))}
                                key={id}
                            >
                                {card}
                            </StorefrontLink>
                        );
                    })}
                </div>
                <OccasionLinks section={section} homepage={homepage} label={categories.occasionTitle} />
            </section>
        );
    }

    if (template === 'featured') {
        const spotlight = content as HouseHomepage['spotlight'];
        const product = productFor(spotlight.productId);
        if (!product && !preview) return null;
        const href = product && detailHref(product);
        const title = spotlight.title || product?.name || section.name;
        const productChanged = spotlight.productId !== homepage.spotlight.productId;
        const photo =
            productChanged && !Object.hasOwn(section.content ?? {}, 'image')
                ? product?.image || spotlight.image
                : spotlight.image;
        const alt =
            productChanged && !Object.hasOwn(section.content ?? {}, 'imageAlt')
                ? product?.name || spotlight.imageAlt
                : spotlight.imageAlt;
        return (
            <section className="spotlight" id={anchor} aria-labelledby={headingId}>
                <div className="spotlight-art">
                    <Photo src={photo} alt={alt} />
                </div>
                <div className="spotlight-copy" data-reveal>
                    <p className="overline">{spotlight.eyebrow}</p>
                    <Heading id={headingId}>
                        {href ? (
                            <StorefrontLink className="house-product-text-link" href={href}>
                                {title}
                            </StorefrontLink>
                        ) : (
                            title
                        )}
                    </Heading>
                    <p>{spotlight.notes || product?.notes.filter(Boolean).join(' · ')}</p>
                    {product && purchaseControls?.(product)}
                </div>
            </section>
        );
    }

    if (template === 'families') {
        const families = content as HouseHomepage['families'];
        return (
            <section className="family-section wrap" id={anchor} aria-labelledby={headingId}>
                <Heading data-reveal id={headingId}>
                    {families.title} <span className="heading-accent">{families.accent}</span>
                </Heading>
                <div className="family-tiles" data-reveal>
                    {Object.entries(families.tiles).map(([id, tile]) => (
                        <StorefrontLink href={linkTo(tile.href)} key={id}>
                            <Photo src={tile.image} />
                            <span>
                                {tile.label} <ArrowRight aria-hidden="true" size={16} />
                            </span>
                        </StorefrontLink>
                    ))}
                </div>
            </section>
        );
    }

    if (template === 'lookbook') {
        const lookbook = content as HouseHomepage['community'];
        return (
            <section className="community wrap" id={anchor} aria-labelledby={headingId}>
                <Heading id={headingId} data-reveal>
                    {lookbook.title}
                </Heading>
                <div className="lookbook" data-reveal>
                    {Object.entries(lookbook.tiles).map(([id, tile]) => {
                        const product = productFor(tile.productId);
                        const href = product && detailHref(product);
                        return (
                            (href || preview) && (
                                <StorefrontLink key={id} href={href}>
                                    <Photo src={tile.image} />
                                    <span>{tile.label || product?.name || ''} ↗</span>
                                </StorefrontLink>
                            )
                        );
                    })}
                </div>
            </section>
        );
    }

    const edit = content as HouseHomepage['edits'][typeof template];
    const products = edit.products.flatMap((id) => {
        const product = productFor(id);
        return product ? [product] : [];
    });
    return (
        (preview || products.length > 0) && (
            <FragranceEdit
                edit={{ ...edit, id: template }}
                anchor={anchor}
                primary={primary}
                showImage={section.content?.image !== undefined}
            >
                {products.map((product) => renderCard(product))}
            </FragranceEdit>
        )
    );
}
