import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogTitle,
    DialogTrigger,
} from '@ui-sdk/react/dialog';
import { Button } from '@ui-sdk/react/button';
import { ChevronLeft, ChevronRight, Expand, ImageOff, Minus, Plus, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';

export type ProductPhoto = {
    id: number;
    src: string;
    alt: string;
    variantId: number | null;
};

type Point = { x: number; y: number };
const point = (event: { clientX: number; clientY: number }): Point => ({
    x: event.clientX,
    y: event.clientY,
});
const midpoint = (a: Point, b: Point): Point => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
});
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const clamp = (value: number, lower: number, upper: number) =>
    Math.max(lower, Math.min(value, upper));

function swipeDirection(start: Point, end: Point) {
    const horizontal = end.x - start.x;
    return Math.abs(horizontal) > Math.max(42, Math.abs(end.y - start.y))
        ? -Math.sign(horizontal)
        : 0;
}

function ImageUnavailable() {
    return (
        <div className="product-detail-image-empty">
            <ImageOff aria-hidden="true" size={28} />
            <span>Image unavailable</span>
        </div>
    );
}

function Thumbnails({
    photos,
    index,
    onSelect,
    inViewer = false,
}: {
    photos: ProductPhoto[];
    index: number;
    onSelect: (index: number) => void;
    inViewer?: boolean;
}) {
    const strip = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const rail = strip.current;
        const current = rail?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
        if (!rail || !current) return;
        const area = rail.getBoundingClientRect();
        const item = current.getBoundingClientRect();
        if (item.left < area.left || item.right > area.right) {
            rail.scrollBy({
                left: item.left - area.left - 4,
                behavior: 'instant',
            });
        }
        if (item.top < area.top || item.bottom > area.bottom) {
            rail.scrollBy({
                top: item.top - area.top - 4,
                behavior: 'instant',
            });
        }
    }, [index]);

    return (
        <div
            ref={strip}
            className={`product-detail-thumbnails${inViewer ? ' product-detail-viewer-thumbnails' : ''}`}
            role="group"
            aria-label={inViewer ? 'Image viewer thumbnails' : 'Product thumbnails'}
        >
            {photos.map((photo, position) => (
                <Button
                    key={photo.id}
                    aria-label={`View image ${position + 1}`}
                    aria-pressed={position === index}
                    onClick={() => onSelect(position)}
                >
                    <img src={photo.src} alt="" width={72} height={72} loading="lazy" />
                </Button>
            ))}
        </div>
    );
}

