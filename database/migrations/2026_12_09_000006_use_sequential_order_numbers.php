<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table): void {
            $table->string('previous_order_number', 40)->nullable()->unique();
            $table->string('checkout_token', 30)->nullable()->unique();
        });

        Schema::create('order_number_sequence', function (Blueprint $table): void {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedBigInteger('last_number');
        });

        DB::transaction(function (): void {
            // Vacate the old numbers before assigning the sequence, even if some already use it.
            $prefix = '~'.Str::random(12).'-';
            DB::table('orders')->select(['id', 'order_number'])->chunkById(500, function ($orders) use ($prefix): void {
                foreach ($orders as $order) {
                    DB::table('orders')->where('id', $order->id)->update([
                        'previous_order_number' => $order->order_number,
                        'order_number' => $prefix.$order->id,
                    ]);
                }
            });

            $number = 10000;
            DB::table('orders')->select('id')->chunkById(500, function ($orders) use (&$number): void {
                foreach ($orders as $order) {
                    DB::table('orders')->where('id', $order->id)->update(['order_number' => 'ZYL-'.++$number]);
                }
            });

            DB::table('order_number_sequence')->insert(['id' => 1, 'last_number' => $number]);
            $this->updateAlertReferences('previous_order_number', 'order_number');
        });
    }

    public function down(): void
    {
        DB::transaction(function (): void {
            $this->updateAlertReferences('order_number', 'previous_order_number');

            $prefix = '~'.Str::random(12).'-';
            DB::table('orders')->whereNotNull('previous_order_number')->select('id')->chunkById(500, function ($orders) use ($prefix): void {
                foreach ($orders as $order) {
                    DB::table('orders')->where('id', $order->id)->update(['order_number' => $prefix.$order->id]);
                }
            });
            DB::table('orders')->whereNotNull('previous_order_number')->update(['order_number' => DB::raw('previous_order_number')]);
        });

        Schema::dropIfExists('order_number_sequence');
        Schema::table('orders', function (Blueprint $table): void {
            $table->dropUnique(['previous_order_number']);
            $table->dropUnique(['checkout_token']);
            $table->dropColumn(['previous_order_number', 'checkout_token']);
        });
    }

    private function updateAlertReferences(string $from, string $to): void
    {
        $prefix = '/admin/orders?search=';

        DB::table('notifications')->where('type', 'order_placed')->select(['id', 'data'])->chunkById(250, function ($alerts) use ($from, $to, $prefix): void {
            $updates = [];
            foreach ($alerts as $alert) {
                $data = json_decode($alert->data, true);
                $url = $data['url'] ?? null;
                if (is_string($url) && str_starts_with($url, $prefix)) {
                    $updates[] = [$alert->id, rawurldecode(substr($url, strlen($prefix))), $data];
                }
            }

            $numbers = DB::table('orders')->whereNotNull('previous_order_number')
                ->whereIn($from, array_column($updates, 1))->pluck($to, $from);

            foreach ($updates as [$id, $oldNumber, $data]) {
                $newNumber = $numbers->get($oldNumber);
                if ($newNumber !== null && $newNumber !== $oldNumber) {
                    $data['title'] = 'New order '.$newNumber;
                    $data['url'] = $prefix.rawurlencode($newNumber);
                    DB::table('notifications')->where('id', $id)->update(['data' => json_encode($data, JSON_THROW_ON_ERROR)]);
                }
            }
        });
    }
};
