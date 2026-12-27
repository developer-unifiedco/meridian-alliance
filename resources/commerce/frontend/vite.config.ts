import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const devOrigin = process.env.MERIDIAN_HOMEPAGE_ORIGIN;

export default defineConfig(({ command }) => ({
    root: fileURLToPath(new URL('.', import.meta.url)),
    base: command === 'build' ? '/meridian-build/' : '/',
    publicDir: fileURLToPath(new URL('../../../public', import.meta.url)),
    plugins: [
        react(),
        devOrigin ? {
            name: 'meridian-homepage-dev-html',
            apply: 'serve',
            configureServer(server) {
                const backendDirectories = [
                    'app/',
                    'config/',
                    'resources/views/',
                    'routes/',
                ].map((directory) =>
                    fileURLToPath(
                        new URL(`../../../${directory}`, import.meta.url),
                    ),
                );
                server.watcher.add(backendDirectories);
                const reload = (file: string) => {
                    if (
                        backendDirectories.some((directory) =>
                            file.startsWith(directory),
                        )
                    ) {
                        server.environments.client.hot.send({
                            type: 'full-reload',
                            path: '*',
                        });
                    }
                };
                server.watcher
                    .on('add', reload)
                    .on('change', reload)
                    .on('unlink', reload);
            },
            transformIndexHtml: {
                order: 'post',
                handler: (html) =>
                    html
                        .replaceAll(
                            '"/@react-refresh"',
                            `"${devOrigin}/@react-refresh"`,
                        )
                        .replaceAll(
                            'src="/@vite/client"',
                            `src="${devOrigin}/@vite/client"`,
                        )
                        .replaceAll('src="/src/', `src="${devOrigin}/src/`),
            },
        } : undefined,
    ],
    resolve: {
        alias: { '@': fileURLToPath(new URL('../js', import.meta.url)) },
    },
    server: devOrigin
        ? { origin: devOrigin, allowedHosts: ['meridian-homepage'] }
        : undefined,
    build: {
        outDir: fileURLToPath(
            new URL('../../../public/meridian-build', import.meta.url),
        ),
        copyPublicDir: false,
        emptyOutDir: true,
    },
    experimental: {
        renderBuiltUrl(filename, { type }) {
            if (type === 'public') return `/${filename}`;
        },
    },
}));
