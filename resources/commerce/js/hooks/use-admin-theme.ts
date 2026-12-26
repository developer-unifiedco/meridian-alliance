import {
    useEffect,
    useLayoutEffect,
    useState,
    useSyncExternalStore,
    type CSSProperties,
} from 'react';
import glassRoom from '../../css/admin-assets/glass-room.webp';
import {
    deleteGlassBackgroundImage,
    getGlassBackgroundImage,
    saveGlassBackgroundImage,
} from '@/lib/admin-background-image';

export type AdminTheme = 'spectrum' | 'glass' | 'light' | 'dark' | 'midnight';

type GlassBgPreset = {
    id: string;
    label: string;
    kind: 'gradient' | 'solid';
    swatch: string;
    backgroundColor: string;
    backgroundImage?: string;
};

const THEME_STORAGE_KEY = 'admin-theme';
const DEFAULT_ADMIN_THEME = 'light';
const GLASS_BG_STORAGE_KEY = 'admin-glass-bg';
const GLASS_OPACITY_STORAGE_KEY = 'admin-glass-opacity';
export const DEFAULT_GLASS_BG = 'reference-room';
export const DEFAULT_GLASS_OPACITY = 16;
export const CUSTOM_GLASS_BG = 'custom-image';

export const glassBackgroundPresets: GlassBgPreset[] = [
    {
        id: DEFAULT_GLASS_BG,
        label: 'Warm Room',
        kind: 'gradient',
        swatch: `url("${glassRoom}") center / cover`,
        backgroundColor: '#d7cec0',
    },
    {
        id: 'taupe',
        label: 'Warm Taupe',
        kind: 'gradient',
        swatch: 'linear-gradient(135deg, #756b65 0%, #504d4b 55%, #3d3a38 100%)',
        backgroundColor: '#504d4b',
        backgroundImage:
            'radial-gradient(circle at 18% 82%, rgba(214, 198, 184, 0.36) 0%, transparent 42%), radial-gradient(circle at 88% 20%, rgba(196, 182, 172, 0.30) 0%, transparent 40%), radial-gradient(circle at 55% 4%, rgba(130, 122, 118, 0.42) 0%, transparent 38%), radial-gradient(circle at 72% 88%, rgba(70, 67, 65, 0.85) 0%, transparent 48%), linear-gradient(135deg, #565250 0%, #4d4947 52%, #464341 100%)',
    },
    {
        id: 'deep-rose',
        label: 'Deep Rose',
        kind: 'gradient',
        swatch: 'linear-gradient(135deg, #874757 0%, #572d39 55%, #331b22 100%)',
        backgroundColor: '#4c2631',
        backgroundImage:
            'radial-gradient(circle at 18% 82%, rgba(227, 147, 136, 0.32) 0%, transparent 45%), radial-gradient(circle at 86% 18%, rgba(185, 102, 121, 0.35) 0%, transparent 42%), linear-gradient(135deg, #683442 0%, #4a2530 52%, #331a21 100%)',
    },
    {
        id: 'ocean-slate',
        label: 'Ocean Slate',
        kind: 'gradient',
        swatch: 'linear-gradient(135deg, #3b5875 0%, #24374a 55%, #16222e 100%)',
        backgroundColor: '#24374a',
        backgroundImage:
            'radial-gradient(circle at 20% 80%, rgba(125, 182, 232, 0.28) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(148, 197, 240, 0.24) 0%, transparent 42%), linear-gradient(135deg, #334c66 0%, #233547 52%, #17232f 100%)',
    },
    {
        id: 'forest-sage',
        label: 'Forest Sage',
        kind: 'gradient',
        swatch: 'linear-gradient(135deg, #4b6154 0%, #314037 55%, #1f2923 100%)',
        backgroundColor: '#314037',
        backgroundImage:
            'radial-gradient(circle at 18% 82%, rgba(178, 209, 188, 0.26) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(146, 181, 159, 0.25) 0%, transparent 42%), linear-gradient(135deg, #415549 0%, #2e3d34 52%, #1f2923 100%)',
    },
    {
        id: 'twilight-plum',
        label: 'Twilight Plum',
        kind: 'gradient',
        swatch: 'linear-gradient(135deg, #594a70 0%, #392f4a 55%, #241e2e 100%)',
        backgroundColor: '#392f4a',
        backgroundImage:
            'radial-gradient(circle at 20% 82%, rgba(196, 174, 232, 0.28) 0%, transparent 45%), radial-gradient(circle at 85% 18%, rgba(167, 146, 209, 0.26) 0%, transparent 42%), linear-gradient(135deg, #4d3f63 0%, #372d47 52%, #241e2e 100%)',
    },
    {
        id: 'solid-charcoal',
        label: 'Charcoal',
        kind: 'solid',
        swatch: '#3f3c3a',
        backgroundColor: '#3f3c3a',
        backgroundImage: 'none',
    },
    {
        id: 'solid-obsidian',
        label: 'Obsidian',
        kind: 'solid',
        swatch: '#1c1c1e',
        backgroundColor: '#1c1c1e',
        backgroundImage: 'none',
    },
    {
        id: 'solid-espresso',
        label: 'Espresso',
        kind: 'solid',
        swatch: '#3b2b26',
        backgroundColor: '#3b2b26',
        backgroundImage: 'none',
    },
    {
        id: 'solid-navy',
        label: 'Deep Navy',
        kind: 'solid',
        swatch: '#1e293b',
        backgroundColor: '#1e293b',
        backgroundImage: 'none',
    },
    {
        id: 'solid-burgundy',
        label: 'Burgundy',
        kind: 'solid',
        swatch: '#4a232d',
        backgroundColor: '#4a232d',
        backgroundImage: 'none',
    },
    {
        id: 'solid-deep-rose',
        label: 'Solid Deep Rose',
        kind: 'solid',
        swatch: '#6e303f',
        backgroundColor: '#6e303f',
        backgroundImage: 'none',
    },
];

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

