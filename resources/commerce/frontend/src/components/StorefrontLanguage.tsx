import { useEffect } from 'react';
import { Languages } from 'lucide-react';
import { ChoiceDropdown } from '../../../js/components/choice-dropdown';
import {
    bindStorefrontCopy,
    readStorefrontLanguage,
    savedStorefrontLanguage,
    storefrontLanguages,
    useStorefrontContent,
    writeStorefrontLanguage,
} from '../storefront-translation';

export function StorefrontLanguagePicker() {
    const content = useStorefrontContent();
    const language = content?.language ?? readStorefrontLanguage();
    const preview =
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/admin/page-preview/');

    useEffect(() => {
        if (
            !preview &&
            !document.cookie
                .split('; ')
                .some((cookie) =>
                    cookie.startsWith('meridian_storefront_language='),
                ) &&
            savedStorefrontLanguage() === 'ar'
        ) {
            writeStorefrontLanguage('ar');
            window.location.reload();
        }
    }, [preview]);

    useEffect(() => {
        document.documentElement.lang = language;
        document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
        if (content)
            return bindStorefrontCopy(content.copy, content.sectionCopy);
    }, [content, language]);

    return (
        <div className="storefront-language" translate="no" lang={language}>
            <ChoiceDropdown
                label={language === 'ar' ? 'لغة المتجر' : 'Storefront language'}
                className="storefront-language-trigger"
                popupClassName="storefront-language-popup"
                leadingIcon={<Languages size={17} aria-hidden="true" />}
                triggerValue={
                    <span aria-hidden="true">{language.toUpperCase()}</span>
                }
                value={language}
                options={[...storefrontLanguages]}
                renderItem={({ value, label }) => (
                    <span lang={value} dir="auto">
                        {label}
                    </span>
                )}
                onChange={(value) => {
                    if (
                        preview ||
                        value === language ||
                        (value !== 'en' && value !== 'ar')
                    )
                        return;
                    writeStorefrontLanguage(value);
                    window.location.reload();
                }}
                searchable={false}
            />
        </div>
    );
}
