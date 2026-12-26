<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('countries', fn (Blueprint $table) => $table->string('name_ar', 120)->nullable());
        Schema::table('delivery_areas', fn (Blueprint $table) => $table->string('name_ar', 120)->nullable());
    }

    public function down(): void
    {
        Schema::table('delivery_areas', fn (Blueprint $table) => $table->dropColumn('name_ar'));
        Schema::table('countries', fn (Blueprint $table) => $table->dropColumn('name_ar'));
    }
};
