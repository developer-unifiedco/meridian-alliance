import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('.', import.meta.url));
const groups = [
    ['Home & wholesale', ['frontend/src']],
    [
        'Retail catalogue',
        [
            'js/pages/product-details.tsx',
            'js/pages/catalogue-directory.tsx',
            'js/pages/discover.tsx',
        ],
    ],
    [
        'Checkout & account',
        [
            'js/pages/checkout.tsx',
            'js/pages/checkout-bag.tsx',
            'js/pages/auth',
            'js/pages/customer-account',
            'js/pages/customer-orders',
            'js/pages/customer-support',
            'js/layouts/auth-layout.tsx',
        ],
    ],
    [
        'Navigation & shared controls',
        [
            'js/layouts/meridian-commerce-layout.tsx',
            'js/components/storefront',
            'js/components/choice-dropdown.tsx',
            'js/hooks/storefront-state.tsx',
        ],
    ],
];
const serverCopy = {
    'Checkout & account': [
        'Http/Controllers/CheckoutController.php',
        'Http/Controllers/CustomerAccountController.php',
        'Http/Controllers/CustomerOrderController.php',
        'Http/Controllers/ShoppingCountryController.php',
        'Http/Controllers/SupportController.php',
        'Checkout/DeliveryRates.php',
        'Support/CustomerPhone.php',
    ],
    'Home & wholesale': ['Http/Controllers/WholesaleQuoteController.php'],
    'Retail catalogue': [
        'Http/Controllers/ProductReviewController.php',
        'Http/Controllers/BagQuoteController.php',
    ],
};
const entries = new Map();
const pageScopes = {
    MeridianHero: 'hero',
    RangeRibbons: 'ribbons',
    WholesalePreview: 'wholesale-preview',
    ProductRails: 'products',
    WholesaleSection: 'wholesale-story',
    AboutSection: 'about',
    FaqSection: 'faq',
    Announcement: 'announcement',
    SiteFooter: 'footer',
    SiteHeader: 'navigation',
    MenuLinks: 'navigation',
    StorefrontSheets: 'navigation',
    ShopCatalogue: 'shop',
};
const fieldOrder = new Map();
const textProperties = new Set([
    'label',
    'title',
    'description',
    'message',
    'placeholder',
    'caption',
    'aria-label',
    'aria-description',
    'alt',
]);
const motionCopy = [
    'Range chapters',
    'Pause motion',
    'Resume motion',
    'Assortment stages',
    'Build your',
    'assortment',
    'Wholesale · UAE & export',
    'Mixed selection',
    'Five favourites in one assortment.',
    'Four flavours',
    'Request a quote',
    'Skip to wholesale details',
    'Mix milk candies, fruit jellies, pralines and wafers with four flavours of Parkur Mini.',
    'Previous product in {1}',
    'Next product in {1}',
    '{1} product navigation',
    '{1} — View {2}',
    'Fruit Jellies',
    'Milk Candies',
    'Pralines',
    'Wafers',
    'Parkur Mini',
    'Flower',
    'Jelly Candies',
    'Assorted',
    'Marmalade',
    'Fruit & Berry',
    'Jelly Mix',
    'Citrus',
    'Dolce Villa',
    'Creamy',
    'Milk Candy',
    'Original',
    'Azov',
    'Toffee',
    'Milk Filling',
    'Nanobons',
    'Hard Candy',
    'Kartoshka',
    'Praline',
    'Trepet',
    'Mini Dessert',
    'Dokanto',
    'Peanut',
    'Hazelnut',
    'With Peanut',
    'Puffed Rice',
    'Sunflower',
];

