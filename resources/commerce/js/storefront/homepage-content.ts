import type { ProductId, ShoppingProduct } from '@/data/catalogue';
import type defaults from '../../data/house-homepage.json';
import type { HousePreset, HouseSection } from './house-sections';
import type { Records } from '@/data/homepage';

type OriginalHomepage = typeof defaults;
export type HeroScene = OriginalHomepage['hero']['scenes'][number] & { productId?: string };
export type HouseHomepage = Omit<OriginalHomepage, 'hero'> & {
    hero: Omit<OriginalHomepage['hero'], 'scenes'> & { scenes: HeroScene[] };
    sections: HouseSection[];
    sectionPresets: HousePreset[];
};
export type HouseProduct = ShoppingProduct & {
    family: string;
    notes: [string, string, string];
};
export type HouseCatalogue = {
    products: HouseProduct[];
    references: Record<string, ProductId>;
    connected: boolean;
    sectionRecords?: Records;
};
export type ShowcaseProduct = keyof HouseHomepage['products'];
export type Shelf = keyof HouseHomepage['shelves'];
