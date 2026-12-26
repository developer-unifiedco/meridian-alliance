<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $this->renamePrefix('ZYL-', 'NM-');
    }

    public function down(): void
    {
        $this->renamePrefix('NM-', 'ZYL-');
    }

    private function renamePrefix(string $from, string $to): void
    {
        DB::transaction(function () use ($from, $to): void {
            $newNumber = static function (mixed $number) use ($from, $to): ?string {
                if (! is_string($number) || ! preg_match('/\A'.preg_quote($from, '/').'(\d{5,})\z/', $number, $matches)) {
                    return null;
                }

                return $to.$matches[1];
            };

            DB::table('orders')->select(['id', 'order_number', 'payment_reference'])
                ->whereLike('order_number', $from.'%', caseSensitive: true)
                ->lockForUpdate()
                ->chunkById(500, function ($orders) use ($newNumber): void {
                    foreach ($orders as $order) {
                        $number = $newNumber($order->order_number);
                        if ($number === null) {
                            continue;
                        }
                        $oldReference = 'TEST-'.$order->order_number;
                        $reference = 'TEST-'.$number;
                        DB::table('orders')->where('id', $order->id)->update([
                            'order_number' => $number,
                            ...($order->payment_reference === $oldReference ? ['payment_reference' => $reference] : []),
                        ]);
                        DB::table('transactions')->where('order_id', $order->id)->where('gateway', 4)
                            ->where('reference', $oldReference)->update(['reference' => $reference]);
                    }
                });

            $urlPrefix = '/admin/orders?search=';
            DB::table('notifications')->select(['id', 'type', 'data'])
                ->whereIn('type', ['order_placed', 'customer_order_update'])
                ->chunkById(500, function ($notifications) use ($newNumber, $urlPrefix): void {
                    foreach ($notifications as $notification) {
                        $data = json_decode($notification->data, true, flags: JSON_THROW_ON_ERROR);
                        $url = $data['url'] ?? '';
                        if ($notification->type === 'customer_order_update' && $number = $newNumber($data['orderNumber'] ?? null)) {
                            $data['orderNumber'] = $number;
                        } elseif ($notification->type === 'order_placed' && is_string($url) && str_starts_with($url, $urlPrefix)
                            && $number = $newNumber(rawurldecode(substr($url, strlen($urlPrefix))))) {
                            $data['title'] = 'New order '.$number;
                            $data['url'] = $urlPrefix.rawurlencode($number);
                        } else {
                            continue;
                        }
                        DB::table('notifications')->where('id', $notification->id)
                            ->update(['data' => json_encode($data, JSON_THROW_ON_ERROR)]);
                    }
                });
        });
    }
};
