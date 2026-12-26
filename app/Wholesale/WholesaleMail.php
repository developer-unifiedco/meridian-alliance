<?php

namespace App\Wholesale;

final class WholesaleMail
{
    /** @param list<string> $visited */
    public static function available(?string $name = null, array $visited = []): bool
    {
        $name ??= (string) config('mail.default');
        $transport = config("mail.mailers.{$name}.transport");
        if (! is_string($transport) || in_array($transport, ['log', 'array'], true) || in_array($name, $visited, true)) {
            return false;
        }
        if (! in_array($transport, ['failover', 'roundrobin'], true)) {
            return true;
        }
        $mailers = config("mail.mailers.{$name}.mailers", []);

        if (! is_array($mailers) || $mailers === []) {
            return false;
        }
        foreach ($mailers as $mailer) {
            if (! is_string($mailer) || ! self::available($mailer, [...$visited, $name])) {
                return false;
            }
        }

        return true;
    }
}
