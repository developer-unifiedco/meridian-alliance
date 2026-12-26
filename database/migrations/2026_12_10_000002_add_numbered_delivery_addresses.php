<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_addresses', function (Blueprint $table) {
            $table->string('pincode', 20)->nullable()->change();
            $table->string('state', 100)->nullable()->change();
            $table->string('zone_number', 10)->nullable();
            $table->string('street_number', 10)->nullable();
            $table->string('building_number', 10)->nullable();
            $table->string('unit', 50)->nullable();
        });
    }

    public function down(): void
    {
        DB::table('user_addresses')->whereNull('pincode')->update(['pincode' => '']);
        DB::table('user_addresses')->whereNull('state')->update(['state' => '']);

        Schema::table('user_addresses', function (Blueprint $table) {
            $table->string('pincode', 20)->nullable(false)->change();
            $table->string('state', 100)->nullable(false)->change();
            $table->dropColumn(['zone_number', 'street_number', 'building_number', 'unit']);
        });
    }
};
