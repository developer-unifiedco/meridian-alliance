import { addCartons } from './quote';
import { wholesaleCatalogue } from './wholesale';
import { trackActivity } from '../../js/storefront/activity';

function escapeHtml(text) {
    return String(text).replace(
        /[&<>"']/g,
        (character) =>
            ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;',
            })[character],
    );
}

/**
 * @param {{ root?: Document | HTMLElement, retail?: boolean, loadSearchCatalogue?: () => Promise<void> }} options
 */
export function initializeStorefront(catalogue, wholesalePage = false, options = {}) {
    const { root = document, retail = false, loadSearchCatalogue } = options;
    const events = new AbortController();
    const listen = (target, type, handler, options) =>
        target?.addEventListener(type, handler, { ...options, signal: events.signal });
    let products = catalogue.flatMap((group) => group.products);
    let items = new Map(products.map((product) => [product.code, product]));
    const currentWholesale = () =>
        wholesaleCatalogue()?.groups.flatMap((group) => group.products) ?? [];
    const wholesaleProduct = (sku) => currentWholesale().find((item) => item.sku === sku);
    const search = root.querySelector('#search-panel');
    const productDialog = root.querySelector('#product-panel');
    const quote = root.querySelector('#quote-panel');
    const mobile = root.querySelector('#mobile-panel');
    const searchInput = root.querySelector('#product-search');
    const announcement = root.querySelector('#feedback');
    const email = 'meridianallianceuae@gmail.com';
    const dialogTriggers = new WeakMap();
    let wholesaleDetailsSku;
    const wholesaleHref =
        root.querySelector('#announcement-message')?.getAttribute('href') ?? '/wholesale';
    const announcements = [
        ['Wholesale sweets & snacks for the UAE and export', wholesaleHref],
        [
            'Browse the Russian confectionery catalogue',
            '/meridian-assets/assets/Meridian_Russian_Catalogue_Without_Prices.pdf',
        ],
        ['Mixed assortment enquiries welcome', wholesaleHref],
    ];
    let activeAnnouncement = 0;

    const icon = (name) =>
        `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
    const productImage = (product, alt = '') =>
        product.image
            ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(alt)}" width="720" height="540" loading="lazy" decoding="async">`
            : '';

    root.querySelectorAll('[data-rail]').forEach((section) => {
        const rail = section.querySelector('.product-rail');
        const [previous, next] = section.querySelectorAll('[data-scroll]');
        const update = () => {
            const offset = Math.abs(rail.scrollLeft);
            previous.disabled = offset < 2;
            next.disabled = offset + rail.clientWidth >= rail.scrollWidth - 2;
        };
        [previous, next].forEach((button) =>
            listen(button, 'click', () => {
                const cardWidth = rail.firstElementChild.getBoundingClientRect().width;
                rail.scrollBy({
                    left:
                        (getComputedStyle(rail).direction === 'rtl' ? -1 : 1) * Number(button.dataset.scroll) *
                        (cardWidth + parseFloat(getComputedStyle(rail).columnGap)),
                    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                        ? 'instant'
                        : 'smooth',
                });
            }),
        );
        listen(rail, 'scroll', update, { passive: true });
        const observer = new ResizeObserver(update);
        observer.observe(rail);
        events.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
        update();
    });

    const prefetchRail = new IntersectionObserver(
        (entries) => {
            entries
                .filter((entry) => entry.isIntersecting)
                .forEach(({ target }) => {
                    target.querySelectorAll('img').forEach((image) => {
                        image.loading = 'eager';
                    });
                    prefetchRail.unobserve(target);
                });
        },
        { rootMargin: '400px 0px' },
    );

    root.querySelectorAll('[data-rail]').forEach((rail) => prefetchRail.observe(rail));

    events.signal.addEventListener('abort', () => prefetchRail.disconnect(), { once: true });

    const backToTop = root.querySelector('.back-to-top');
    const firstSection = root.querySelector(
        '.home-hero, .shop-intro, .trade-intro, .meridian-directory, .meridian-detail',
    );
    if (backToTop && firstSection) {
        const observeHero = new IntersectionObserver(([entry]) => {
            backToTop.hidden = entry.isIntersecting;
        });
        observeHero.observe(firstSection);
        events.signal.addEventListener('abort', () => observeHero.disconnect(), { once: true });
    }

    function showDialog(dialog, trigger) {
        const previous = [search, productDialog, quote, mobile].find((sheet) => sheet?.open);
        dialogTriggers.set(dialog, previous ? dialogTriggers.get(previous) : trigger);
        if (previous && previous !== dialog) previous.close();
        if (!dialog.open) dialog.showModal();
    }

    [search, productDialog, quote, mobile].filter(Boolean).forEach((dialog) => {
        listen(dialog, 'click', (event) => {
            if (event.target === dialog) dialog.close();
        });
        listen(dialog, 'close', () => {
            if (![search, productDialog, quote, mobile].some((sheet) => sheet?.open))
                dialogTriggers.get(dialog)?.focus();
        });
    });

    let categoryFilter = null;
    let searchCatalogueState = loadSearchCatalogue ? 'unloaded' : 'ready';

    function updateSearch() {
        if (searchCatalogueState !== 'ready') return;
        const tokens = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const matches = (categoryFilter
            ? products.filter(categoryFilter.includes)
            : wholesalePage ? currentWholesale() : products).filter((product) => {
            if (product.active === false) return false;
            const text =
                `${product.name} ${product.brand} ${product.category} ${product.code} ${product.sku}`.toLowerCase();
            return tokens.every((token) => text.includes(token));
        });
        root.querySelector('#search-summary').textContent = matches.length
            ? `${matches.length} ${matches.length === 1 ? 'product' : 'products'}`
            : 'No products found. Try a different name, brand, or item code.';
        root.querySelector('#search-results').innerHTML = matches
            .map((product) =>
                retail
                    ? `
      <li><a class="search-result" href="/products/${encodeURIComponent(product.sku)}">
        ${productImage(product)}
        <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.brand)}</small></span>
        ${icon('right')}
      </a></li>`
                    : `
      <li><button class="search-result" type="button" data-product="${escapeHtml(product.code)}">
        ${productImage(product)}
        <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.brand)} · ${escapeHtml(product.pack)} · ${escapeHtml(product.sku)}</small></span>
        ${icon('right')}
      </button></li>`,
            )
            .join('');
    }

    function openSearch(trigger, group = null) {
        categoryFilter = group;
        searchInput.value = '';
        root.querySelector('#search-heading').textContent = group?.title ?? 'Search products';
        updateSearch();
        showDialog(search, trigger);
        if (matchMedia('(pointer: fine)').matches) searchInput.focus();
        if (searchCatalogueState === 'ready' || searchCatalogueState === 'loading') return;

        const summary = root.querySelector('#search-summary');
        summary.textContent = 'Loading products…';
        searchCatalogueState = 'loading';
        loadSearchCatalogue().then(() => {
            if (events.signal.aborted) return;
            products = catalogue.flatMap((entry) => entry.products);
            items = new Map(products.map((product) => [product.code, product]));
            searchCatalogueState = 'ready';
            updateSearch();
        }).catch(() => {
            if (events.signal.aborted) return;
            searchCatalogueState = 'unloaded';
            summary.textContent = 'Products couldn’t load. Reopen search to try again.';
        });
    }
    let searchTrackingTimer;
    listen(searchInput, 'input', () => {
        updateSearch();
        clearTimeout(searchTrackingTimer);
        const query = searchInput.value.trim();
        if (query) searchTrackingTimer = setTimeout(() => trackActivity({ event: 'search', query }), 600);
    });

    function showProduct(code, trigger) {
        const forWholesale = wholesalePage || trigger.closest('#wholesale') !== null;
        const product = forWholesale ? wholesaleProduct(code) : items.get(code);
        if (!product) return;
        trackActivity({ event: 'view', product: product.sku });
        wholesaleDetailsSku = forWholesale ? product.sku : null;
        root.querySelector('#product-heading').textContent = product.name;
        const fullDetails = root.querySelector('#full-product-link');
        fullDetails.hidden = forWholesale;
        if (!forWholesale) fullDetails.href = `/products/${encodeURIComponent(product.sku)}`;
        productDialog.querySelectorAll('[data-add-detail], .detail-quote').forEach((action) => {
            action.hidden = !forWholesale;
        });
        const gallery = forWholesale ? product.images ?? [] : [];
        const photoLabel = document.documentElement.lang === 'ar' ? 'عرض الصورة' : 'Show photo';
        root.querySelector('#product-detail').innerHTML = `
      <div class="detail-photo">${productImage(product, forWholesale ? product.name : '')}</div>
      ${gallery.length > 1 ? `<div class="detail-gallery">${gallery.map((image, index) =>
          `<button type="button" data-detail-photo="${index}" aria-label="${photoLabel} ${index + 1}" aria-pressed="${index === 0}">${productImage({ image })}</button>`,
      ).join('')}</div>` : ''}
      ${product.description ? `<p>${escapeHtml(product.description)}</p>` : ''}
      <dl class="product-facts">
        <div><dt>Brand</dt><dd>${escapeHtml(product.brand)}</dd></div>
        <div><dt>SKU</dt><dd>${escapeHtml(product.sku)}</dd></div>
        ${forWholesale ? `<div><dt>Carton size</dt><dd>${escapeHtml(product.pack)}</dd></div>` : ''}
        ${forWholesale && product.weight ? `<div><dt>Net weight per carton</dt><dd>${escapeHtml(product.weight)}</dd></div>` : ''}
        ${Object.entries(product.foodInformation ?? {}).map(([label, value]) =>
            `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`,
        ).join('')}
      </dl>`;
        showDialog(productDialog, trigger);
    }

    listen(productDialog, 'click', (event) => {
        const button = event.target.closest('[data-detail-photo]');
        if (!button || !wholesaleDetailsSku) return;
        const image = wholesaleProduct(wholesaleDetailsSku)?.images?.[Number(button.dataset.detailPhoto)];
        if (!image) return;

        productDialog.querySelector('.detail-photo img').src = image;
        productDialog.querySelector('[data-detail-photo][aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
    });

    const mainNav = root.querySelector('.main-nav');
    let activeMega = null;
    let clickedMega = null;
    let megaCloseTimer;

    function setMega(trigger = null, keyboard = false) {
        clearTimeout(megaCloseTimer);
        if (activeMega === trigger) return;
        clickedMega = null;
        if (activeMega) {
            activeMega.setAttribute('aria-expanded', 'false');
            const panel = activeMega.nextElementSibling;
            panel.inert = true;
            panel.removeAttribute('data-open');
            panel.toggleAttribute('data-instant', keyboard);
        }
        activeMega = trigger;
        mainNav.toggleAttribute('data-expanded', Boolean(trigger));
        if (trigger) {
            const panel = trigger.nextElementSibling;
            trigger.setAttribute('aria-expanded', 'true');
            panel.inert = false;
            panel.setAttribute('data-open', '');
            panel.toggleAttribute('data-instant', keyboard);
        }
    }

    listen(mainNav, 'pointerover', (event) => {
        if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
        const item = event.target.closest('.nav-item, a');
        if (item?.parentElement !== mainNav || item.contains(event.relatedTarget)) return;
        clearTimeout(megaCloseTimer);
        if (activeMega?.nextElementSibling.contains(document.activeElement)) return;
        setMega(item.querySelector('.nav-toggle'));
    });

    listen(mainNav, 'pointerleave', (event) => {
        if (
            event.pointerType !== 'mouse' ||
            activeMega?.nextElementSibling.contains(document.activeElement)
        )
            return;
        megaCloseTimer = setTimeout(() => setMega(), 100);
    });

    listen(mainNav, 'focusout', (event) => {
        if (!mainNav.contains(event.relatedTarget)) setMega(null, true);
    });

    listen(mainNav, 'keydown', (event) => {
        if (event.key !== 'ArrowDown' || !event.target.matches('.nav-toggle')) return;
        event.preventDefault();
        setMega(event.target, true);
        event.target.nextElementSibling.querySelector('a, button')?.focus();
    });

    listen(document, 'keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        if (activeMega) {
            const trigger = activeMega;
            const restoreFocus = mainNav.contains(document.activeElement);
            setMega(null, true);
            if (restoreFocus) trigger.focus();
            return;
        }
        const active = root.querySelector('[data-flyout][open]');
        if (active) {
            active.open = false;
            active.querySelector('summary').focus();
        }
    });

    listen(
        document,
        'toggle',
        (event) => {
            const flyout = event.target;
            if (!flyout.matches('[data-flyout][open]')) return;
            root.querySelectorAll('[data-flyout][open]').forEach((other) => {
                if (other !== flyout) other.open = false;
            });
        },
        { capture: true },
    );

    const feedbackTimers = new WeakMap();
    function addProduct(sku, trigger) {
        const product = wholesaleProduct(sku);
        if (!product) {
            announcement.textContent = 'Open the wholesale catalogue to check availability.';
            return;
        }
        addCartons(product.sku, 1);
        announcement.textContent = `${product.name} added to your quote list.`;
        const label = trigger.querySelector('.add-button-label') ?? trigger.querySelector('span');
        if (!label) return;
        label.textContent = 'Added to quote';
        trigger.setAttribute('data-added', '');
        clearTimeout(feedbackTimers.get(trigger));
        feedbackTimers.set(
            trigger,
            setTimeout(() => {
                label.textContent = 'Add to quote';
                trigger.removeAttribute('data-added');
            }, 1200),
        );
    }

    listen(document, 'click', (event) => {
        const trigger = event.target.closest('button, a, summary');
        root.querySelectorAll('[data-flyout][open]').forEach((flyout) => {
            if (!flyout.contains(event.target) || trigger?.matches('a')) flyout.open = false;
        });
        if (!mainNav.contains(event.target)) setMega();
        if (!trigger || !root.contains(trigger)) return;
        if (trigger.matches('.nav-toggle')) {
            const keyboard = event.detail === 0;
            if (activeMega === trigger && (clickedMega === trigger || keyboard)) {
                setMega(null, keyboard);
            } else {
                setMega(trigger, keyboard);
                clickedMega = trigger;
            }
            return;
        }
        const megaTrigger = trigger.closest('.nav-item')?.querySelector('.nav-toggle');
        if (megaTrigger || mainNav.contains(trigger)) setMega();
        const returnFocus = megaTrigger ?? trigger;
        const { open, product, announcement: direction } = trigger.dataset;
        if (direction) {
            activeAnnouncement =
                (activeAnnouncement + Number(direction) + announcements.length) %
                announcements.length;
            const [label, href] = announcements[activeAnnouncement];
            const message = root.querySelector('#announcement-message');
            message.textContent = label;
            message.setAttribute('href', href);
        }
        if (open === 'search') openSearch(trigger);
        if (open === 'quote') showDialog(quote, returnFocus);
        if (open === 'menu') showDialog(mobile, trigger);
        if (trigger.dataset.browse) {
            const { browse, field, browseTitle } = trigger.dataset;
            const codes = browse.split(' ');
            openSearch(returnFocus, {
                title: browseTitle ?? trigger.textContent.trim(),
                includes: (item) =>
                    field ? item[field].includes(browse) : codes.includes(item.code),
            });
        }
        if (product) showProduct(product, trigger);
        if (wholesaleDetailsSku && trigger.matches('[data-add-detail]')) addProduct(wholesaleDetailsSku, trigger);
        if (trigger.matches('[data-close]')) trigger.closest('dialog').close();
        if (trigger.matches('#mobile-panel a')) mobile.close();
    });

    listen(root.querySelector('#trade-updates'), 'submit', (event) => {
        event.preventDefault();
        const replyAddress = new FormData(event.currentTarget).get('email');
        const message = encodeURIComponent(
            `Hello Meridian Alliance,\n\nPlease send me information about your wholesale range.\n\nEmail: ${replyAddress}`,
        );
        root.querySelector('#trade-updates-status').textContent =
            'Opening a draft in your email app.';
        location.href = `mailto:${email}?subject=Wholesale%20range%20updates&body=${message}`;
    });

    return () => {
        clearTimeout(megaCloseTimer);
        clearTimeout(searchTrackingTimer);
        events.abort();
    };
}
