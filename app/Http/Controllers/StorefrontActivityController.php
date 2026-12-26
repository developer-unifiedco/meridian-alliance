<?php

namespace App\Http\Controllers;

use App\Support\ShoppingCountry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

final class StorefrontActivityController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $data = $request->validate([
            'visitor' => ['required', 'uuid'],
            'event' => ['required', Rule::in(['visit', 'view', 'search', 'cart', 'withdraw'])],
            'product' => ['required_if:event,view', 'nullable', 'string', 'max:48', 'regex:/\A(?:catalogue:[1-9][0-9]*|MA-[A-Z0-9]+(?:-[A-Z0-9]+)*)\z/'],
            'query' => ['nullable', 'string', 'max:120'],
            'items' => ['present_if:event,cart', 'array', 'list', 'max:100'],
            'items.*' => ['required', 'array:product,variant,quantity'],
            'items.*.product' => ['required', 'integer', 'min:1'],
            'items.*.variant' => ['nullable', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'integer', 'between:1,99'],
        ]);
        $visitor = $data['visitor'];
        $revoked = 'storefront-activity:revoked:'.$visitor;
        if ($data['event'] === 'withdraw') {
            Cache::put($revoked, true, now()->addDays(7));
            DB::transaction(function () use ($visitor): void {
                DB::table('storefront_activity')->where('visitor', $visitor)->delete();
                DB::table('storefront_cart_activity')->where('visitor', $visitor)->delete();
            });

            return response()->noContent();
        }

        if (Cache::has($revoked)) {
            return response()->noContent();
        }

        $country = ShoppingCountry::fromRequest($request)->current?->code;
        if ($country === null) {
            return response()->noContent();
        }

        if ($data['event'] === 'cart') {
            $items = $data['items'];
            $key = ['visitor' => $visitor, 'country_code' => $country];
            if ($items === []) {
                DB::table('storefront_cart_activity')->where($key)->delete();
            } else {
                $contents = json_encode(array_map(fn (array $item) => [
                    (int) $item['product'], isset($item['variant']) ? (int) $item['variant'] : null, (int) $item['quantity'],
                ], $items), JSON_THROW_ON_ERROR);
                DB::table('storefront_cart_activity')->upsert([[
                    ...$key, 'items' => $contents, 'quantity' => array_sum(array_column($items, 'quantity')), 'updated_at' => now(),
                ]], ['visitor', 'country_code'], ['items', 'quantity', 'updated_at']);
            }

            return response()->noContent();
        }

        $details = match ($data['event']) {
            'view' => ['product' => $data['product']],
            'search' => ['terms' => $this->catalogueTerms($data['query'] ?? '')],
            default => null,
        };
        DB::table('storefront_activity')->insert([
            'visitor' => $visitor,
            'country_code' => $country,
            'event' => $data['event'],
            'details' => $details === null ? null : json_encode($details, JSON_THROW_ON_ERROR),
            'recorded_at' => now(),
        ]);

        return response()->noContent();
    }

    private function catalogueTerms(string $query): array
    {
        if ($query === '') {
            return [];
        }

        $words = Cache::remember('storefront-activity:catalogue-words', now()->addMinutes(30), function (): array {
            $words = [];
            foreach (['products', 'categories', 'brands'] as $table) {
                foreach (DB::table($table)->where('is_active', true)->select('name')->cursor() as $record) {
                    foreach ($this->tokens($record->name) as $word) {
                        $words[$word] = true;
                    }
                }
            }

            return $words;
        });

        return array_values(array_unique(array_filter($this->tokens($query), fn (string $word) => isset($words[$word]))));
    }

    private function tokens(string $text): array
    {
        preg_match_all('/\p{L}{2,32}/u', Str::lower($text), $matches);

        return $matches[0];
    }
}
