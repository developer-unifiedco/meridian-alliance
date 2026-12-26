import { fileURLToPath } from 'node:url';
import { build, createServer } from 'vite';

const command = process.argv[2];
const homepageConfig = fileURLToPath(new URL('./frontend/vite.config.ts', import.meta.url));
const commerceConfig = fileURLToPath(new URL('./vite.config.ts', import.meta.url));
process.chdir(fileURLToPath(new URL('../../', import.meta.url)));

switch (command) {
    case 'build:homepage':
        await build({ configFile: homepageConfig });
        break;
    case 'build':
        await build({ configFile: commerceConfig });
        break;
    case 'watch:storefront':
        await Promise.all(
            [homepageConfig, commerceConfig].map((configFile) =>
                build({ configFile, build: { watch: {} } }),
            ),
        );
        break;
    case 'dev:homepage':
    case 'dev': {
        const server = await createServer({
            configFile: command === 'dev:homepage' ? homepageConfig : commerceConfig,
        });
        await server.listen();
        server.printUrls();
        server.bindCLIShortcuts({ print: true });
        break;
    }
    default:
        throw new Error('Choose build, build:homepage, watch:storefront, dev or dev:homepage.');
}
