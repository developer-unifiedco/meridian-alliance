<?php

/**
 * @param  array<string, int|string>  $parameters
 */
function file_destination(string $template, array $parameters = []): string
{
    $replacements = [];
    foreach ($parameters as $key => $value) {
        $replacements[':'.$key] = rawurlencode((string) $value);
    }

    return strtr($template, $replacements);
}

/**
 * @param  array<string, int|string>  $parameters
 */
function get_file_asset(?string $path, array $parameters = []): string
{
    if ($path === null || $path === '') {
        return '';
    }
    if (preg_match('~^https?://~i', $path)) {
        return $path;
    }

    return '/'.ltrim(file_destination($path, $parameters), '/');
}
