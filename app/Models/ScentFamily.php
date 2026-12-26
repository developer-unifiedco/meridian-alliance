<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Normalizer;

#[Fillable(['name', 'name_key'])]
class ScentFamily extends Model
{
    protected $hidden = ['name_key'];

    public static function displayName(string $name): string
    {
        return trim(preg_replace('/[\p{Z}\s]+/u', ' ', $name) ?? '');
    }

    public static function nameKey(string $name): string
    {
        $normalized = Normalizer::normalize($name, Normalizer::FORM_KC);

        return hash('sha256', mb_convert_case(self::displayName($normalized ?: $name), MB_CASE_FOLD, 'UTF-8'));
    }

    public static function findOrCreateNamed(string $name): self
    {
        return self::query()->firstOrCreate(
            ['name_key' => self::nameKey($name)],
            ['name' => self::displayName($name)],
        );
    }

    protected static function booted(): void
    {
        static::saving(function (self $family): void {
            $family->name = self::displayName($family->name);
            $family->name_key = self::nameKey($family->name);
        });
    }
}
