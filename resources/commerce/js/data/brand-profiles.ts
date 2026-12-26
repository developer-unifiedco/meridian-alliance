const profiles = [
    {
        keys: ['azov', 'آزوف'],
        en: 'Milk candies, fruit jellies and citrus slices.',
        ar: 'حلوى الحليب وحلوى الفواكه الهلامية وشرائح الحمضيات.',
    },
    {
        keys: ['nevsky konditer', 'nevsky-konditer', 'نيفسكي كونديتر'],
        en: 'Parkur Mini bars, pralines and mini desserts.',
        ar: 'ألواح باركور ميني وحلوى البرالين والحلويات الصغيرة.',
    },
];

export function brandProfile(brand: string, language: 'en' | 'ar' = 'en') {
    return profiles.find(({ keys }) =>
        keys.includes(brand.trim().toLowerCase()),
    )?.[language];
}
