import { StorefrontLink } from '@/components/storefront/storefront-link';
import { Button } from '@ui-sdk/react/button';
import {
    Popover,
    PopoverClose,
    PopoverContent,
    PopoverDescription,
    PopoverTitle,
    PopoverTrigger,
} from '@ui-sdk/react/popover';
import { Textarea } from '@ui-sdk/react/textarea';
import {
    ArrowRight,
    ArrowUp,
    ArrowUpRight,
    Bot,
    Candy,
    CircleAlert,
    Gift,
    Truck,
    Wallet,
    X,
} from 'lucide-react';
import {
    useEffect,
    useId,
    useMemo,
    useRef,
    useState,
    type FormEvent,
    type KeyboardEvent,
} from 'react';
import { ChatbotProductCard } from '@/components/storefront/chatbot-product-card';
import { useChatHistory } from '@/hooks/use-chat-history';
import { useStorefront } from '@/hooks/storefront-state';
import { chatbotPrompts, chatbotSupportLink } from '@/lib/chatbot-prompts';
import type { ChatbotMessageResponse } from '@/types/chatbot';
import '../../../css/chatbot-widget.css';

const directSupport = chatbotSupportLink(
    import.meta.env.VITE_STOREFRONT_SUPPORT_URL,
);
const promptIcons = {
    product: Candy,
    gift: Gift,
    budget: Wallet,
    delivery: Truck,
};

function chatError(status: number): string {
    if (status === 419) return 'Refresh this page to continue chatting.';
    if (status === 429) return 'The chat limit has been reached. Try again later.';

    return 'The chat is unavailable right now. Try again shortly.';
}

