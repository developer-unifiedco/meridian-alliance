<?php

use App\Models\ScentFamily;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('scent_families', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->char('name_key', 64)->unique();
            $table->timestamps();
        });

        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('scent_family_id')->nullable()->index()->constrained()->restrictOnDelete();
        });

        $familyIds = [];
        DB::table('products')->select('id', 'scent_family')
            ->whereNotNull('scent_family')->chunkById(500, function ($products) use (&$familyIds) {
                $assignments = [];
                foreach ($products as $product) {
                    $name = ScentFamily::displayName($product->scent_family);
                    if ($name === '') {
                        continue;
                    }

                    $key = ScentFamily::nameKey($name);
                    $familyId = $familyIds[$key] ??= DB::table('scent_families')->insertGetId([
                        'name' => $name,
                        'name_key' => $key,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                    $assignments[$familyId][] = $product->id;
                }

                foreach ($assignments as $familyId => $productIds) {
                    DB::table('products')->whereIn('id', $productIds)->update(['scent_family_id' => $familyId]);
                }
            });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('scent_family');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('scent_family', 120)->nullable();
        });

        DB::table('scent_families')->select('id', 'name')->chunkById(500, function ($families) {
            foreach ($families as $family) {
                DB::table('products')->where('scent_family_id', $family->id)->update(['scent_family' => $family->name]);
            }
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['scent_family_id']);
            $table->dropConstrainedForeignId('scent_family_id');
        });

        Schema::dropIfExists('scent_families');
    }
};
