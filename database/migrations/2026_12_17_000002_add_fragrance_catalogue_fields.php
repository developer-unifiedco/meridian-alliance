<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('scent_family', 120)->nullable();
            $table->string('top_note', 180)->nullable();
            $table->string('heart_note', 180)->nullable();
            $table->string('base_note', 180)->nullable();
        });

        Schema::table('homepages', function (Blueprint $table) {
            $table->json('house_catalogue')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('homepages', function (Blueprint $table) {
            $table->dropColumn('house_catalogue');
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['scent_family', 'top_note', 'heart_note', 'base_note']);
        });
    }
};