function ViewerPhoto({ photo, step }: { photo: ProductPhoto; step: (direction: number) => void }) {
    const image = useRef<HTMLImageElement>(null);
    const frame = useRef<HTMLDivElement>(null);
    const pointers = useRef(new Map<number, Point>());
    const swipe = useRef<Point | null>(null);
    const view = useRef({ x: 0, y: 0, scale: 1 });
    const [failedId, setFailedId] = useState<number>();
    const [scale, setScale] = useState(1);
    const failed = failedId === photo.id;

    useEffect(() => {
        view.current = { x: 0, y: 0, scale: 1 };
        pointers.current.clear();
        swipe.current = null;
        setScale(1);
    }, [photo.id]);

    function update(frame: HTMLElement, scale: number, offset: Point) {
        const photoElement = image.current;
        if (!photoElement?.naturalWidth) return;
        const fitted = Math.min(
            frame.clientWidth / photoElement.naturalWidth,
            frame.clientHeight / photoElement.naturalHeight,
        );
        const limitX = Math.max(
            0,
            (photoElement.naturalWidth * fitted * scale - frame.clientWidth) / 2,
        );
        const limitY = Math.max(
            0,
            (photoElement.naturalHeight * fitted * scale - frame.clientHeight) / 2,
        );
        const x = clamp(offset.x, -limitX, limitX);
        const y = clamp(offset.y, -limitY, limitY);
        view.current = { x, y, scale };
        photoElement.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        setScale(scale);
    }

    function zoom(amount: number) {
        if (frame.current) {
            const { x, y, scale } = view.current;
            update(frame.current, clamp(scale + amount, 1, 4), { x, y });
        }
    }

    function pointerDown(event: PointerEvent<HTMLDivElement>) {
        if (pointers.current.size >= 2 || event.button !== 0) return;
        const start = point(event);
        swipe.current =
            pointers.current.size === 0 && event.pointerType === 'touch' && view.current.scale === 1
                ? start
                : null;
        pointers.current.set(event.pointerId, start);
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function pointerMove(event: PointerEvent<HTMLDivElement>) {
        const previous = pointers.current.get(event.pointerId);
        if (!previous) return;
        const next = point(event);
        pointers.current.set(event.pointerId, next);
        const frame = event.currentTarget;
        const { x, y, scale } = view.current;
        if (pointers.current.size === 1) {
            if (scale > 1)
                update(frame, scale, {
                    x: x + next.x - previous.x,
                    y: y + next.y - previous.y,
                });
            return;
        }

        const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
        if (!other) return;
        const previousDistance = distance(previous, other);
        if (previousDistance < 1) return;
        const nextScale = clamp((scale * distance(next, other)) / previousDistance, 1, 4);
        const ratio = nextScale / scale;
        const before = midpoint(previous, other);
        const after = midpoint(next, other);
        const bounds = frame.getBoundingClientRect();
        const origin = {
            x: bounds.left + bounds.width / 2,
            y: bounds.top + bounds.height / 2,
        };
        update(frame, nextScale, {
            x: after.x - origin.x - (before.x - origin.x - x) * ratio,
            y: after.y - origin.y - (before.y - origin.y - y) * ratio,
        });
    }

    return (
        <div className="product-detail-viewer-frame">
            <div
                ref={frame}
                className="product-detail-lightbox-image"
                role="group"
                tabIndex={failed ? undefined : 0}
                aria-label="Image zoom. Use plus or minus to zoom and arrow keys to move."
                onPointerDown={failed ? undefined : pointerDown}
                onPointerMove={pointerMove}
                onPointerUp={(event) => {
                    if (pointers.current.delete(event.pointerId) && swipe.current) {
                        step(swipeDirection(swipe.current, point(event)));
                    }
                    swipe.current = null;
                }}
                onLostPointerCapture={(event) => {
                    pointers.current.delete(event.pointerId);
                    swipe.current = null;
                }}
                onKeyDown={(event) => {
                    const { scale, x, y } = view.current;
                    if (event.key === '+' || event.key === '=' || event.key === '-') {
                        event.preventDefault();
                        zoom(event.key === '-' ? -0.5 : 0.5);
                    } else if (event.key.startsWith('Arrow')) {
                        event.preventDefault();
                        if (scale === 1) {
                            step(
                                event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0,
                            );
                            return;
                        }
                        update(event.currentTarget, scale, {
                            x:
                                x +
                                (event.key === 'ArrowLeft'
                                    ? 40
                                    : event.key === 'ArrowRight'
                                      ? -40
                                      : 0),
                            y:
                                y +
                                (event.key === 'ArrowUp'
                                    ? 40
                                    : event.key === 'ArrowDown'
                                      ? -40
                                      : 0),
                        });
                    }
                }}
            >
                {failed ? (
                    <ImageUnavailable />
                ) : (
                    <img
                        key={photo.id}
                        ref={image}
                        src={photo.src}
                        alt={photo.alt}
                        width={640}
                        height={640}
                        draggable={false}
                        onError={() => setFailedId(photo.id)}
                    />
                )}
            </div>
            {!failed && (
                <div
                    className="product-detail-viewer-tools"
                    role="group"
                    aria-label="Zoom controls"
                >
                    <Button
                        className="product-detail-image-control"
                        aria-label="Zoom out"
                        disabled={scale <= 1}
                        focusableWhenDisabled
                        onClick={() => zoom(-0.5)}
                    >
                        <Minus aria-hidden="true" />
                    </Button>
                    <Button
                        className="product-detail-image-control"
                        aria-label="Zoom in"
                        disabled={scale >= 4}
                        focusableWhenDisabled
                        onClick={() => zoom(0.5)}
                    >
                        <Plus aria-hidden="true" />
                    </Button>
                </div>
            )}
        </div>
    );
}

export function ProductGallery({
    photos,
    name,
    sharePath,
}: {
    photos: ProductPhoto[];
    name: string;
    sharePath: string;
}) {
    const [index, setIndex] = useState(0);
    const [failedId, setFailedId] = useState<number>();
    const [viewerOpen, setViewerOpen] = useState(false);
    const [shareStatus, setShareStatus] = useState('');
    const trigger = useRef<HTMLButtonElement>(null);
    const swipe = useRef<Point | null>(null);
    const swiped = useRef(false);
    const photo = photos[index];
    const hasThumbnails = photos.length > 1;

    function step(direction: number) {
        if (direction && hasThumbnails) {
            setIndex((current) => clamp(current + direction, 0, photos.length - 1));
        }
    }

    useEffect(() => {
        if (!shareStatus) return;
        const timeout = window.setTimeout(() => setShareStatus(''), 4500);
        return () => window.clearTimeout(timeout);
    }, [shareStatus]);

    async function share() {
        const url = new URL(sharePath, window.location.origin).href;
        if (navigator.share) {
            try {
                await navigator.share({ title: name, url });
                return;
            } catch (error) {
                if (error instanceof DOMException && error.name === 'AbortError') return;
            }
        }
        try {
            await navigator.clipboard.writeText(url);
            setShareStatus('Product link copied');
        } catch {
            setShareStatus('Couldn’t share. Copy the link from your address bar.');
        }
    }

    return (
        <section
            aria-label="Product images"
            className="product-detail-gallery"
            data-thumbnails={hasThumbnails}
        >
            <div className="product-detail-stage">
                {photo && photo.id !== failedId ? (
                    <Dialog open={viewerOpen} onOpenChange={setViewerOpen}>
                        <DialogTrigger
                            ref={trigger}
                            className="product-detail-zoom"
                            aria-label={`View larger image ${index + 1} of ${photos.length}`}
                            onPointerDown={() => {
                                swiped.current = false;
                            }}
                            onTouchStart={(event) => {
                                swipe.current =
                                    event.touches.length === 1 ? point(event.touches[0]) : null;
                            }}
                            onTouchEnd={(event) => {
                                const start = swipe.current;
                                swipe.current = null;
                                if (!start) return;
                                const direction = swipeDirection(
                                    start,
                                    point(event.changedTouches[0]),
                                );
                                if (direction) {
                                    swiped.current = true;
                                    step(direction);
                                }
                            }}
                            onTouchCancel={() => {
                                swipe.current = null;
                            }}
                            onClickCapture={(event) => {
                                if (swiped.current && event.detail > 0) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                }
                            }}
                        >
                            <img
                                key={photo.id}
                                src={photo.src}
                                alt={photo.alt}
                                width={640}
                                height={640}
                                fetchPriority="high"
                                draggable={false}
                                onError={() => {
                                    setFailedId(photo.id);
                                    setViewerOpen(false);
                                }}
                            />
                            <span className="product-detail-expand" aria-hidden="true">
                                <Expand />
                            </span>
                        </DialogTrigger>
                        <DialogContent
                            className="product-detail-lightbox"
                            initialFocus=".product-detail-viewer-close"
                            finalFocus={() => trigger.current}
                        >
                            <header className="product-detail-lightbox-header">
                                <DialogTitle>{name}</DialogTitle>
                                <DialogClose
                                    className="product-detail-viewer-close"
                                    aria-label="Close image viewer"
                                >
                                    <X aria-hidden="true" />
                                </DialogClose>
                            </header>
                            <ViewerPhoto photo={photo} step={step} />
                            {hasThumbnails && (
                                <Thumbnails
                                    photos={photos}
                                    index={index}
                                    onSelect={setIndex}
                                    inViewer
                                />
                            )}
                        </DialogContent>
                    </Dialog>
                ) : (
                    <ImageUnavailable />
                )}
                {hasThumbnails && (
                    <>
                        <div
                            className="product-detail-image-nav"
                            role="group"
                            aria-label="Browse product images"
                        >
                            <Button
                                className="product-detail-image-control"
                                aria-label="Previous image"
                                disabled={index === 0}
                                focusableWhenDisabled
                                onClick={() => step(-1)}
                            >
                                <ChevronLeft aria-hidden="true" />
                            </Button>
                            <Button
                                className="product-detail-image-control"
                                aria-label="Next image"
                                disabled={index === photos.length - 1}
                                focusableWhenDisabled
                                onClick={() => step(1)}
                            >
                                <ChevronRight aria-hidden="true" />
                            </Button>
                        </div>
                        <span className="product-detail-image-position" role="status">
                            <span className="sr-only">Image </span>
                            {index + 1} / {photos.length}
                        </span>
                    </>
                )}
            </div>
            {hasThumbnails && <Thumbnails photos={photos} index={index} onSelect={setIndex} />}
            <div className="product-detail-gallery-tools">
                <Button className="product-detail-share" onClick={share}>
                    <Share2 aria-hidden="true" size={16} /> Share product
                </Button>
                <span role="status">{shareStatus}</span>
            </div>
        </section>
    );
}