export default function ChatbotWidget({
    scope,
    greeting,
    standalone,
}: {
    scope: string;
    greeting: string;
    standalone: boolean;
}) {
    const { sessionUuid, turns, appendTurn } = useChatHistory(scope);
    const { shoppingProducts, currency } = useStorefront();
    const prompts = useMemo(
        () => chatbotPrompts(shoppingProducts, currency),
        [shoppingProducts, currency],
    );
    const [open, setOpen] = useState(false);
    const [pointerOpened, setPointerOpened] = useState(false);
    const [draft, setDraft] = useState('');
    const [pending, setPending] = useState('');
    const [error, setError] = useState('');
    const errorId = useId();
    const input = useRef<HTMLTextAreaElement>(null);
    const transcript = useRef<HTMLDivElement>(null);
    const request = useRef<AbortController | null>(null);
    const lastTurn = turns.at(-1);
    const showWelcome = turns.length === 0 && !pending;
    const HelpLink = standalone ? 'a' : StorefrontLink;

    useEffect(() => () => request.current?.abort(), []);

    useEffect(() => {
        if (transcript.current && !showWelcome)
            transcript.current.scrollTop = transcript.current.scrollHeight;
    }, [open, pending, lastTurn, showWelcome]);

    async function send(text: string) {
        const message = text.trim();
        if (!sessionUuid || !message || request.current) return;
        if (Array.from(message).length > 500) {
            setError('Keep your message to 500 characters or fewer.');
            input.current?.focus();
            return;
        }

        const controller = new AbortController();
        request.current = controller;
        setPending(message);
        setDraft('');
        setError('');

        let failureText =
            'Check your connection and try sending the message again.';
        try {
            const token = document.cookie
                .split('; ')
                .find((cookie) => cookie.startsWith('XSRF-TOKEN='));
            const response = await fetch('/chatbot/message', {
                method: 'POST',
                credentials: 'same-origin',
                signal: controller.signal,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    ...(token && {
                        'X-XSRF-TOKEN': decodeURIComponent(
                            token.slice('XSRF-TOKEN='.length),
                        ),
                    }),
                },
                body: JSON.stringify({ session_uuid: sessionUuid, message }),
            });

            if (controller.signal.aborted) return;
            if (!response.ok) {
                setDraft(message);
                setError(chatError(response.status));
                return;
            }

            failureText =
                'The reply couldn’t be loaded. Try sending your message again.';
            const answer: ChatbotMessageResponse = await response.json();
            if (
                typeof answer.reply !== 'string' ||
                !Array.isArray(answer.products)
            ) {
                throw new Error('Invalid chat response');
            }
            if (!controller.signal.aborted)
                appendTurn(sessionUuid, { message, ...answer });
        } catch {
            if (!controller.signal.aborted) {
                setDraft(message);
                setError(failureText);
            }
        } finally {
            request.current = null;
            if (!controller.signal.aborted) setPending('');
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void send(draft);
    }

    function sendOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
        ) {
            event.preventDefault();
            void send(draft);
        }
    }

    return (
        <div className="store-chat-shell">
            <Popover
                open={open}
                onOpenChange={(next, details) => {
                    if (
                        !next &&
                        (details.reason === 'outside-press' ||
                            details.reason === 'focus-out')
                    ) {
                        details.cancel();
                        return;
                    }
                    if (next)
                        setPointerOpened(
                            details.source === 'mouse' ||
                                details.source === 'touch' ||
                                details.source === 'pen',
                        );
                    setOpen(next);
                }}
            >
                <div className="store-chat-dock" data-chat-open={open || undefined}>
                    <PopoverTrigger className="store-chat-launcher">
                        <Bot aria-hidden="true" />
                        Chat with us
                    </PopoverTrigger>
                </div>
                <PopoverContent
                    inline
                    className="store-chat-panel"
                    data-pointer-opened={pointerOpened || undefined}
                >
                    <header className="store-chat-header">
                        <div className="store-chat-identity">
                            <span className="store-chat-avatar" aria-hidden="true">
                                <Bot />
                            </span>
                            <div className="store-chat-heading">
                                <PopoverTitle>Meridian chat</PopoverTitle>
                                <p>Automated shopping assistant</p>
                            </div>
                        </div>
                        <PopoverClose
                            className="store-chat-icon store-chat-close"
                            aria-label="Close chat"
                        >
                            <X aria-hidden="true" />
                        </PopoverClose>
                    </header>

                    <div
                        className="store-chat-transcript"
                        aria-label={showWelcome ? 'Start a chat' : 'Chat messages'}
                        role="region"
                        tabIndex={0}
                        ref={transcript}
                    >
                        {showWelcome ? (
                            <>
                                <div className="store-chat-welcome">
                                    <p className="store-chat-reply" dir="auto">
                                        {greeting}
                                    </p>
                                </div>
                                <ul
                                    className="store-chat-prompts"
                                    aria-label="Ways to start"
                                >
                                    {prompts.map(
                                        ({ kind, label, detail, message }) => {
                                            const Icon = promptIcons[kind];
                                            return (
                                                <li key={kind}>
                                                    <Button
                                                        type="button"
                                                        className="store-chat-prompt"
                                                        disabled={!sessionUuid}
                                                        onClick={(event) => {
                                                            if (event.detail === 0)
                                                                input.current?.focus();
                                                            void send(message);
                                                        }}
                                                    >
                                                        <span className="store-chat-prompt-icon">
                                                            <Icon aria-hidden="true" />
                                                        </span>
                                                        <span className="store-chat-prompt-copy">
                                                            <strong>{label}</strong>
                                                            <span>{detail}</span>
                                                        </span>
                                                        <ArrowRight
                                                            aria-hidden="true"
                                                            className="store-chat-prompt-arrow"
                                                        />
                                                    </Button>
                                                </li>
                                            );
                                        },
                                    )}
                                </ul>
                            </>
                        ) : (
                            <div
                                className="store-chat-thread"
                                role="log"
                                aria-label="Conversation"
                            >
                                {turns.map((turn, index) => (
                                    <div
                                        className="store-chat-turn"
                                        key={`${index}:${turn.message}:${turn.reply}`}
                                    >
                                        <div className="store-chat-message store-chat-message-user">
                                            <span className="store-chat-speaker">
                                                You
                                            </span>
                                            <p
                                                className="store-chat-question"
                                                dir="auto"
                                            >
                                                {turn.message}
                                            </p>
                                        </div>
                                        <div className="store-chat-message">
                                            <span className="store-chat-speaker">
                                                Meridian
                                            </span>
                                            <p
                                                className="store-chat-reply"
                                                dir="auto"
                                            >
                                                {turn.reply}
                                            </p>
                                        </div>
                                        {turn.products.length > 0 && (
                                            <ul
                                                className="store-chat-products"
                                                aria-label="Suggested products"
                                            >
                                                {turn.products.map((product) => (
                                                    <li key={product.variant_id}>
                                                        <ChatbotProductCard
                                                            standalone={standalone}
                                                            product={product}
                                                        />
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                ))}
                                {pending && (
                                    <div className="store-chat-turn">
                                        <div className="store-chat-message store-chat-message-user">
                                            <span className="store-chat-speaker">
                                                You
                                            </span>
                                            <p
                                                className="store-chat-question"
                                                dir="auto"
                                            >
                                                {pending}
                                            </p>
                                        </div>
                                        <p
                                            className="store-chat-status"
                                            role="status"
                                        >
                                            <span
                                                className="store-chat-thinking"
                                                aria-hidden="true"
                                            >
                                                <i />
                                                <i />
                                                <i />
                                            </span>
                                            Preparing a reply…
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <form className="store-chat-form" onSubmit={submit}>
                        {error && (
                            <p
                                id={errorId}
                                role="alert"
                                className="store-chat-error"
                            >
                                <CircleAlert aria-hidden="true" />
                                <span>{error}</span>
                            </p>
                        )}
                        <div className="store-chat-compose">
                            <Textarea
                                ref={input}
                                name="message"
                                aria-label="Your message"
                                aria-describedby={error ? errorId : undefined}
                                autoComplete="off"
                                placeholder="Ask about products or delivery…"
                                dir="auto"
                                rows={1}
                                autoResize
                                value={draft}
                                maxLength={1000}
                                readOnly={Boolean(pending) || !sessionUuid}
                                onValueChange={setDraft}
                                onKeyDown={sendOnEnter}
                            />
                            <Button
                                type="submit"
                                className="store-chat-send"
                                aria-label="Send message"
                                disabled={
                                    !draft.trim() ||
                                    Boolean(pending) ||
                                    !sessionUuid
                                }
                            >
                                <ArrowUp aria-hidden="true" />
                            </Button>
                        </div>
                        <div className="store-chat-footer">
                            <PopoverDescription className="store-chat-note">
                                {sessionUuid
                                    ? 'Chats may be stored.'
                                    : 'Refresh this page to start a chat.'}
                            </PopoverDescription>
                            <HelpLink href={directSupport ?? '/#faq'}>
                                {directSupport ? 'Contact support' : 'Store help'}
                                <ArrowUpRight aria-hidden="true" />
                            </HelpLink>
                        </div>
                    </form>
                </PopoverContent>
            </Popover>
        </div>
    );
}
