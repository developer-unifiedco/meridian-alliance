import type { ReactNode } from 'react';
import { useAdminTheme } from '@/hooks/use-admin-theme';

export default function AuthThemeShell({ children }: { children: ReactNode }) {
    const { theme, glassStyle } = useAdminTheme();

    return (
        <main
            data-admin-theme={theme}
            style={glassStyle}
            className="admin admin-auth flex min-h-dvh flex-col items-center justify-center p-4 sm:p-6"
        >
            <div className="admin-shell w-full max-w-[420px] p-6 sm:p-8">
                {children}
            </div>
        </main>
    );
}
