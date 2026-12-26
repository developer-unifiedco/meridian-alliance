import { Link } from '@inertiajs/react';
import { ArrowUpRight, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { BrandTile } from '@/components/storefront/brand-tile';
import {
    CataloguePagination,
    type CataloguePages,
} from '@/components/storefront/catalogue-pagination';
import type { CatalogueCard } from '@/data/homepage';

const directories = {
    categories: 'Categories',
    collections: 'Collections',
    brands: 'Brands',
};

type Entry = CatalogueCard & { caption: string | null; hasCover: boolean };
type Props = {
    source: keyof typeof directories;
    entries: CataloguePages & {
        data: Entry[];
        total: number;
        from: number | null;
        to: number | null;
    };
};

function DirectoryTile({ entry }: { entry: Entry }) {
    const [failedImage, setFailedImage] = useState('');
    return (
        <Link className="directory-tile" href={entry.href}>
            <div className="directory-art" data-cover={entry.hasCover}>
                {entry.image && failedImage !== entry.image ? (
                    <img
                        alt=""
                        src={entry.image}
                        width={600}
                        height={400}
                        loading="lazy"
                        onError={() => setFailedImage(entry.image)}
                    />
                ) : (
                    <span aria-hidden="true">{entry.label.slice(0, 1)}</span>
                )}
            </div>
            <div className="directory-caption">
                <div>
                    {entry.caption && <span>{entry.caption}</span>}
                    <h2>{entry.label}</h2>
                </div>
                <ArrowUpRight aria-hidden="true" />
            </div>
        </Link>
    );
}

export default function CatalogueDirectory({ source, entries }: Props) {
    const title = directories[source];
    return (
        <main
            id="main"
            tabIndex={-1}
            className="wrap directory-page"
            data-directory={source}
        >
            <nav className="product-detail-breadcrumbs" aria-label="Breadcrumb">
                <ol>
                    <li>
                        <Link href="/">Home</Link>
                    </li>
                    <li aria-current="page">
                        <ChevronRight aria-hidden="true" />
                        {title}
                    </li>
                </ol>
            </nav>
            <header className="directory-heading">
                <h1>{title}</h1>
                {entries.from !== null && (
                    <p>
                        {entries.from}–{entries.to} of {entries.total}
                    </p>
                )}
            </header>
            {entries.data.length ? (
                <div
                    className={
                        source === 'brands'
                            ? 'collection-brand-grid'
                            : 'directory-grid'
                    }
                >
                    {entries.data.map((entry) =>
                        source === 'brands' ? (
                            <BrandTile brand={entry} key={entry.value} />
                        ) : (
                            <DirectoryTile entry={entry} key={entry.value} />
                        ),
                    )}
                </div>
            ) : (
                <div className="collection-empty">
                    <p>
                        {entries.total
                            ? 'There are no results on this page.'
                            : `No ${source} available yet.`}
                    </p>
                    <Link
                        className="collection-link"
                        href={entries.total ? '/' + source : '/products'}
                    >
                        {entries.total
                            ? 'View the first page'
                            : 'Browse all products'}
                    </Link>
                </div>
            )}
            {entries.data.length > 0 && (
                <CataloguePagination pages={entries} label={title + ' pages'} />
            )}
        </main>
    );
}
