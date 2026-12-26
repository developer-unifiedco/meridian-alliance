<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $qatar = DB::table('warehouses')->where('country_code', 'QA')->soleValue('id');
        Schema::table('warehouses', fn (Blueprint $table) => $table->string('timezone', 64)->default('UTC'));
        DB::table('warehouses')->where('country_code', 'QA')->update(['timezone' => 'Asia/Qatar']);
        DB::table('warehouses')->where('country_code', 'AE')->update(['timezone' => 'Asia/Dubai']);

        foreach (['stocks', 'batches', 'checkout_reservations', 'orders'] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->foreignId('warehouse_id')->nullable()->constrained()->restrictOnDelete();
            });
            $rows = DB::table($name);
            if ($name === 'orders') {
                $rows->whereExists(fn ($query) => $query->from('checkout_reservations as holds')
                    ->whereColumn('holds.token', 'orders.checkout_token')->whereColumn('holds.user_id', 'orders.user_id'));
            }
            $rows->update(['warehouse_id' => $qatar]);
            if ($name !== 'orders') {
                Schema::table($name, fn (Blueprint $table) => $table->foreignId('warehouse_id')->change());
            }
        }

        Schema::table('stocks', function (Blueprint $table) {
            $table->bigInteger('quantity')->default(0)->change();
            $table->dropUnique(['product_variant_id']);
            $table->unique(['warehouse_id', 'product_variant_id']);
        });
        Schema::table('batches', function (Blueprint $table) {
            $table->dropUnique(['product_variant_id', 'batch_number']);
            $table->unique(['warehouse_id', 'product_variant_id', 'batch_number']);
            $table->index(['warehouse_id', 'product_variant_id', 'expires_at'], 'batches_warehouse_variant_expiry_index');
        });
        Schema::table('checkout_reservations', fn (Blueprint $table) => $table->index(['warehouse_id', 'status']));
        Schema::table('order_products', fn (Blueprint $table) => $table->json('batch_allocations')->nullable());

        $today = today('Asia/Qatar')->toDateString();
        DB::table('stocks')->chunkById(500, function ($stocks) use ($qatar, $today) {
            foreach ($stocks as $stock) {
                $batches = DB::table('batches')->where('warehouse_id', $qatar)
                    ->where('product_variant_id', $stock->product_variant_id);
                $untracked = $stock->quantity - $batches->sum('quantity');
                if ($untracked > 0) {
                    $name = 'Unverified legacy stock';
                    $suffix = 1;
                    while ((clone $batches)->where('batch_number', $name)->exists()) {
                        $name = 'Unverified legacy stock '.++$suffix;
                    }
                    DB::table('batches')->insert([
                        'warehouse_id' => $qatar, 'product_variant_id' => $stock->product_variant_id,
                        'batch_number' => $name, 'quantity' => $untracked,
                        'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
                DB::table('stocks')->where('id', $stock->id)->update([
                    'quantity' => $batches->where('expires_at', '>=', $today)->sum('quantity'),
                ]);
            }
        });

        DB::table('checkout_reservation_items as items')
            ->join('checkout_reservations as reservations', 'reservations.id', '=', 'items.checkout_reservation_id')
            ->join('orders', fn ($join) => $join->on('orders.checkout_token', '=', 'reservations.token')->on('orders.user_id', '=', 'reservations.user_id'))
            ->join('order_products as lines', fn ($join) => $join->on('lines.order_id', '=', 'orders.id')->on('lines.product_variant_id', '=', 'items.product_variant_id'))
            ->whereNotNull('items.batch_allocations')
            ->select('lines.id', 'items.batch_allocations')
            ->chunkById(500, function ($lines) {
                foreach ($lines as $line) {
                    DB::table('order_products')->where('id', $line->id)->update(['batch_allocations' => $line->batch_allocations]);
                }
            }, 'lines.id', 'id');
    }

    public function down(): void
    {
        $qatar = DB::table('warehouses')->where('country_code', 'QA')->soleValue('id');
        foreach (['stocks', 'batches', 'checkout_reservations', 'orders'] as $name) {
            if (DB::table($name)->where('warehouse_id', '!=', $qatar)->exists()) {
                throw new RuntimeException('Warehouse inventory already contains non-Qatar records.');
            }
        }

        DB::table('stocks')->chunkById(500, function ($stocks) {
            foreach ($stocks as $stock) {
                DB::table('stocks')->where('id', $stock->id)->update([
                    'quantity' => DB::table('batches')->where('product_variant_id', $stock->product_variant_id)->sum('quantity'),
                ]);
            }
        });
        Schema::table('stocks', function (Blueprint $table) {
            $table->dropUnique(['warehouse_id', 'product_variant_id']);
            $table->unique('product_variant_id');
        });
        Schema::table('batches', function (Blueprint $table) {
            $table->dropUnique(['warehouse_id', 'product_variant_id', 'batch_number']);
            $table->dropIndex('batches_warehouse_variant_expiry_index');
            $table->unique(['product_variant_id', 'batch_number']);
        });
        Schema::table('checkout_reservations', fn (Blueprint $table) => $table->dropIndex(['warehouse_id', 'status']));
        Schema::table('order_products', fn (Blueprint $table) => $table->dropColumn('batch_allocations'));
        foreach (['orders', 'checkout_reservations', 'batches', 'stocks'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropConstrainedForeignId('warehouse_id'));
        }
        Schema::table('warehouses', fn (Blueprint $table) => $table->dropColumn('timezone'));
    }
};
