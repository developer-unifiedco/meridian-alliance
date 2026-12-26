<?php

use App\Constants\AddressType;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_addresses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('pincode', 20);
            $table->string('city', 100);
            $table->string('state', 100);
            $table->string('flat', 50)->nullable();
            $table->string('house_number', 50)->nullable();
            $table->string('apartment', 100)->nullable();
            $table->string('area', 120)->nullable();
            $table->string('sector_or_village', 120)->nullable();
            $table->tinyInteger('address_type')->default(AddressType::HOME)->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_addresses');
    }
};
