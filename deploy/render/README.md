# Meridian client demo on Render

The GitHub Actions workflow builds the Linux image from `main` and smoke-tests it against a clean PostgreSQL instance with pgvector. It publishes the dedicated demo image at `ghcr.io/developer-unifiedco/meridian-alliance-client-demo:demo` and a commit tag. Once the deploy hook is configured, it deploys the exact digest it tested and checks the revision served by Render.

## First deployment

1. Create a demo database in Neon. Save the pooled URL for `DB_URL` and the direct URL for `NEON_DIRECT_URL`, both with `sslmode=require`. Use a migration role that can create the `vector` and `pg_trgm` extensions and create objects in the database. Both URLs must point to the same Neon branch and database. The startup command enables the extensions and applies migrations.
2. In Supabase Storage, create a **public** bucket named `storefront-media` and a **private** bucket named `order-payment-proofs`. Enable S3 and create server-side S3 credentials. Save the project URL, S3 endpoint, region, access key ID and secret access key. The public bucket holds uploaded catalogue and storefront media. The private bucket holds payment proofs, staff photos and generated PDF invoices. The image includes the storefront bundles and checked-in demo artwork.
3. Wait for the first **Deploy client demo** workflow to publish the image. In the Render workspace, add a registry credential named `meridian-ghcr` for `ghcr.io`. Use a GitHub account with read access to the package and a classic token with `read:packages`. Create a Render Blueprint from this repository using `render.yaml`.
4. In the Blueprint setup, enter the Neon and Supabase values in their matching Render environment variables. Set `APP_KEY` to a Laravel key generated with `php artisan key:generate --show`. Render generates `DEMO_SETUP_KEY` for the setup page and supplies the default application URL. If you use a custom domain, set `APP_URL` to its HTTPS URL.
5. Once Render is live, add the service deploy hook as the GitHub Actions repository secret `RENDER_DEPLOY_HOOK`. Set the repository variable `RENDER_DEMO_URL` to the public Render service URL. Every subsequent push to `main` builds, checks, and deploys the new image. The workflow can also be run manually.
6. Open the Render site's `/developer/set-up`, enter the Render `DEMO_SETUP_KEY` and client demo admin credentials, and run **Set up demo**. Sign in at `/admin/login` and check the storefront in both languages. To verify uploads and invoices, upload a catalogue image and confirm a demo cash-on-delivery order. The queue should generate a PDF in the private bucket.

The Render startup command is `/bin/sh deploy/render/start.sh`. It prepares Neon, then starts Nginx and PHP-FPM, the Laravel default and chatbot embedding queues, the reindex worker, and the scheduler under Supervisor. The free Render plan pauses these processes when the service sleeps. If the demo needs an always-on queue, select an always-on web plan. Demo checkout uses the seeded cash-on-delivery options. Chatbot embeddings require a Gemini credential configured in the admin panel.

Use provider settings for credentials and keep them out of source control and workflow build arguments.

If GHCR rejects the workflow token, grant the repository Write access in the package’s **Manage Actions access** settings. A GitHub Actions secret named `GHCR_WRITE_TOKEN` can also supply a classic token with `write:packages`. Set the `GHCR_USERNAME` repository variable if that token belongs to a different account that can write to the package.

- [Render image deployment and registry credentials](https://render.com/docs/deploying-an-image)
- [Neon pooled and direct connections](https://neon.com/docs/connect/connection-pooling)
- [Supabase Storage S3 credentials](https://supabase.com/docs/guides/storage/s3/authentication)
