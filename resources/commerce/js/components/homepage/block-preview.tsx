import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Records, Section } from '@/data/homepage';
import { HomepageBlock } from './homepage-block';

// An isolated viewport keeps the storefront's typography and media queries out of the admin theme.
export function BlockPreview({
    section,
    records,
    compact = false,
}: {
    section: Section;
    records: Records;
    compact?: boolean;
}) {
    const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
    const [body, setBody] = useState<HTMLElement | null>(null);
    const shell = useRef<HTMLDivElement>(null);
    const content = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ scale: 0.25, height: 140 });
    useEffect(() => {
        const doc = frame?.contentDocument;
        if (!doc) return;
        doc.documentElement.style.colorScheme = 'light';
        for (const element of document.querySelectorAll(
            'style,link[rel="stylesheet"]',
        ))
            doc.head.append(element.cloneNode(true));
        const style = doc.createElement('style');
        style.textContent =
            'html,body{margin:0;overflow:hidden!important}*{animation:none!important;transition:none!important}';
        doc.head.append(style);
        setBody(doc.body);
        return () => {
            doc.head.replaceChildren();
        };
    }, [frame]);
    useEffect(() => {
        if (!body || !shell.current || !content.current) return;
        const outer = shell.current,
            inner = content.current;
        const update = () => {
            const width = 1100,
                height = Math.max(inner.offsetHeight, 1);
            if (!outer.clientWidth) return;
            const scale = Math.min(
                outer.clientWidth / width,
                (compact ? 135 : 420) / height,
            );
            setSize({
                scale,
                height: compact ? 135 : Math.max(60, height * scale),
            });
        };
        const observer = new ResizeObserver(update);
        observer.observe(outer);
        observer.observe(inner);
        update();
        return () => observer.disconnect();
    }, [body, compact]);
    return (
        <div
            className="cms-preview"
            ref={shell}
            aria-hidden="true"
            style={{ height: size.height }}
        >
            <iframe
                ref={setFrame}
                tabIndex={-1}
                title={section.name + ' preview'}
                style={{
                    width: 1100,
                    height: Math.ceil(size.height / size.scale),
                    transform: 'translateX(-50%) scale(' + size.scale + ')',
                }}
            />
            {body &&
                createPortal(
                    <div ref={content} className="nm-storefront" inert>
                        <HomepageBlock section={section} records={records} />
                    </div>,
                    body,
                )}
        </div>
    );
}
