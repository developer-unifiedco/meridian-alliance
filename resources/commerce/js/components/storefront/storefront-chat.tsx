import { lazy, Suspense } from 'react';
import type { StorefrontChatConfig } from '@/types/chatbot';

const ChatbotWidget = lazy(() => import('./chatbot-widget'));

export function StorefrontChat({ config }: { config?: StorefrontChatConfig }) {
    if (!config?.enabled || !config.scope) return null;

    return (
        <Suspense fallback={null}>
            <ChatbotWidget
                key={config.scope}
                scope={config.scope}
                greeting={config.greeting}
            />
        </Suspense>
    );
}
