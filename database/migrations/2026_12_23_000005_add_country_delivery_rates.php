<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('countries', function (Blueprint $table) {
            $table->boolean('delivery_enabled')->default(false);
            $table->decimal('delivery_fee', 9, 2)->nullable();
            $table->decimal('free_delivery_threshold', 9, 2)->nullable();
            $table->unsignedSmallInteger('delivery_min_days')->nullable();
            $table->unsignedSmallInteger('delivery_max_days')->nullable();
        });

        Schema::create('delivery_areas', function (Blueprint $table) {
            $table->id();
            $table->string('country_code', 2);
            $table->string('match_key', 120);
            $table->string('name', 120);
            $table->decimal('fee', 9, 2);
            $table->unique(['country_code', 'match_key']);
            $table->foreign('country_code')->references('code')->on('countries')->cascadeOnDelete();
        });

        Schema::table('user_addresses', fn (Blueprint $table) => $table->string('delivery_area_key', 120)->nullable());
        Schema::table('orders', function (Blueprint $table) {
            $table->string('currency_code', 3)->default('QAR');
            $table->index(['currency_code', 'created_at']);
        });

        $settings = DB::table('site_settings')->where('id', 1)->first();
        if ($settings) {
            DB::table('countries')->where('code', 'QA')->update([
                'delivery_enabled' => true,
                'delivery_fee' => $settings->delivery_fee,
                'free_delivery_threshold' => $settings->free_delivery_threshold,
                'delivery_min_days' => $settings->delivery_min_days,
                'delivery_max_days' => $settings->delivery_max_days,
            ]);
        }
    }

    public function down(): void
    {
        if (DB::table('orders')->where('currency_code', '!=', 'QAR')->exists()
            || DB::table('delivery_areas')->exists()
            || DB::table('countries')->where('code', '!=', 'QA')->where('delivery_enabled', true)->exists()) {
            throw new RuntimeException('Export the country delivery settings and orders before rolling back this migration.');
        }

        $qatar = DB::table('countries')->where('code', 'QA')->first();
        if ($qatar) {
            DB::table('site_settings')->where('id', 1)->update([
                'delivery_fee' => $qatar->delivery_fee ?? 0,
                'free_delivery_threshold' => $qatar->free_delivery_threshold,
                'delivery_min_days' => $qatar->delivery_min_days,
                'delivery_max_days' => $qatar->delivery_max_days,
            ]);
        }

        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['currency_code', 'created_at']);
            $table->dropColumn('currency_code');
        });
        Schema::table('user_addresses', fn (Blueprint $table) => $table->dropColumn('delivery_area_key'));
        Schema::dropIfExists('delivery_areas');
        Schema::table('countries', fn (Blueprint $table) => $table->dropColumn([
            'delivery_enabled', 'delivery_fee', 'free_delivery_threshold', 'delivery_min_days', 'delivery_max_days',
        ]));
    }
};
