<?php

use App\Constants\PaymentMethod;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->renameColumn('payment_method', 'legacy_payment_method');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->unsignedTinyInteger('payment_method')->nullable();
            $table->string('payment_proof_path')->nullable();
        });

        $methods = [
            PaymentMethod::UPI => ['upi'],
            PaymentMethod::CASH => ['cash'],
            PaymentMethod::COD => ['cod', 'cash on delivery', 'cash-on-delivery'],
            PaymentMethod::NET_BANKING => ['net banking', 'netbanking', 'net-banking'],
            PaymentMethod::WIRE_TRANSFER => ['wire transfer', 'wire-transfer'],
        ];

        foreach ($methods as $method => $names) {
            DB::table('orders')
                ->whereIn(DB::raw('LOWER(TRIM(legacy_payment_method))'), $names)
                ->update(['payment_method' => $method]);
        }
    }

    public function down(): void
    {
        foreach (PaymentMethod::labels() as $method => $label) {
            DB::table('orders')
                ->where('payment_method', $method)
                ->whereNull('legacy_payment_method')
                ->update(['legacy_payment_method' => $label]);
        }

        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['payment_method', 'payment_proof_path']);
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->renameColumn('legacy_payment_method', 'payment_method');
        });
    }
};
