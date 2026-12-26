import { ChoiceDropdown } from '@/components/choice-dropdown';
import {
    previewOrigin,
    type Language,
    type PreviewDraft,
    type ScopeCopy,
} from '@/data/page-management';
import { Monitor, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function PagePreview({
    draft,
    title = 'Storefront preview',
}: {
    draft: Omit<PreviewDraft, 'type' | 'language' | 'mobile'> & {
        sectionCopies?: Record<Language, ScopeCopy>;
    };
    title?: string;
}) {
    const frame = useRef<HTMLIFrameElement>(null);
    const pane = useRef<HTMLDivElement>(null);
    const [mobile, setMobile] = useState(false);
    const [language, setLanguage] = useState<Language>('en');
    const [width, setWidth] = useState(0);
    const [ready, setReady] = useState(false);
    const [status, setStatus] = useState<'loading' | 'rendered' | 'error'>(
        'loading',
    );
    const viewWidth = mobile ? 390 : 1180;
    const viewHeight = mobile ? 760 : 1050;
    const scale = Math.min(width / viewWidth, 1);

    useEffect(() => {
        const element = pane.current;
        if (!element) return;
        const observer = new ResizeObserver(([entry]) =>
            setWidth(entry.contentRect.width),
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        function message(event: MessageEvent) {
            if (
                event.origin !== window.location.origin ||
                event.source !== frame.current?.contentWindow ||
                event.data?.type !== previewOrigin
            )
                return;
            if (event.data.state === 'ready') setReady(true);
            if (event.data.state === 'rendered' || event.data.state === 'error')
                setStatus(event.data.state);
        }
        window.addEventListener('message', message);
        return () => window.removeEventListener('message', message);
    }, []);

    useEffect(() => {
        if (!ready) return;
        const timer = window.setTimeout(() => {
            const { sectionCopies, ...settings } = draft;
            frame.current?.contentWindow?.postMessage(
                {
                    ...settings,
                    sectionCopy: sectionCopies?.[language],
                    type: previewOrigin,
                    language,
                    mobile,
                },
                window.location.origin,
            );
        }, 100);
        return () => window.clearTimeout(timer);
    }, [draft, language, mobile, ready]);

    return (
        <aside
            id="page-preview"
            className="min-w-0 scroll-mt-4 self-start xl:sticky xl:top-4"
            aria-label={title}
        >
            <div className="cms-panel flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h2>{title}</h2>
                        <p className="text-admin-muted text-xs">
                            Changes appear here before you publish.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            aria-label="Desktop preview"
                            aria-pressed={!mobile}
                            className={`grid size-10 place-items-center rounded-lg ${!mobile ? 'bg-admin-selected text-admin-on-selected' : 'text-admin-muted hover:bg-admin-ink/10'}`}
                            onClick={() => setMobile(false)}
                        >
                            <Monitor size={17} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            aria-label="Mobile preview"
                            aria-pressed={mobile}
                            className={`grid size-10 place-items-center rounded-lg ${mobile ? 'bg-admin-selected text-admin-on-selected' : 'text-admin-muted hover:bg-admin-ink/10'}`}
                            onClick={() => setMobile(true)}
                        >
                            <Smartphone size={17} aria-hidden="true" />
                        </button>
                        <ChoiceDropdown
                            label="Preview language"
                            value={language}
                            options={[
                                { value: 'en', label: 'English' },
                                { value: 'ar', label: 'العربية' },
                            ]}
                            className="admin-glass-input min-h-10 rounded-lg px-2.5 text-sm"
                            searchable={false}
                            onChange={(value) =>
                                setLanguage(value === 'ar' ? 'ar' : 'en')
                            }
                        />
                    </div>
                </div>
                {status === 'error' && (
                    <p role="alert" className="text-admin-danger text-sm">
                        The preview could not load. Change the language or
                        reload the editor to retry.
                    </p>
                )}
                <div
                    ref={pane}
                    className="border-admin-line bg-admin-ink/[0.04] grid min-w-0 justify-items-center overflow-hidden rounded-lg border"
                >
                    <div
                        className="relative overflow-hidden bg-white"
                        style={{
                            width: viewWidth * scale,
                            height: viewHeight * scale,
                        }}
                    >
                        {status === 'loading' && (
                            <p
                                role="status"
                                className="absolute inset-0 grid place-items-center text-sm text-slate-600"
                            >
                                Loading preview…
                            </p>
                        )}
                        <iframe
                            ref={frame}
                            title={title}
                            src={'/admin/page-preview/' + draft.page}
                            width={viewWidth}
                            height={viewHeight}
                            className={`absolute top-0 left-0 block max-w-none origin-top-left border-0 ${status === 'rendered' ? '' : 'invisible'}`}
                            style={{ transform: `scale(${scale})` }}
                        />
                    </div>
                </div>
            </div>
        </aside>
    );
}
