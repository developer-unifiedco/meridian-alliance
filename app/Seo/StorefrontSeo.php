<?php

namespace App\Seo;

use App\Models\Product;
use App\Support\StorefrontLocale;
use Illuminate\Support\Js;
use Illuminate\Support\Str;

final class StorefrontSeo
{
    private const BRAND = 'Meridian Alliance';

    public static function url(string $path): string
    {
        return rtrim(config('app.url'), '/').'/'.ltrim($path, '/');
    }

    /** @return list<string> */
    public static function listing(bool $filtered, int $page = 1): array
    {
        return self::head(
            self::pagedTitle('Shop All Sweets & Snacks', $page),
            'Shop chocolates, candies, jellies and snack bars by piece or retail pack from Meridian Alliance.',
            self::pagedPath('/products', $filtered ? 1 : $page),
            '/meridian-assets/assets/hero-confectionery.webp',
            index: ! $filtered,
        );
    }

    /**
     * @param  'brands'|'categories'|'collections'  $source
     * @return list<string>
     */
    public static function directory(string $source, int $page): array
    {
        $name = ucfirst($source);
        $description = match ($source) {
            'brands' => 'Browse the brands available at '.self::BRAND.'.',
            'categories' => 'Browse chocolates, candies, jellies and snacks by category at '.self::BRAND.'.',
            'collections' => 'Explore sweets and snack assortments from '.self::BRAND.'.',
        };
        $path = self::pagedPath('/'.$source, $page);

        return self::head(self::pagedTitle($name, $page), $description, $path, schema: [self::breadcrumbs([[$name, $path]])]);
    }

    /**
     * @param  array{label: string, href: string, detail: ?string, image: string}  $card
     * @return list<string>
     */
    public static function discovery(string $source, array $card, int $page, bool $filtered = false): array
    {
        $path = self::pagedPath($card['href'], $filtered ? 1 : $page);
        $description = $card['detail'] ?: "Explore {$card['label']} and browse the selection at ".self::BRAND.'.';

        return self::head(self::pagedTitle($card['label'], $page), $description, $path, $card['image'],
            index: ! $filtered, schema: [self::breadcrumbs([[ucfirst($source), '/'.$source], [$card['label'], $path]])]);
    }

    /**
     * @param  array{href: string, brand: string, image: string}  $card
     * @return list<string>
     */
    public static function product(Product $product, array $card): array
    {
        $path = $card['href'];
        $brand = $card['brand'];
        $name = StorefrontLocale::text($product, 'name', '');
        $description = StorefrontLocale::text($product, 'description') ?: ($brand
            ? "Explore {$name} by {$brand} at ".self::BRAND.'.'
            : "Explore {$name} at ".self::BRAND.'.');
        $details = array_filter([
            '@type' => 'Product', '@id' => self::url($path).'#product',
            'url' => self::url($path), 'name' => $name, 'description' => $description,
            'brand' => $card['brand'] ? ['@type' => 'Brand', 'name' => $card['brand']] : null,
            'image' => self::image($card['image']),
            'offers' => $product->variants->map(fn ($variant) => [
                '@type' => 'Offer', 'url' => self::url($path.'?variant='.$variant->id),
                'name' => StorefrontLocale::text($variant, 'name'), 'priceCurrency' => $variant->cataloguePrice()['currency'], 'price' => $variant->cataloguePrice()['price'],
                'availability' => $variant->available_quantity > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            ])->all(),
        ]);
        $crumbs = [['Shop', '/products']];
        foreach ([$product->category?->parent, $product->category] as $category) {
            if ($category?->is_active) {
                $crumbs[] = [StorefrontLocale::text($category, 'name', ''), '/discover/categories/'.$category->id];
            }
        }
        $crumbs[] = [$name, $path];

        return self::head(self::pagedTitle($name, 1), $description, $path, $card['image'], 'product', [$details, self::breadcrumbs($crumbs)]);
    }

    /**
     * @param  list<array{string, string}>  $trail
     * @return array<string, mixed>
     */
    private static function breadcrumbs(array $trail): array
    {
        $items = [];
        foreach ([['Home', '/'], ...$trail] as [$name, $path]) {
            $items[] = ['@type' => 'ListItem', 'position' => count($items) + 1, 'name' => $name, 'item' => self::url($path)];
        }

        return ['@type' => 'BreadcrumbList', 'itemListElement' => $items];
    }

    private static function pagedTitle(string $name, int $page): string
    {
        return $name.($page > 1 ? ' – Page '.$page : '').' | '.self::BRAND;
    }

    private static function pagedPath(string $path, int $page): string
    {
        return $path.($page > 1 ? '?page='.$page : '');
    }

    private static function image(?string $image): ?string
    {
        if (! $image) {
            return null;
        }

        return preg_match('~^https?://~i', $image) ? $image : self::url($image);
    }

    /**
     * @param  list<array<string, mixed>>  $schema
     * @return list<string> Complete, escaped Inertia head elements.
     */
    private static function head(string $title, string $description, string $path, ?string $image = null, string $type = 'website', array $schema = [], bool $index = true): array
    {
        $title = Str::squish($title);
        $description = Str::limit(Str::squish(strip_tags($description)), 160, preserveWords: true);
        $url = self::url($path);
        $image = self::image($image) ?? self::url('/meridian-assets/assets/hero-confectionery.webp');
        $tags = [
            '<title data-inertia="">'.e($title).'</title>',
            '<link data-inertia="canonical" rel="canonical" href="'.e($url).'">',
        ];
        $meta = [
            'description' => $description, 'robots' => $index ? 'index, follow, max-image-preview:large' : 'noindex, follow',
            'og:site_name' => self::BRAND, 'og:type' => $type, 'og:title' => $title, 'og:description' => $description,
            'og:url' => $url, 'og:image' => $image, 'twitter:card' => 'summary_large_image',
            'twitter:title' => $title, 'twitter:description' => $description, 'twitter:image' => $image,
        ];
        foreach ($meta as $key => $value) {
            $attribute = str_starts_with($key, 'og:') ? 'property' : 'name';
            $tags[] = '<meta data-inertia="'.$key.'" '.$attribute.'="'.$key.'" content="'.e($value).'">';
        }
        if ($schema) {
            $tags[] = '<script data-inertia="schema" type="application/ld+json">'.Js::encode(['@context' => 'https://schema.org', '@graph' => $schema]).'</script>';
        }

        return $tags;
    }
}
