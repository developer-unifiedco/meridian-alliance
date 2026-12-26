import { useMemo, useSyncExternalStore } from 'react';
import { createChatHistoryStore } from '@/lib/chat-history';

export function useChatHistory(scope: string) {
    const store = useMemo(() => createChatHistoryStore(scope), [scope]);
    const history = useSyncExternalStore(
        store.subscribe,
        store.getSnapshot,
        () => null,
    );

    return {
        sessionUuid: history?.sessionUuid ?? null,
        turns: history?.turns ?? [],
        appendTurn: store.appendTurn,
    };
}
