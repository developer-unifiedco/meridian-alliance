export function RangeRibbons() {
    return (
        <section className="topas-ribbons" aria-label="Milk candies, fruit jellies and pralines">
            <div className="topas-ribbon topas-ribbon-a" data-topas-ribbon="1" aria-hidden="true">
                <div className="topas-ribbon-track">
                    <div className="topas-ribbon-group">
                        <span>Milk candies</span>
                        <svg viewBox="0 0 64 64">
                            <use href="#topas-icon-candy"></use>
                        </svg>
                        <span>Fruit jellies</span>
                        <svg viewBox="0 0 64 64">
                            <use href="#topas-icon-jelly"></use>
                        </svg>
                        <span>Pralines</span>
                        <svg viewBox="0 0 64 64">
                            <use href="#topas-icon-wafer"></use>
                        </svg>
                        <span className="topas-ribbon-accent">Parkur Mini</span>
                    </div>
                </div>
            </div>
            <div className="topas-ribbon topas-ribbon-b" data-topas-ribbon="-1" aria-hidden="true">
                <div className="topas-ribbon-track">
                    <div className="topas-ribbon-group">
                        <span>Confectionery by the case</span>
                        <b>✱</b>
                        <span>For retailers and distributors</span>
                        <b>✱</b>
                        <span>Wholesale UAE &amp; export</span>
                        <b>✱</b>
                    </div>
                </div>
            </div>
        </section>
    );
}
