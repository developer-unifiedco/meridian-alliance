<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('registration_country', 2)->nullable();
            $table->string('profile_country', 2)->nullable();
            $table->string('profile_area', 120)->nullable();
            $table->timestamp('profile_consented_at')->nullable();
            $table->timestamp('marketing_opted_in_at')->nullable();
            $table->timestamp('marketing_opted_out_at')->nullable();
        });

        Schema::table('discount_codes', function (Blueprint $table): void {
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
        });

        Schema::table('variant_market_prices', function (Blueprint $table): void {
            $table->timestamp('offer_starts_at')->nullable();
            $table->timestamp('offer_ends_at')->nullable();
        });

        Schema::create('storefront_activity', function (Blueprint $table): void {
            $table->id();
            $table->uuid('visitor');
            $table->string('country_code', 2);
            $table->string('event', 16);
            $table->json('details')->nullable();
            $table->timestamp('recorded_at');
            $table->index(['event', 'recorded_at', 'country_code']);
        });

        Schema::create('storefront_cart_activity', function (Blueprint $table): void {
            $table->uuid('visitor');
            $table->string('country_code', 2);
            $table->json('items');
            $table->unsignedSmallInteger('quantity');
            $table->string('checkout_key', 64)->nullable()->index();
            $table->timestamp('updated_at');
            $table->primary(['visitor', 'country_code']);
            $table->index(['updated_at', 'country_code']);
        });

        Schema::create('storefront_report_exports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('admin_id')->constrained()->cascadeOnDelete();
            $table->string('country_code', 2)->nullable();
            $table->date('from_date');
            $table->date('to_date');
            $table->timestamp('exported_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('storefront_report_exports');
        Schema::dropIfExists('storefront_cart_activity');
        Schema::dropIfExists('storefront_activity');
        Schema::table('variant_market_prices', fn (Blueprint $table) => $table->dropColumn(['offer_starts_at', 'offer_ends_at']));
        Schema::table('discount_codes', fn (Blueprint $table) => $table->dropColumn(['starts_at', 'ends_at']));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn([
            'registration_country', 'profile_country', 'profile_area', 'profile_consented_at',
            'marketing_opted_in_at', 'marketing_opted_out_at',
        ]));
    }
};
