<?php

namespace App\Notifications;

final class LowStockAlert extends AdminAlert
{
    public function __construct(
        public readonly string $sku,
        public readonly int $warehouseId,
        public readonly string $warehouseName,
        public readonly int $quantity,
        public readonly int $threshold,
    ) {}

    public function databaseType(): string
    {
        return 'low_stock';
    }

    /** @return array{title: string, body: string, url: string} */
    public function toDatabase(): array
    {
        return [
            'title' => 'Low stock for '.$this->sku,
            'body' => "{$this->warehouseName} · {$this->quantity} sellable, threshold {$this->threshold}",
            'url' => route('admin.inventory.index', ['warehouse' => $this->warehouseId, 'filter' => 'low_stock', 'search' => $this->sku], absolute: false),
        ];
    }
}
