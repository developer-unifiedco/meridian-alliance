import { CatalogueImage } from './catalogue-image';

export type BrandImages = {
    logo: string | null;
    catalogue_image: { path: string } | null;
};

export function BrandImage({
    name,
    logo,
    catalogue_image,
}: BrandImages & { name: string }) {
    return (
        <CatalogueImage
            name={name}
            src={logo}
            fallbackSrc={catalogue_image?.path}
        />
    );
}
