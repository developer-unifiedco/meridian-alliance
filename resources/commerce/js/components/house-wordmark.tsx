export function HouseWordmark({
    firstLine,
    secondLine,
}: {
    firstLine: string;
    secondLine: string;
}) {
    return (
        <span className="house-wordmark" translate="no">
            {firstLine}
            <br /> {secondLine}
        </span>
    );
}
