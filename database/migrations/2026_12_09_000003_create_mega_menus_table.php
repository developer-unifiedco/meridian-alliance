<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('mega_menus', function (Blueprint $table) {
            $table->id();
            $table->boolean('enabled')->default(false);
            $table->json('tabs')->nullable();
            $table->unsignedInteger('revision')->default(0);
            $table->timestamps();
        });
        DB::table('mega_menus')->insert(['id' => 1, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        Schema::dropIfExists('mega_menus');
    }
};
