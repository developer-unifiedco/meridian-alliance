<?php

namespace App\Support;

use NumberFormatter;

final class CurrencyPrecision
{
    /** @return int<0, 3> */
    public static function for(string $currency): int
    {
        $formatter = new NumberFormatter('en', NumberFormatter::CURRENCY);
        $formatter->setTextAttribute(NumberFormatter::CURRENCY_CODE, $currency);

        return max(0, min(3, (int) $formatter->getAttribute(NumberFormatter::MAX_FRACTION_DIGITS)));
    }
}
