import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Package } from 'lucide-react';
import { BrandImage, type BrandImages } from '@/components/admin/brand-image';
import { ProductIdentity } from '@/components/admin/product-identity';
import {
    ProductPagination,
    type ProductPaginationData,
} from '@/components/admin/product-pagination';
import { ViewButton } from '@/components/admin/view-button';

type Props = {
    brand: BrandImages & { id: number; name: string; is_active: boolean };
    products: ProductPaginationData & {
        data: {
            id: number;
            name: string;
            sku: string | null;
            image_path: string | null;
            category: { name: string; parent: { name: string } | null };
            units_left: number | null;
        }[];
    };
};

export default function BrandShow({ brand, products }: Props) {
    return (
        <>
            <Head title={`${brand.name} · Brands`} />
            <section className="admin-glass-card flex min-h-0 flex-1 flex-col overflow-hidden p-4 text-admin-ink sm:p-5">
                <header className="flex shrink-0 items-center gap-3 border-b border-admin-line pb-4">
                    <Link
                        href="/admin/brands"
                        aria-label="Back to brands"
                        title="Back to brands"
                        className="admin-glass-pill inline-flex size-10 shrink-0 items-center justify-center rounded-full text-admin-muted hover:text-admin-ink"
                    >
                        <ArrowLeft aria-hidden="true" className="size-4" />
                    </Link>
                    <BrandImage name={brand.name} logo={brand.logo} catalogue_image={brand.catalogue_image} />
                    <div className="min-w-0">
                        <h1 className="text-lg font-semibold wrap-anywhere">
                            {brand.name}
                        </h1>
                        <p className="text-[13px] text-admin-muted">
                            {brand.is_active ? 'Active' : 'Hidden'} ·{' '}
                            {products.total}{' '}
                            {products.total === 1 ? 'product' : 'products'}
                        </p>
                    </div>
                </header>
                {products.data.length ? (
                    <div
                        className="min-h-0 flex-1 overflow-auto"
                        role="region"
                        aria-label="Brand products"
                        tabIndex={0}
                    >
                        <table className="brand-products-table w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-2 text-left">
                            <caption className="sr-only">
                                Products for {brand.name}
                            </caption>
                            <colgroup>
                                <col className="w-[40%] sm:w-[47%]" />
                                <col />
                                <col className="w-12 sm:w-24" />
                                <col className="w-11 sm:w-20" />
                            </colgroup>
                            <thead className="sticky top-0 z-10 bg-[var(--option-bg)] text-sm font-semibold text-admin-muted">
                                <tr>
                                    <th scope="col">Product</th>
                                    <th scope="col">Category</th>
                                    <th
                                        scope="col"
                                        className="text-right sm:whitespace-nowrap"
                                    >
                                        Units left
                                    </th>
                                    <th scope="col" className="text-right">
                                        <span className="sr-only sm:not-sr-only">
                                            Actions
                                        </span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {products.data.map((product) => (
                                    <tr key={product.id}>
                                        <th scope="row">
                                            <ProductIdentity
                                                compact
                                                id={product.id}
                                                name={product.name}
                                                imagePath={product.image_path}
                                                description={product.sku ?? '—'}
                                            />
                                        </th>
                                        <td>
                                            <div className="text-sm font-semibold wrap-anywhere">
                                                {product.category.name}
                                            </div>
                                            {product.category.parent && (
                                                <div className="text-[13px] font-medium wrap-anywhere text-admin-muted">
                                                    {
                                                        product.category.parent
                                                            .name
                                                    }
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-right text-sm font-semibold tabular-nums">
                                            {product.units_left ?? 0}
                                        </td>
                                        <td className="text-right">
                                            <ViewButton
                                                href={`/admin/products/${product.id}`}
                                                label={`View ${product.name}`}
                                                title="View product, variants & batches"
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-2 py-6 text-center text-sm text-admin-subtle">
                        <Package
                            aria-hidden="true"
                            className="size-8 opacity-60"
                        />
                        {products.total
                            ? 'No products on this page.'
                            : 'No products assigned to this brand yet.'}
                    </div>
                )}
                {products.total > 0 && <ProductPagination page={products} />}
            </section>
        </>
    );
}
