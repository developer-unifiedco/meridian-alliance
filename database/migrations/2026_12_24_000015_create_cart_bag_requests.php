<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cart_bag_requests', function (Blueprint $table) {
            $table->foreignId('cart_id')->constrained()->cascadeOnDelete();
            $table->uuid('request_id');
            $table->primary(['cart_id', 'request_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('cart_bag_requests');
    }
};
