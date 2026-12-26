export const shopAllFilterLabels = {
    search: 'Search products',
    family: 'Scent family',
    category: 'Category',
    collection: 'Collection',
    concern: 'Concern',
    price: 'Price range',
};

export type ShopAllFilter = {
    key: keyof typeof shopAllFilterLabels;
    visible: boolean;
};

export type ShopAllSettings = {
    banner: {
        title: string;
        accent: string;
        description: string;
        buttonLabel: string;
        image: string;
        imageAlt: string;
    };
    filters: ShopAllFilter[];
};
