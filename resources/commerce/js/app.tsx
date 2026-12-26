import { createInertiaApp } from '@inertiajs/react';
import { ADMIN_APP_NAME } from '@/components/admin/admin-brand';
import { PageNavigationProgress } from '@/components/page-navigation-progress';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AdminLayout from '@/layouts/admin-layout';
import AppLayout from '@/layouts/app-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';
import StorefrontLayout from '@/layouts/storefront-layout';

const pages = import.meta.glob<{ default: import('react').ComponentType }>('./pages/**/*.tsx');

const appName = 'Meridian Alliance';

void createInertiaApp({
    serverHead: true,
    resolve: async (name) => {
        const load = pages[`./pages/${name}.tsx`];

        if (!load) throw new Error(`Unknown commerce page: ${name}`);

        return (await load()).default;
    },
    title: (title, page) => {
        if (page.component.startsWith('admin/')) {
            return title ? `${title} | ${ADMIN_APP_NAME}` : ADMIN_APP_NAME;
        }

        return title
            ? title.includes(appName) || page.component === 'welcome'
                ? title
                : `${title} - ${appName}`
            : appName;
    },
    layout: (name) => {
        switch (true) {
            case name === 'auth/login' ||
                name === 'auth/register' ||
                name === 'auth/google-sign-up' ||
                name === 'auth/confirm-sign-in-link' ||
                name === 'products' ||
                name === 'product-details' ||
                name === 'checkout' ||
                name === 'checkout-bag' ||
                name === 'catalogue-directory' ||
                name === 'discover' ||
                name.startsWith('customer-account/') ||
                name.startsWith('customer-orders/') ||
                name.startsWith('customer-support/'):
                return StorefrontLayout;
            case name === 'admin/login' ||
                name === 'admin/forgot-password' ||
                name === 'admin/reset-password' ||
                name === 'admin/demo-setup':
                return undefined;
            case name.startsWith('admin/'):
                return AdminLayout;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                <PageNavigationProgress />
                {app}
                <div data-storefront-translate="">
                    <Toaster />
                </div>
            </TooltipProvider>
        );
    },
    progress: false,
});

// This will set light / dark mode on load...
initializeTheme();

// History can restore an Inertia snapshot whose checkout hold has already ended.
window.addEventListener('popstate', () => {
    if (window.location.pathname === '/checkout') {
        window.location.reload();
    }
});