function save(key: string, value: string | number) {
    localStorage.setItem(key, String(value));
    listeners.forEach((listener) => listener());
}

function readPreference(key: string) {
    return localStorage.getItem(key) ?? localStorage.getItem(`zyluna-${key}`);
}

function readTheme(): AdminTheme {
    const saved = readPreference(THEME_STORAGE_KEY);
    return saved === 'spectrum' ||
        saved === 'glass' ||
        saved === 'light' ||
        saved === 'dark' ||
        saved === 'midnight'
        ? saved
        : DEFAULT_ADMIN_THEME;
}

function readBackground() {
    const saved = readPreference(GLASS_BG_STORAGE_KEY)?.replace(
        'zyluna-rose',
        'deep-rose',
    );
    return saved ?? DEFAULT_GLASS_BG;
}

function readOpacity() {
    const opacity = Number(readPreference(GLASS_OPACITY_STORAGE_KEY));
    return opacity >= 4 && opacity <= 30 ? opacity : DEFAULT_GLASS_OPACITY;
}

export function useAdminTheme() {
    const theme = useSyncExternalStore<AdminTheme>(
        subscribe,
        readTheme,
        () => DEFAULT_ADMIN_THEME,
    );
    const glassBgId = useSyncExternalStore(
        subscribe,
        readBackground,
        () => DEFAULT_GLASS_BG,
    );
    const glassOpacity = useSyncExternalStore(
        subscribe,
        readOpacity,
        () => DEFAULT_GLASS_OPACITY,
    );
    const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
    const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null);

    useEffect(() => {
        if (theme !== 'glass') return;
        let cancelled = false;
        void getGlassBackgroundImage()
            .then((file) => {
                if (!cancelled) setBackgroundFile(file ?? null);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [theme]);

    useEffect(() => {
        if (!backgroundFile) {
            setBackgroundUrl(null);
            return;
        }
        const url = URL.createObjectURL(backgroundFile);
        setBackgroundUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [backgroundFile]);

    const activeGlassBg =
        glassBackgroundPresets.find((preset) => preset.id === glassBgId) ??
        glassBackgroundPresets[0];
    const customBackdrop = glassBgId === CUSTOM_GLASS_BG && backgroundUrl;

    const glassStyle: CSSProperties | undefined =
        theme === 'glass'
            ? ({
                  backgroundColor: activeGlassBg.backgroundColor,
                  '--admin-glass-backdrop': customBackdrop
                      ? `url("${customBackdrop}")`
                      : activeGlassBg.backgroundImage,
                  '--admin-glass-card-opacity': `${glassOpacity}%`,
                  '--admin-glass-board-base': customBackdrop
                      ? 'rgb(233 223 204 / 54%)'
                      : activeGlassBg.id === DEFAULT_GLASS_BG
                        ? undefined
                        : 'rgb(233 223 204 / 78%)',
              } as CSSProperties)
            : undefined;

    useLayoutEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-admin-theme', theme);
        return () => {
            root.removeAttribute('data-admin-theme');
        };
    }, [theme]);

    return {
        theme,
        glassBgId: customBackdrop ? CUSTOM_GLASS_BG : activeGlassBg.id,
        backgroundImagePreview:
            backgroundFile && backgroundUrl
                ? { name: backgroundFile.name, url: backgroundUrl }
                : null,
        glassOpacity,
        glassStyle,
        setTheme: (value: AdminTheme) => save(THEME_STORAGE_KEY, value),
        setGlassBgId: (id: string) => save(GLASS_BG_STORAGE_KEY, id),
        setGlassOpacity: (value: number) =>
            save(GLASS_OPACITY_STORAGE_KEY, value),
        uploadGlassBackground: async (file: File) => {
            await saveGlassBackgroundImage(file);
            setBackgroundFile(file);
            save(GLASS_BG_STORAGE_KEY, CUSTOM_GLASS_BG);
        },
        removeGlassBackground: async () => {
            await deleteGlassBackgroundImage();
            setBackgroundFile(null);
            if (glassBgId === CUSTOM_GLASS_BG)
                save(GLASS_BG_STORAGE_KEY, DEFAULT_GLASS_BG);
        },
    };
}
