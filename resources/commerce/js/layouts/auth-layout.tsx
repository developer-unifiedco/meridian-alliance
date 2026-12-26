import StorefrontLayout from '@/layouts/storefront-layout';

export default function AuthLayout({
    title = 'Your account',
    description = '',
    children,
}: {
    title?: string;
    description?: string;
    children: React.ReactNode;
}) {
    return (
        <StorefrontLayout>
            <main id="main" tabIndex={-1} className="house-auth wrap">
                <div className="house-auth-panel">
                    <header data-storefront-translate="">
                        <h1>{title}</h1>
                        {description && <p>{description}</p>}
                    </header>
                    {children}
                </div>
            </main>
        </StorefrontLayout>
    );
}
