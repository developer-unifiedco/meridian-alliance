<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const PHOTOS = [
        'MA-A521' => ['assets/images/IMG-20261219-WA0010.jpg', 'meridian-assets/assets/catalogue/A521.webp'],
        'MA-A517' => ['assets/images/IMG-20261219-WA0013.jpg', 'meridian-assets/assets/catalogue/A517.webp'],
        'MA-A522' => ['assets/images/IMG-20261219-WA0011.jpg', 'meridian-assets/assets/catalogue/A522.webp'],
    ];

    public function up(): void
    {
        foreach (self::PHOTOS as $sku => [$original, $replacement]) {
            $this->replace($sku, $original, $replacement);
        }
    }

    public function down(): void
    {
        foreach (self::PHOTOS as $sku => [$original, $replacement]) {
            $this->replace($sku, $replacement, $original);
        }
    }

    private function replace(string $sku, string $original, string $replacement): void
    {
        DB::table('product_attachments')
            ->where('path', $original)
            ->whereIn('product_id', DB::table('product_variants')->select('product_id')->where('sku', $sku))
            ->update(['path' => $replacement]);
    }
};
