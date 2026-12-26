<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_variants', fn (Blueprint $table) => $table->boolean('wholesale_enabled')->default(true));
        Schema::create('wholesale_quotes', function (Blueprint $table) {
            $table->id();
            $table->uuid('request_key')->unique();
            $table->ulid('reference')->unique();
            $table->char('request_hash', 64);
            $table->string('company', 120);
            $table->string('email', 254);
            $table->char('country_code', 2);
            $table->string('destination', 160)->nullable();
            $table->jsonb('items');
            $table->text('reply')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->foreignId('sent_by_admin_id')->nullable()->constrained('admins')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wholesale_quotes');
        Schema::table('product_variants', fn (Blueprint $table) => $table->dropColumn('wholesale_enabled'));
    }
};
