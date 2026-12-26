<?php

namespace App\Http\Controllers;

use App\Mail\WholesaleQuoteRequest;
use App\Models\WholesaleQuote;
use App\Support\DeliveryCountries;
use App\Support\StorefrontLocale;
use App\Wholesale\WholesaleCatalogue;
use App\Wholesale\WholesaleMail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class WholesaleQuoteController extends Controller
{
    public function catalogue(): JsonResponse
    {
        return response()->json([
            'groups' => WholesaleCatalogue::groups(),
            'countries' => DeliveryCountries::options(language: StorefrontLocale::language()),
            'contact' => config('services.meridian.wholesale_email'),
        ])->header('Cache-Control', 'no-store');
    }

    public function __invoke(Request $request): JsonResponse
    {
        $details = $request->validate([
            'request_key' => ['required', 'uuid'],
            'company' => ['required', 'string', 'max:120', 'not_regex:/[\r\n]/'],
            'country_code' => ['required', 'string', Rule::in(DeliveryCountries::codes())],
            'destination' => ['nullable', 'string', 'max:160', 'not_regex:/[\r\n]/'],
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:500'],
            'items.*' => ['required', 'array:sku,cartons,pack'],
            'items.*.sku' => ['required', 'string', 'distinct', 'max:64'],
            'items.*.cartons' => ['required', 'integer', 'between:1,999'],
            'items.*.pack' => ['required', 'string', 'max:100'],
        ]);
        $requestHash = hash('sha256', json_encode($details, JSON_THROW_ON_ERROR));
        $quote = WholesaleQuote::query()->useWritePdo()->where('request_key', $details['request_key'])->first();
        if ($quote !== null) {
            return $this->accepted($quote, $requestHash);
        }

        $variants = WholesaleCatalogue::query()->useWritePdo()->with(['product' => fn ($query) => $query->useWritePdo()])
            ->whereIn('sku', array_column($details['items'], 'sku'))->get()->keyBy('sku');
        $items = [];
        foreach ($details['items'] as $index => $line) {
            $variant = $variants->get($line['sku']);
            if ($variant === null) {
                throw ValidationException::withMessages(["items.{$index}.sku" => "{$line['sku']} is no longer available for wholesale."]);
            }
            $item = WholesaleCatalogue::item($variant);
            if ($line['pack'] !== $item['pack']) {
                throw ValidationException::withMessages(["items.{$index}.pack" => "The carton size for {$line['sku']} changed. Review the updated size and try again."]);
            }
            unset($item['brand'], $item['category'], $item['image']);
            $items[] = [...$item, 'cartons' => (int) $line['cartons']];
        }
        $quote = WholesaleQuote::query()->createOrFirst(
            ['request_key' => $details['request_key']],
            [
                'reference' => (string) Str::ulid(), 'request_hash' => $requestHash,
                'company' => $details['company'], 'country_code' => $details['country_code'],
                'destination' => $details['destination'] ?? null, 'email' => $details['email'], 'items' => $items,
            ],
        );

        if ($quote->wasRecentlyCreated && WholesaleMail::available()) {
            try {
                Mail::to(config('services.meridian.wholesale_email'))->send(new WholesaleQuoteRequest($quote));
            } catch (Throwable $error) {
                report($error);
            }
        }

        return $this->accepted($quote, $requestHash);
    }

    private function accepted(WholesaleQuote $quote, string $requestHash): JsonResponse
    {
        abort_unless(hash_equals($quote->request_hash, $requestHash), 409, 'Start a new request for changes to the quote list.');

        return response()->json(['accepted' => true, 'reference' => $quote->reference]);
    }
}