function add(source, group, explicit = false, scope, field) {
    source = source
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/&(?:apos|#39);/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
    if (
        source.length < 2 ||
        source.length > 2000 ||
        !/[A-Za-z]{2}/.test(source) ||
        /[<>]/.test(source)
    )
        return;
    if (!explicit && !/^[A-Z][a-z]+(?:[ .…’'!?&():–-]|$)/.test(source)) return;
    if (
        !explicit &&
        /^(?:GET|POST|DELETE|PUT|HTTP|https?|[A-Za-z]+: ?\/\/)(?:\W|$)/.test(
            source,
        )
    )
        return;
    const entry = entries.get(source) ?? { source, group };
    if (scope && !entry.sections?.[scope]) {
        const order = fieldOrder.get(scope) ?? 0;
        fieldOrder.set(scope, order + 1);
        entry.sections = { ...entry.sections, [scope]: { order, field } };
    }
    entries.set(source, entry);
}

function scan(relative, group) {
    const absolute = join(root, relative);
    if (!/\.[a-z]+$/.test(relative)) {
        for (const file of readdirSync(absolute))
            scan(join(relative, file), group);
        return;
    }
    if (
        !/\.(?:ts|tsx|js)$/.test(relative) ||
        /storefront-translation|StorefrontLanguage|storefront-content/.test(
            relative,
        )
    )
        return;
    const content = readFileSync(absolute, 'utf8');
    const scope = relative.startsWith('frontend/src/components/')
        ? pageScopes[
              relative
                  .split('/')
                  .at(-1)
                  .replace(/\.tsx$/, '')
          ]
        : undefined;
    const file = ts.createSourceFile(
        relative,
        content,
        ts.ScriptTarget.Latest,
        true,
    );

    const visit = (node) => {
        if (ts.isJsxText(node)) {
            const tag = ts.isJsxElement(node.parent)
                ? node.parent.openingElement.tagName.getText(file)
                : '';
            const label = /^h[1-6]$/.test(tag)
                ? 'Heading'
                : tag === 'a'
                  ? 'Link text'
                  : tag === 'summary'
                    ? 'Question'
                    : tag === 'p'
                      ? 'Paragraph'
                      : tag === 'button'
                        ? 'Button'
                        : 'Text';
            if (tag !== 'textPath')
                add(node.getText(file), group, true, scope, label);
        }
        if (
            ts.isStringLiteral(node) ||
            ts.isNoSubstitutionTemplateLiteral(node) ||
            ts.isTemplateExpression(node)
        ) {
            const parent = node.parent;
            const attribute = ts.isJsxAttribute(parent)
                ? parent
                : ts.isJsxExpression(parent) && ts.isJsxAttribute(parent.parent)
                  ? parent.parent
                  : null;
            if (
                !attribute ||
                textProperties.has(attribute.name.getText(file))
            ) {
                const property =
                    ts.isPropertyAssignment(parent) &&
                    textProperties.has(
                        parent.name.getText(file).replace(/['"]/g, ''),
                    );
                const value = ts.isTemplateExpression(node)
                    ? node.head.text +
                      node.templateSpans
                          .map(
                              (span, i) =>
                                  '{' + (i + 1) + '}' + span.literal.text,
                          )
                          .join('')
                    : node.text;
                const explicit = Boolean(
                    attribute || property || ts.isJsxExpression(parent),
                );
                if (value.includes('</')) {
                    for (const match of value.matchAll(/>([^<>]+)</g))
                        add(match[1], group, true);
                } else {
                    const name = attribute?.name.getText(file);
                    const label =
                        name === 'alt' || name === 'aria-label'
                            ? 'Accessibility label'
                            : name === 'placeholder'
                              ? 'Placeholder'
                              : 'Label';
                    add(
                        value,
                        group,
                        explicit,
                        explicit ? scope : undefined,
                        label,
                    );
                }
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(file);
}

for (const [group, paths] of groups) {
    for (const path of paths) scan(path, group);
}
for (const [group, paths] of Object.entries(serverCopy)) {
    for (const path of paths) {
        const php = readFileSync(join(root, '../../app', path), 'utf8');
        for (const [, quote, literal] of php.matchAll(
            /(['"])((?:\\.|(?!\1)[^\\\r\n])*)\1/g,
        )) {
            if (!/^[A-Z][a-z]+\s+\S/.test(literal)) continue;
            if (quote === '"' && /\$/.test(literal)) continue;
            add(literal.replace(/\\(['"])/g, '$1'), group);
        }
    }
}
for (const [index, text] of motionCopy.entries()) {
    const scope = index >= 3 && index <= 12 ? 'wholesale-story' : 'range';
    add(text, 'Home & wholesale', true, scope, 'Showcase text');
}
for (const text of [
    'Browse the Russian confectionery catalogue',
    'Mixed assortment enquiries welcome',
]) {
    add(text, 'Home & wholesale', true, 'announcement', 'Announcement');
}
for (const text of [
    'Category',
    'Brand',
    'Sort by',
    'Search products',
    'Name, brand or SKU…',
    'All products',
    'All categories',
    'All brands',
    'Catalogue order',
    'Name A–Z',
    'Name Z–A',
]) {
    add(text, 'Home & wholesale', true, 'shop', 'Filter label');
}
for (const text of [
    'Range showcase',
    'Milk candies',
    'Chocolate & snacks',
    'Fruit jellies',
    'Best Sellers',
]) {
    add(text, 'Home & wholesale', true);
}
const homepageHtml = readFileSync(join(root, 'frontend/index.html'), 'utf8');
for (const [, meta, title] of homepageHtml.matchAll(
    /<(?:meta\s(?:name="description"|property="og:(?:title|description)")\scontent="([^"]*)"|title>([^<]*))/g,
)) {
    add(meta ?? title, 'Home & wholesale', true);
}
const legacy = JSON.parse(
    readFileSync(join(root, 'frontend/src/catalogue.json'), 'utf8'),
);
for (const group of legacy) {
    add(group.title, 'Home & wholesale', true);
    add(group.brand, 'Home & wholesale', true);
    for (const product of group.products)
        add(product.name, 'Home & wholesale', true);
}
for (const { title } of JSON.parse(
    readFileSync(join(root, 'frontend/src/shop-collections.json'), 'utf8'),
)) {
    add(title, 'Home & wholesale', true);
}
const entriesInOrder = [...entries.values()].sort(
    (a, b) =>
        a.group.localeCompare(b.group, 'en') ||
        a.source.localeCompare(b.source, 'en'),
);
writeFileSync(
    join(root, 'data/storefront-copy.json'),
    JSON.stringify(entriesInOrder, null, 2) + '\n',
);
