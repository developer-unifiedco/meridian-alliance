import { fileURLToPath } from 'node:url';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';
import { defineConfig } from 'vite';

const dockerVitePort = process.env.DOCKER_COMMERCE_VITE_PORT;
const hotDirectory = process.env.VITE_HOT_DIRECTORY;

export default defineConfig({
    cacheDir: 'resources/commerce/node_modules/.vite-commerce',
    plugins: [
        laravel({
            input: [
                'resources/commerce/css/app.css',
                'resources/commerce/js/app.tsx',
            ],
            buildDirectory: 'commerce-build',
            hotFile: hotDirectory
                ? `${hotDirectory}/commerce/hot`
                : 'storage/framework/cache/commerce.hot',
            refresh: [
                'app/**',
                'config/**',
                'lang/**',
                'resources/lang/**',
                'resources/views/**',
                'routes/**',
            ],
            fonts: [bunny('Instrument Sans', { weights: [400, 500, 600] })],
        }),
        react(),
        tailwindcss(),
        wayfinder({
            path: 'resources/commerce/js',
            command: dockerVitePort
                ? 'php /var/www/html/artisan wayfinder:generate'
                : undefined,
            formVariants: true,
            skipDatabase: true,
        }),
    ],
    resolve: {
        alias: [
            {
                find: '@',
                replacement: fileURLToPath(new URL('./js', import.meta.url)),
            },
        ],
        dedupe: ['react', 'react-dom'],
    },
    server: {
        port: 5174,
        strictPort: true,
        ws: dockerVitePort
            ? { host: 'localhost', clientPort: Number(dockerVitePort) }
            : undefined,
    },
});
