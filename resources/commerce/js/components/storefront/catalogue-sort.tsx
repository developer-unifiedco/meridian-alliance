import '../../../frontend/src/components/shop-catalogue.css';
import { ChoiceDropdown } from '../choice-dropdown';

export const catalogueSortOptions = [
    { value: '', label: 'Catalogue order', labelAr: 'ترتيب الكتالوج' },
    { value: 'az', label: 'Name A–Z', labelAr: 'الاسم من أ إلى ي' },
    { value: 'za', label: 'Name Z–A', labelAr: 'الاسم من ي إلى أ' },
];

export function CatalogueSort({
    value,
    onChange,
    language,
}: {
    value: string;
    onChange: (value: string) => void;
    language: 'en' | 'ar';
}) {
    const arabic = language === 'ar';
    const label = arabic ? 'الترتيب' : 'Sort';
    return (
        <ChoiceDropdown
            label={label}
            options={catalogueSortOptions.map((option) => ({
                value: option.value,
                label: arabic ? option.labelAr : option.label,
            }))}
            value={value}
            triggerValue={value ? undefined : <span>{label}</span>}
            onChange={onChange}
            className="shop-control shop-select"
            popupClassName="shop-options"
            alignItemWithTrigger={false}
            searchable={false}
        />
    );
}
