const logo = '/meridian-assets/assets/meridian-logo.svg';

export function MeridianBrand() {
    return (
        <span className="meridian-brand inline-flex items-center gap-2">
            <img src={`${logo}#symbol`} alt="" width={40} height={24} className="h-6 w-10 shrink-0 object-contain" />
            <img src={`${logo}#wordmark`} alt="Meridian Alliance" width={156} height={15} className="h-auto w-[clamp(98px,17vw,156px)] object-contain" />
        </span>
    );
}
