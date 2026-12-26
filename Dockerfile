FROM composer:2 AS composer
FROM node:22-trixie-slim AS node-dependencies

WORKDIR /var/www/html
COPY package*.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm \
    if [ -f package-lock.json ]; then npm ci --no-audit; else npm install --no-audit; fi
COPY resources/commerce/package*.json resources/commerce/.npmrc ./resources/commerce/
RUN --mount=type=cache,target=/root/.npm npm ci --prefix resources/commerce --no-audit

FROM php:8.5-fpm-trixie AS php-base

RUN apt-get update \
    && apt-get install -y --no-install-recommends libicu-dev libpq-dev unzip \
    && docker-php-ext-install -j"$(nproc)" intl pcntl pdo_pgsql \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /var/www/html

FROM php-base AS composer-cli

COPY --from=composer /usr/bin/composer /usr/local/bin/composer

FROM composer-cli AS backend

COPY composer.json composer.lock ./
RUN --mount=type=cache,target=/tmp/composer-cache \
    COMPOSER_CACHE_DIR=/tmp/composer-cache COMPOSER_ALLOW_SUPERUSER=1 composer install \
    --no-dev --no-interaction --prefer-dist --no-scripts --no-autoloader

COPY . .
RUN mkdir -p storage/app/private storage/app/public storage/framework/cache/data \
        storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && COMPOSER_ALLOW_SUPERUSER=1 composer dump-autoload --no-dev --optimize --no-interaction

FROM backend AS node-runtime

COPY --from=node-dependencies /usr/local/bin/node /usr/local/bin/node
COPY --from=node-dependencies /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

FROM node-runtime AS vite

ARG LOCAL_UID=1000
ARG LOCAL_GID=1000
WORKDIR /workspace
COPY --from=node-dependencies --chown=${LOCAL_UID}:${LOCAL_GID} /var/www/html/node_modules/ ./node_modules/
RUN chown "${LOCAL_UID}:${LOCAL_GID}" node_modules \
    && chown -R "${LOCAL_UID}:${LOCAL_GID}" /var/www/html/storage /var/www/html/bootstrap/cache

ENV HOME=/tmp
USER ${LOCAL_UID}:${LOCAL_GID}
EXPOSE 5173
CMD ["sh", "-ec", "npm install --no-audit --no-fund && exec ./node_modules/.bin/vp dev --host 0.0.0.0 --port 5173 --strictPort"]

FROM node-runtime AS frontend

COPY --from=node-dependencies /var/www/html/node_modules/ ./node_modules/
COPY --from=node-dependencies /var/www/html/resources/commerce/node_modules/ ./resources/commerce/node_modules/
RUN npm run build

FROM php-base AS laravel

RUN apt-get update \
    && apt-get install -y --no-install-recommends imagemagick \
    && rm -rf /var/lib/apt/lists/*

COPY --from=backend /var/www/html/ ./
RUN mkdir -p public/commerce-assets \
    && chown -R www-data:www-data storage bootstrap/cache public/commerce-assets

USER www-data
EXPOSE 8000
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000", "--no-reload"]

FROM laravel AS app

COPY --from=frontend /var/www/html/public/build/ ./public/build/
COPY --from=frontend /var/www/html/public/commerce-build/ ./public/commerce-build/
COPY --from=frontend /var/www/html/public/meridian-build/ ./public/meridian-build/
COPY --from=frontend /var/www/html/resources/commerce/data/storefront-copy.json ./resources/commerce/data/storefront-copy.json

FROM app AS render

ARG RELEASE_SHA=local
ENV MERIDIAN_RELEASE_SHA=${RELEASE_SHA}

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx supervisor \
    && rm -rf /var/lib/apt/lists/*

COPY deploy/render/php-fpm.conf /usr/local/etc/php-fpm.d/zzz-render.conf
COPY deploy/render/php.ini /usr/local/etc/php/conf.d/zz-render.ini

USER www-data
EXPOSE 10000
CMD ["/bin/sh", "deploy/render/start.sh"]
