<?php

namespace App\Http\Controllers\Admin;

use App\Catalogue\MarketPriceCopy;
use App\Http\Controllers\Controller;
use App\Models\Country;
use App\Models\Product;
use App\Support\DeliveryCountries;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use ResourceBundle;

class CountryController extends Controller
{
    private const array RATE_RULES = ['numeric', 'gt:0', 'max:10000000', 'decimal:0,12'];

    public function __construct(private readonly MarketPriceCopy $prices) {}

    public function index(Request $request): Response
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $countries = Country::query()->with('warehouse')->withExists('variantPrices')->get();
        $editing = $request->query('country');

        return Inertia::render('admin/countries', [
            'countries' => $countries->map(fn (Country $country) => [
                ...$country->shoppingOption(),
                'name_ar' => $country->name_ar,
                'active' => $country->is_active,
                'hasPrices' => (bool) $country->getAttribute('variant_prices_exists'),
                'warehouse' => $country->warehouse?->name,
            ])->sortBy('name')->values(),
            'editingCode' => is_string($editing) ? $countries->find($editing)?->code : null,
            'countryOptions' => DeliveryCountries::options(array_values(array_diff(DeliveryCountries::codes(), $countries->modelKeys()))),
            'currencyOptions' => $this->currencies(),
        ]);
    }

    public function previewPrices(Request $request): JsonResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $data = $request->validate([
            'code' => ['required', Rule::in(DeliveryCountries::codes())],
            'currency_code' => $this->rules()['currency_code'],
            'source_country' => ['required', 'string', 'different:code', 'exists:countries,code'],
            'rate' => ['required', ...self::RATE_RULES],
        ], [], ['source_country' => 'source market', 'rate' => 'exchange rate']);

        $source = Country::query()->findOrFail((string) $data['source_country']);

        return response()->json($this->prices->preview($source, $data['code'], $data['currency_code'], (string) $data['rate']));
    }

    public function store(Request $request): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $data = $request->validate([
            'code' => ['required', Rule::in(DeliveryCountries::codes()), Rule::unique('countries')],
            ...$this->rules(),
            ...$this->priceCopyRules(),
        ], [], $this->labels());

        if ($data['is_active']) {
            throw ValidationException::withMessages([
                'is_active' => 'Choose Hidden when adding a country. Set country pricing before making it available.',
            ]);
        }

        try {
            $copied = DB::transaction(function () use ($data): ?int {
                $copy = $data['price_copy'] ?? null;
                $source = $copy ? $this->lockSource($copy['source_country'], $data['code']) : null;
                $country = Country::create([
                    'code' => $data['code'],
                    'name_ar' => $data['name_ar'] ?? null,
                    'currency_code' => $data['currency_code'],
                    'is_active' => $data['is_active'],
                ]);
                $country->warehouse()->create(['name' => $data['warehouse_name']]);

                return $source ? $this->prices->apply($source, $country, (string) $copy['rate'], $copy['fingerprint']) : null;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['code' => 'This country is already configured.']);
        }

        if ($copied !== null) {
            return to_route('admin.countries.index', ['country' => $data['code']], 303)
                ->with('success', trans_choice('{1} Country added with :count copied price.|[2,*] Country added with :count copied prices.', $copied));
        }

        return to_route('admin.countries.index', status: 303)->with('success', 'Country and warehouse added.');
    }

    public function update(Request $request, Country $country): RedirectResponse
    {
        abort_unless($request->user('admin')?->is_active, 403);

        $data = $request->validate([...$this->rules(), ...$this->priceCopyRules()], [], $this->labels());

        $copied = DB::transaction(function () use ($country, $data): ?int {
            $current = Country::query()->lockForUpdate()->findOrFail($country->code);
            $copy = $data['price_copy'] ?? null;
            if ($copy && ($current->is_active || $data['is_active'])) {
                throw ValidationException::withMessages(['is_active' => 'Keep the country Hidden while copying prices.']);
            }
            $source = $copy ? $this->lockSource($copy['source_country'], $current->code) : null;
            if ($data['currency_code'] !== $current->currency_code
                && $current->variantPrices()->exists()) {
                throw ValidationException::withMessages([
                    'currency_code' => 'Remove this country’s existing product prices before changing its currency.',
                ]);
            }

            if ($data['is_active'] && ! $current->is_active && ! Product::query()->listedIn($current->code)->exists()) {
                throw ValidationException::withMessages([
                    'is_active' => 'List an active product with a price for this country before making it available.',
                ]);
            }

            $current->update(Arr::only($data, ['currency_code', 'is_active', 'name_ar']));
            $current->warehouse()->updateOrCreate([], ['name' => $data['warehouse_name']]);

            return $source ? $this->prices->apply($source, $current, (string) $copy['rate'], $copy['fingerprint']) : null;
        }, attempts: 3);

        if ($copied !== null) {
            return to_route('admin.countries.index', ['country' => $country->code], 303)
                ->with('success', trans_choice('{1} :count price copied.|[2,*] :count prices copied.', $copied));
        }

        return to_route('admin.countries.index', status: 303)->with('success', 'Country and warehouse saved.');
    }

    private function lockSource(string $sourceCode, string $destinationCode): Country
    {
        if ($sourceCode === $destinationCode) {
            throw ValidationException::withMessages(['price_copy.source_country' => 'Choose a different source market.']);
        }

        return Country::query()->lockForUpdate()->findOrFail($sourceCode);
    }

    /** @return array<string, list<string>> */
    private function priceCopyRules(): array
    {
        return [
            'price_copy' => ['sometimes', 'array:source_country,rate,fingerprint', 'required_array_keys:source_country,rate,fingerprint'],
            'price_copy.source_country' => ['required_with:price_copy', 'string', 'exists:countries,code'],
            'price_copy.rate' => ['required_with:price_copy', ...self::RATE_RULES],
            'price_copy.fingerprint' => ['required_with:price_copy', 'string', 'regex:/\A[0-9a-f]{64}\z/'],
        ];
    }

    /** @return array<string, string> */
    private function labels(): array
    {
        return [
            'code' => 'country',
            'currency_code' => 'currency',
            'is_active' => 'storefront availability',
            'price_copy.source_country' => 'source market',
            'price_copy.rate' => 'exchange rate',
            'price_copy.fingerprint' => 'price preview',
        ];
    }

    /** @return array<string, list<string|\Illuminate\Validation\Rules\In>> */
    private function rules(): array
    {
        return [
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:120'],
            'currency_code' => ['required', Rule::in(array_column($this->currencies(), 'value'))],
            'warehouse_name' => ['required', 'string', 'max:120'],
            'is_active' => ['required', 'boolean'],
        ];
    }

    /** @return list<array{value: string, label: string}> */
    private function currencies(): array
    {
        $options = [];
        foreach (ResourceBundle::create('en', 'ICUDATA-curr')->get('Currencies') as $code => $currency) {
            if (! in_array($code, ['XXX', 'XTS'], true)) {
                $options[] = ['value' => $code, 'label' => $code.' · '.$currency->get(1)];
            }
        }

        return $options;
    }
}
