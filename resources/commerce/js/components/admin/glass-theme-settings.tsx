import {
    Popover,
    PopoverContent,
    PopoverTitle,
    PopoverTrigger,
} from '@ui-sdk/react/popover';
import { Check, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { AdminTooltipContent } from '@/components/admin/admin-tooltip';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';
import {
    CUSTOM_GLASS_BG,
    DEFAULT_GLASS_BG,
    DEFAULT_GLASS_OPACITY,
    glassBackgroundPresets,
    type useAdminTheme,
} from '@/hooks/use-admin-theme';
import { backgroundImageTypes } from '@/lib/admin-background-image';

type Settings = Pick<
    ReturnType<typeof useAdminTheme>,
    | 'glassBgId'
    | 'glassOpacity'
    | 'backgroundImagePreview'
    | 'setGlassBgId'
    | 'setGlassOpacity'
    | 'uploadGlassBackground'
    | 'removeGlassBackground'
>;

const collections = [
    { kind: 'gradient', label: 'Gradients' },
    { kind: 'solid', label: 'Solid colors' },
] as const;

export function GlassThemeSettings({ settings }: { settings: Settings }) {
    const {
        glassBgId,
        glassOpacity,
        backgroundImagePreview,
        setGlassBgId,
        setGlassOpacity,
        uploadGlassBackground,
        removeGlassBackground,
    } = settings;
    const input = useRef<HTMLInputElement>(null);
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');

    async function changeImage(file?: File) {
        setPending(true);
        setMessage('');
        try {
            if (file) await uploadGlassBackground(file);
            else await removeGlassBackground();
        } catch (error) {
            setMessage(
                error instanceof Error && !(error instanceof DOMException)
                    ? error.message
                    : 'This browser could not save the background. Try again.',
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <Popover dismissible={!pending}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <PopoverTrigger
                        aria-label="Customize glass background and opacity"
                        className="admin-icon-pill admin-glass-pill flex size-10 cursor-pointer items-center justify-center rounded-full"
                    >
                        <span
                            className="admin-glass-color-ring"
                            aria-hidden="true"
                        />
                    </PopoverTrigger>
                </TooltipTrigger>
                <AdminTooltipContent side="bottom">
                    Glass background &amp; opacity
                </AdminTooltipContent>
            </Tooltip>
            <PopoverContent
                aria-label="Glass theme settings"
                align="end"
                sideOffset={10}
                className="admin-glass-popover admin-glass-settings"
            >
                <div className="admin-popover-heading">
                    <PopoverTitle>Glass backdrop</PopoverTitle>
                    <button
                        type="button"
                        className="admin-popover-link"
                        disabled={pending}
                        onClick={() => {
                            setGlassBgId(DEFAULT_GLASS_BG);
                            setGlassOpacity(DEFAULT_GLASS_OPACITY);
                        }}
                    >
                        <RotateCcw size={12} aria-hidden="true" /> Reset
                    </button>
                </div>

                {collections.map(({ kind, label }) => (
                    <div className="admin-glass-settings-section" key={kind}>
                        <div className="admin-popover-label">{label}</div>
                        <div
                            className="admin-glass-swatches"
                            role="group"
                            aria-label={label}
                        >
                            {glassBackgroundPresets
                                .filter((preset) => preset.kind === kind)
                                .map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        title={preset.label}
                                        aria-label={preset.label}
                                        aria-pressed={glassBgId === preset.id}
                                        disabled={pending}
                                        className="admin-glass-swatch"
                                        style={{ background: preset.swatch }}
                                        onClick={() => setGlassBgId(preset.id)}
                                    >
                                        {glassBgId === preset.id && (
                                            <Check
                                                size={13}
                                                aria-hidden="true"
                                            />
                                        )}
                                    </button>
                                ))}
                        </div>
                    </div>
                ))}

                <div className="admin-glass-settings-section">
                    <label
                        htmlFor="glass-opacity"
                        className="admin-glass-opacity-label"
                    >
                        <span>Glass opacity</span>
                        <span>{glassOpacity}%</span>
                    </label>
                    <input
                        className="admin-glass-opacity"
                        id="glass-opacity"
                        type="range"
                        min={4}
                        max={30}
                        value={glassOpacity}
                        onChange={(event) =>
                            setGlassOpacity(Number(event.target.value))
                        }
                    />
                </div>

                <div className="admin-glass-settings-section">
                    <div className="admin-popover-label">Custom image</div>
                    {backgroundImagePreview && (
                        <div className="admin-glass-image-row">
                            <button
                                type="button"
                                className="admin-popover-row"
                                aria-pressed={glassBgId === CUSTOM_GLASS_BG}
                                disabled={pending}
                                onClick={() => setGlassBgId(CUSTOM_GLASS_BG)}
                            >
                                <img
                                    src={backgroundImagePreview.url}
                                    alt=""
                                    width={30}
                                    height={30}
                                />
                                <span title={backgroundImagePreview.name}>
                                    {backgroundImagePreview.name}
                                </span>
                                {glassBgId === CUSTOM_GLASS_BG && (
                                    <Check size={14} aria-hidden="true" />
                                )}
                            </button>
                            <button
                                type="button"
                                className="admin-glass-pill admin-popover-icon"
                                aria-label="Remove custom image"
                                disabled={pending}
                                onClick={() => void changeImage()}
                            >
                                <Trash2 size={15} aria-hidden="true" />
                            </button>
                        </div>
                    )}
                    <input
                        type="file"
                        ref={input}
                        hidden
                        aria-label="Glass background image file"
                        accept={backgroundImageTypes}
                        onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) void changeImage(file);
                        }}
                    />
                    <button
                        type="button"
                        className="admin-popover-footer"
                        disabled={pending}
                        onClick={() => input.current?.click()}
                    >
                        <ImagePlus size={15} aria-hidden="true" />
                        {pending
                            ? 'Saving image…'
                            : backgroundImagePreview
                              ? 'Replace image'
                              : 'Choose image'}
                    </button>
                    <p className="admin-glass-settings-hint">
                        Saved in this browser.
                    </p>
                    {message && (
                        <p role="alert" className="admin-glass-settings-error">
                            {message}
                        </p>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
