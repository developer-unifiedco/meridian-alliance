import type { HouseProduct } from './homepage-content';

export type Fragrance = {
    id: string;
    name: string;
    family: string;
    notes: [string, string, string];
    image: string;
    product?: HouseProduct;
};

export type Edit = {
    id: string;
    name: string;
    image: string;
    products: Fragrance[];
};
