<?php

namespace App\Models;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use Illuminate\Database\Eloquent\Model;

class ProductReview extends Model
{
    public static function canReview(int $userId, int $productId): bool
    {
        return OrderProduct::query()
            ->whereHas('order', fn ($order) => $order->where('user_id', $userId)
                ->where('status', OrderStatus::DELIVERED)->where('payment_status', PaymentStatus::PAID))
            ->whereHas('variant', fn ($variant) => $variant->where('product_id', $productId))
            ->exists();
    }
}
