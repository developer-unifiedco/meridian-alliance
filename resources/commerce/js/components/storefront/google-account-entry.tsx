import googleLogo from '@/storefront/google-g.png';

export function GoogleAccountEntry({
    href,
    enabled,
    error,
}: {
    href: string | null;
    enabled: boolean;
    error?: string | null;
}) {
    if (!enabled && !href && !error) return null;

    const label = (
        <>
            <img src={googleLogo} width={20} height={20} alt="" />
            Continue with Google
        </>
    );

    return (
        <div className="meridian-login-google-section">
            {href ? (
                <a href={href} className="meridian-login-google">
                    {label}
                </a>
            ) : enabled ? (
                <button
                    type="button"
                    className="meridian-login-google"
                    disabled
                    aria-describedby="google-entry-status"
                >
                    {label}
                </button>
            ) : null}
            {enabled && !href && (
                <p id="google-entry-status" className="meridian-login-google-status">
                    Google sign-in is currently unavailable.
                </p>
            )}
            {error && (
                <p role="alert" className="meridian-login-message meridian-login-error">
                    {error}
                </p>
            )}
            <p className="meridian-login-divider">or</p>
        </div>
    );
}
