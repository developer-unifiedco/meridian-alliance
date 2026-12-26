<?php

namespace App\Http\Controllers;

use App\Checkout\CheckoutOrders;
use App\Checkout\CheckoutReservations;
use App\Checkout\DeliveryRates;
use App\Checkout\DemoCheckoutPayment;
use App\Checkout\HostedCheckoutPayment;
use App\Checkout\PaymentOptions;
use App\Constants\AddressType;
use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Homepage\Catalogue;
use App\Http\Responses\CustomerSignInPrompt;
use App\Inventory\RetailAvailability;
use App\Jobs\SettleDemoCheckout;
use App\Models\CheckoutReservation;
use App\Models\Country;
use App\Models\Order;
use App\Models\SiteSettings;
use App\Models\User;
use App\Models\UserAddress;
use App\Support\DeliveryAddressData;
use App\Support\DeliveryCountries;
use App\Support\OrderNumber;
use App\Support\ShoppingCountry;
use App\Support\StorefrontLocale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * @phpstan-type CheckoutLine array{variantId: int, productName: string, variantName: string, brand: string, image: string, sku: string, quantity: int, price: float, unitAmount: int, href: string}
 */
class CheckoutController extends Controller
{
    private const string DEMO_OTP = '123456';

    public function __construct(
        private CheckoutReservations $reservations,
        private DemoCheckoutPayment $payment,
        private CheckoutOrders $checkoutOrders,
        private HostedCheckoutPayment $online,
        private PaymentOptions $paymentOptions,
    ) {}

    public function start(Request $request): Response
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'list', 'min:1', 'max:100'],
            'items.*' => ['required', 'array:variantId,quantity'],
            'items.*.variantId' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99'],
            'from_bag' => ['sometimes', 'boolean'],
            'analytics_visitor' => ['nullable', 'uuid'],
            'bag_quote' => [Rule::requiredIf($request->boolean('from_bag')), 'array:country,currency,prices'],
            'bag_quote.country' => ['required_with:bag_quote', 'string', 'size:2'],
            'bag_quote.currency' => ['sometimes', 'required', 'string', 'size:3'],
            'bag_quote.prices' => ['required_with:bag_quote', 'array', 'max:100'],
            'bag_quote.prices.*' => ['required', 'integer', 'min:0'],
        ]);
        $market = ShoppingCountry::fromRequest($request)->current;
        if (! $market?->canDeliver() || $this->paymentOptions->forCountry($market) === []) {
            throw ValidationException::withMessages(['items' => 'Checkout is currently unavailable for this shopping country.']);
        }
        $bagQuote = $validated['bag_quote'] ?? null;
        if ($bagQuote && ($bagQuote['country'] !== $market->code || ($bagQuote['currency'] ?? $market->currency_code) !== $market->currency_code)) {
            throw ValidationException::withMessages(['items' => 'Your shopping country changed. Review the updated bag before checkout.']);
        }
        $customer = $request->user('web');
        $oldToken = $request->session()->get('checkout.number');
        $oldHold = $customer && $oldToken ? $this->reservations->forCustomer($customer, $oldToken) : null;
        $lines = $this->availableLines(collect($validated['items']), $market->code, ownReservation: $oldHold?->canPay() ? $oldHold->id : null);
        if ($lines->count() !== count($validated['items'])) {
            throw ValidationException::withMessages(['items' => 'Some items are unavailable in this country. Review your bag and try again.']);
        }
        if ($bagQuote && (count($bagQuote['prices']) !== $lines->count() || $lines->contains(
            fn (array $line) => (int) ($bagQuote['prices'][$line['variantId']] ?? -1) !== $line['unitAmount'],
        ))) {
            throw ValidationException::withMessages(['items' => 'A price changed. Review the updated bag before checkout.']);
        }

        if ($customer && $oldToken) {
            $this->reservations->release($customer, $oldToken);
        }

        $token = $this->newCheckoutToken();
        if ($request->boolean('from_bag') && filled($validated['analytics_visitor'] ?? null)) {
            try {
                DB::table('storefront_cart_activity')->where('visitor', $validated['analytics_visitor'])
                    ->where('country_code', $market->code)->update(['checkout_key' => hash('sha256', $token)]);
            } catch (Throwable $error) {
                report($error);
            }
        }
        $request->session()->put('checkout', [
            'items' => $validated['items'],
            'number' => $token,
            'from_bag' => $request->boolean('from_bag'),
            'country_code' => $market->code,
        ]);

        if (! $customer) {
            return CustomerSignInPrompt::forCheckout($request);
        }

        $this->reservations->reserve($customer, $token, collect($validated['items']), $market->code);

        return to_route('checkout.show', status: 303);
    }

    public function show(Request $request): Response
    {
        $items = collect((array) $request->session()->get('checkout.items', []));
        $customer = $request->user('web');
        if ($items->isEmpty() || ! $customer) {
            if ($items->isNotEmpty() && ! $customer) {
                if (in_array(config('auth.customer_mode'), ['local', 'both'], true)) {
                    return redirect()->guest(route('login'));
                }
                $request->session()->put('url.intended', route('checkout.show'));
                Inertia::flash('customerSignIn', ['checkout' => true, 'error' => null]);
            }

            return Inertia::render('checkout-bag')->toResponse($request)
                ->header('Cache-Control', 'private, no-store');
        }

        $token = $request->session()->get('checkout.number') ?? $this->newCheckoutToken();
        $request->session()->put('checkout.number', $token);
        $reservation = $this->reservations->forCustomer($customer, $token);
        $order = $this->orderForCheckout($customer, $token);

        if (! $order && $this->checkoutCountry($request) !== ShoppingCountry::fromRequest($request)->current?->code) {
            $this->reservations->release($customer, $token);
            $request->session()->forget('checkout');

            return to_route('products');
        }

        if (! $reservation && ! $order) {
            $reservation = $this->reservations->reserve($customer, $token, $items, $this->checkoutCountry($request));
        }

        if ($order?->payment_method === PaymentMethod::TEST_CARD
            && $reservation?->status === CheckoutReservation::PENDING && $reservation->payment_due_at?->isPast()) {
            $this->payment->settle($reservation->id);
            $reservation->refresh();
            $order = $this->orderForCheckout($customer, $token);
        }

        if ($order && ($order->cancellation_reason !== null || $order->delivery_failed_at !== null
            || in_array($order->payment_status, [PaymentStatus::PAID, PaymentStatus::TEST_PAID], true)
            || ($order->payment_method === PaymentMethod::COD && OrderStatus::awaitsShipment($order->status)))) {
            return $this->orderReceipt($request, $order, $token);
        }

        $settings = SiteSettings::query()->useWritePdo()->findOrFail(1);
        $country = Country::query()->with('deliveryAreas')->findOrFail($this->checkoutCountry($request));
        $addresses = $customer->addresses()->latest('id')->get()
            ->map(fn (UserAddress $address) => $this->addressData($address, $country));
        $addressId = $request->session()->get('checkout.address_id');
        $address = $addresses->firstWhere('id', $addressId)
            ?? $addresses->first(fn (array $candidate) => $candidate['deliveryIssue'] === null && $candidate['complete'])
            ?? $addresses->firstWhere('country_code', $country->code)
            ?? $addresses->first();
        $confirmed = $address && $address['deliveryIssue'] === null && $address === $request->session()->get('checkout.shipping');
        $stage = match (true) {
            $reservation?->status === CheckoutReservation::FAILED => 'failed',
            $order?->payment_method === PaymentMethod::ONLINE && $order->payment_status === PaymentStatus::PENDING => 'online',
            $reservation?->status === CheckoutReservation::PENDING => $reservation->verified_at ? 'processing' : 'otp',
            $reservation === null => 'unavailable',
            ! $reservation->canPay() => 'expired',
            ! $confirmed || $request->query('step') === 'delivery' => 'delivery',
            default => 'card',
        };
        $summary = $this->checkoutSummary($items, $settings, $country, $address, $reservation?->id, $request->session()->get('checkout.discount_code'));
        if ($order === null && $summary['unavailableCount'] > 0) {
            $stage = 'unavailable';
        }
        if ($order) {
            $tax = $order->taxDetails();
            $summary = [...$summary,
                'currency' => $order->currency_code,
                'deliveryArea' => $order->shipping_address['delivery_area'] ?? null,
                'discountCode' => $order->discount_code,
                'discountAmount' => (int) round((float) $order->discount_amount * 1000),
                'subtotal' => (int) round((float) $order->subtotal * 1000),
                'deliveryAmount' => (int) round((float) $order->shipping_amount * 1000),
                'tax' => $tax === null ? null : [...$tax, 'amount' => (int) round((float) $tax['amount'] * 1000)],
                'total' => (int) round((float) $order->total_amount * 1000),
                'freeDeliveryThreshold' => $order->free_delivery_threshold,
                'deliveryEstimate' => ['min' => $order->delivery_min_days, 'max' => $order->delivery_max_days],
            ];
        }

        return Inertia::render('checkout', [
            ...$summary,
            'orderNumber' => $token,
            'stage' => $stage,
            'reservationExpiresAt' => $reservation?->canPay() ? $reservation->expires_at->getTimestampMs() : null,
            'serverTime' => now()->getTimestampMs(),
            'processingDelay' => $stage === 'processing' ? max(0, $reservation->payment_due_at->getTimestampMs() - now()->getTimestampMs()) : null,
            'paymentOptions' => $summary['total'] === 0 ? [['value' => 'free', 'label' => 'No payment required']] : $this->paymentOptions->forCountry($country),
            'onlinePaymentUrl' => $stage === 'online' && $reservation?->payment_due_at?->isFuture()
                ? ($order->transactions()->where('gateway', PaymentGateway::MYFATOORAH)->first()?->payload['url'] ?? null)
                : null,
            'onlineStatusUrl' => $stage === 'online' ? route('checkout.online.return', ['orderNumber' => $order->order_number], false) : null,
            'demoCode' => $stage === 'otp' ? self::DEMO_OTP : null,
            'orderUrl' => $order ? route('customer.orders.show', ['orderNumber' => $order->order_number], false) : null,
            'customer' => [
                'name' => $customer->name,
                'phone' => $customer->phone,
            ],
            'addresses' => $addresses,
            'selectedAddress' => $address,
            'addressTypes' => array_values(AddressType::labels()),
            'deliveryCountries' => [['value' => $country->code, 'label' => $country->shoppingOption(localized: true)['name']]],
            'deliveryAreas' => DeliveryRates::areaOptions($country),
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function release(Request $request): Response
    {
        $this->reservations->release($request->user('web'), $this->checkoutToken($request));

        return response()->noContent();
    }

    public function restart(Request $request): RedirectResponse
    {
        $token = $this->checkoutToken($request);
        $items = $this->sessionItems($request, $token);
        $customer = $request->user('web');
        $reservation = $this->reservations->forCustomer($customer, $token);

        if ($reservation?->canPay() || $reservation?->status === CheckoutReservation::PENDING
            || $reservation?->status === CheckoutReservation::CONSUMED) {
            return to_route('checkout.show', status: 303);
        }

        if ($this->checkoutCountry($request) !== ShoppingCountry::fromRequest($request)->current?->code) {
            $request->session()->forget('checkout');

            return to_route('products', status: 303);
        }

        $newToken = $this->newCheckoutToken();
        $request->session()->put('checkout.number', $newToken);
        $request->session()->forget('checkout.shipping');
        $this->reservations->reserve($customer, $newToken, $items, $this->checkoutCountry($request));

        return to_route('checkout.show', status: 303);
    }

    public function saveAddress(Request $request, ?int $id = null): RedirectResponse
    {
        $this->pendingCheckout($request);
        $profile = Country::query()->with('deliveryAreas')->findOrFail($this->checkoutCountry($request));
        $country = $profile->code;
        $request->mergeIfMissing(['country_code' => $country]);
        if ($request->input('country_code') !== $country) {
            throw ValidationException::withMessages(['country_code' => 'Choose an address in the shopping country for this checkout.']);
        }
        if (! $profile->canDeliver()) {
            throw ValidationException::withMessages(['country_code' => 'Delivery is currently unavailable in this country.']);
        }

        $areas = DeliveryRates::areaOptions($profile);
        $validated = $request->validate([
            ...DeliveryAddressData::rules($country),
            'delivery_area_key' => $areas
                ? ['required', 'string', Rule::in(array_column($areas, 'value'))]
                : ['exclude'],
        ], DeliveryAddressData::messages(), [
            'city' => 'city or municipality',
            'delivery_area_key' => 'delivery area',
        ]);

        $addressFields = [
            ...array_fill_keys(['zone_number', 'street_number', 'building_number', 'address_line', 'state', 'pincode', 'unit', 'landmark', 'delivery_area_key'], null),
            ...$validated,
            'area' => StorefrontLocale::text($profile->deliveryAreas->firstWhere('match_key', $validated['delivery_area_key'] ?? null), 'name'),
            'address_type' => array_search($validated['address_type'], AddressType::labels(), true),
        ];
        if ($country === DeliveryCountries::QATAR) {
            $addressFields['address_line'] = null;
            $addressFields['state'] = null;
        } else {
            $addressFields['zone_number'] = null;
            $addressFields['street_number'] = null;
            $addressFields['building_number'] = null;
        }

        $addresses = $request->user('web')->addresses();
        if ($id === null) {
            $address = $addresses->updateOrCreate(
                Arr::except($addressFields, ['recipient_name', 'phone', 'landmark']),
                Arr::only($addressFields, ['recipient_name', 'phone', 'landmark']),
            );
        } else {
            $address = $addresses->findOrFail($id);
            $address->update($addressFields);
        }

        $request->session()->put('checkout.address_id', $address->id);
        $request->session()->forget('checkout.shipping');

        return to_route('checkout.show', status: 303);
    }

    public function delivery(Request $request): RedirectResponse
    {
        $this->pendingCheckout($request);
        $data = $request->validate([
            'address_id' => ['required', 'integer', 'min:1'],
            'confirm' => ['required', 'boolean'],
        ]);
        $country = Country::query()->with('deliveryAreas')->findOrFail($this->checkoutCountry($request));
        $address = $this->addressData($request->user('web')->addresses()->findOrFail($data['address_id']), $country);
        if ($request->boolean('confirm')) {
            if ($address['deliveryIssue'] !== null) {
                throw ValidationException::withMessages(['address_id' => $address['deliveryIssue']]);
            }
            if (! $address['complete']) {
                throw ValidationException::withMessages(['address_id' => $address['phoneError'] ?? 'Complete the delivery address before continuing.']);
            }
        }

        $request->session()->put('checkout.address_id', $address['id']);
        $request->session()->forget('checkout.shipping');
        if ($request->boolean('confirm')) {
            $request->session()->put('checkout.shipping', $address);
        }

        return to_route('checkout.show', status: 303);
    }

    public function startDemo(Request $request): Response
    {
        return $this->beginPayment($request, 'demo');
    }

    public function place(Request $request): Response
    {
        $data = $request->validate(['method' => ['required', Rule::in(['cod', 'online', 'free'])]]);

        return $this->beginPayment($request, $data['method']);
    }

    public function discount(Request $request): RedirectResponse
    {
        $this->pendingCheckout($request);
        $data = $request->validate(['code' => ['present', 'nullable', 'string', 'max:32', 'regex:/\A[A-Z0-9][A-Z0-9_-]*\z/iD']]);
        $code = strtoupper($data['code'] ?? '');
        if ($code === '') {
            $request->session()->forget('checkout.discount_code');

            return to_route('checkout.show', status: 303);
        }

        $countryCode = $this->checkoutCountry($request);
        $reservation = $this->reservations->forCustomer($request->user('web'), $this->checkoutToken($request));
        $lines = $this->availableLines($this->sessionItems($request, $reservation->token), $countryCode, ownReservation: $reservation->id);
        $discount = Country::findOrFail($countryCode)->discountCodes()->where('code', $code)->first();
        if (! $discount?->amount($this->subtotal($lines))) {
            throw ValidationException::withMessages(['code' => 'This discount code is unavailable for your country or subtotal.']);
        }

        $request->session()->put('checkout.discount_code', $code);

        return to_route('checkout.show', status: 303);
    }

    private function beginPayment(Request $request, string $method): Response
    {
        $token = $this->checkoutToken($request);
        $items = $this->sessionItems($request, $token);
        $customer = $request->user('web');
        $quote = $request->validate([
            'subtotal' => ['required', 'integer', 'min:0'],
            'delivery_amount' => ['required', 'integer', 'min:0'],
            'currency' => ['sometimes', 'required', 'string', 'size:3'],
            'tax_amount' => ['sometimes', 'required', 'integer', 'min:0'],
            'discount_amount' => ['sometimes', 'required', 'integer', 'min:0'],
            'discount_code' => ['nullable', 'string', 'max:32'],
        ]);

        $order = DB::transaction(function () use ($request, $customer, $token, $items, $quote, $method): ?Order {
            $reservation = $this->lockedReservation($customer, $token);
            if ($reservation?->status === CheckoutReservation::PENDING || $reservation?->status === CheckoutReservation::CONSUMED) {
                return null;
            }
            $this->requireHold($reservation);

            $settings = SiteSettings::query()->sharedLock()->findOrFail(1);
            $countryCode = $this->checkoutCountry($request);
            $market = ShoppingCountry::fromRequest($request)->current;
            if (! $market || $market->warehouse?->id !== $reservation->warehouse_id || $market->code !== $countryCode) {
                throw ValidationException::withMessages(['payment' => 'Your shopping country changed. Return to your bag to start a new checkout.']);
            }
            $country = Country::query()->sharedLock()->with('deliveryAreas')->findOrFail($countryCode);
            $shipping = $request->session()->get('checkout.shipping');
            $address = $shipping ? $customer->addresses()->lockForUpdate()->find($shipping['id']) : null;
            $currentAddress = $address ? $this->addressData($address, $country) : null;
            if (! $currentAddress || $shipping !== $currentAddress || $currentAddress['deliveryIssue'] !== null || ! $currentAddress['complete']) {
                $request->session()->forget('checkout.shipping');
                throw ValidationException::withMessages([
                    'payment' => $currentAddress['deliveryIssue'] ?? 'Review and confirm your delivery address before paying.',
                ]);
            }

            $this->reservations->lockVariants($items->pluck('variantId'));
            $summary = $this->checkoutSummary($items, $settings, $country, $currentAddress, $reservation?->id, $request->session()->get('checkout.discount_code'));
            if ($summary['unavailableCount'] > 0) {
                throw ValidationException::withMessages(['payment' => 'Some items are no longer available. Update your bag and try again.']);
            }
            if ($summary['deliveryAmount'] === null || ($quote['currency'] ?? $summary['currency']) !== $summary['currency']
                || (int) $quote['subtotal'] !== $summary['subtotal']
                || (int) $quote['delivery_amount'] !== $summary['deliveryAmount']
                || (int) ($quote['discount_amount'] ?? 0) !== $summary['discountAmount']
                || ($quote['discount_code'] ?? null) !== $summary['discountCode']
                || (int) ($quote['tax_amount'] ?? 0) !== ($summary['tax']['amount'] ?? 0)) {
                throw ValidationException::withMessages(['payment' => 'Your total has changed. Review the updated amount before continuing.']);
            }
            if ($summary['total'] > 9999999999) {
                throw ValidationException::withMessages(['payment' => 'Your order exceeds the order limit. Reduce the quantities in your bag and try again.']);
            }

            $this->requireHold($reservation);
            $available = $summary['total'] === 0 ? ['free'] : array_column($this->paymentOptions->forCountry($country), 'value');
            if (! in_array($method, $available, true)) {
                throw ValidationException::withMessages(['payment' => 'Choose an available payment method for this order.']);
            }

            if ($method === 'demo') {
                $this->payment->start($reservation, $customer, $shipping, $summary);

                return null;
            }

            [$paymentMethod, $gateway, $prefix] = match ($method) {
                'online' => [PaymentMethod::ONLINE, PaymentGateway::MYFATOORAH, 'ONLINE'],
                'cod' => [PaymentMethod::COD, PaymentGateway::COD, 'COD'],
                'free' => [PaymentMethod::COMPLIMENTARY, null, 'FREE'],
            };
            $order = $this->checkoutOrders->create($reservation, $customer, $shipping, $summary, $paymentMethod, $gateway, $prefix);
            if ($method === 'online') {
                $reservation->update([
                    'status' => CheckoutReservation::PENDING,
                    'payment_due_at' => now()->addMinutes(HostedCheckoutPayment::INVOICE_MINUTES),
                ]);
            } else {
                if (! $this->checkoutOrders->allocate($reservation, $order)) {
                    throw ValidationException::withMessages(['payment' => 'Some items are no longer available. Update your bag and try again.']);
                }
                $this->checkoutOrders->confirm($order, $method === 'cod' ? PaymentStatus::UNPAID : PaymentStatus::PAID);
            }

            return $order;
        }, attempts: 3);

        if ($order && $method === 'online') {
            return Inertia::location($this->online->open($order));
        }

        return to_route('checkout.show', status: 303);
    }

    public function onlineReturn(Request $request, string $orderNumber): RedirectResponse
    {
        $order = $request->user('web')->orders()->where('order_number', $orderNumber)
            ->where('payment_method', PaymentMethod::ONLINE)->firstOrFail();
        $transaction = $order->transactions()->where('gateway', PaymentGateway::MYFATOORAH)
            ->where('status', TransactionStatus::PENDING)->whereNotNull('provider_invoice_id')->first();
        if ($transaction) {
            try {
                $this->online->refresh($transaction);
            } catch (Throwable $exception) {
                report($exception);
                if ($request->session()->get('checkout.number') === $order->checkout_token) {
                    return to_route('checkout.show', status: 303)->withErrors(['payment' => 'The payment status is still being checked. Try again shortly.']);
                }
            }
            $order->refresh();
        }
        if ($request->session()->get('checkout.number') === $order->checkout_token) {
            return to_route('checkout.show', status: 303);
        }

        return to_route('customer.orders.show', ['orderNumber' => $order->order_number], 303);
    }

    public function verifyDemo(Request $request): RedirectResponse
    {
        $token = $this->checkoutToken($request);
        $this->sessionItems($request, $token);
        $customer = $request->user('web');

        DB::transaction(function () use ($request, $customer, $token): void {
            $reservation = $this->lockedReservation($customer, $token);
            if ($this->orderForCheckout($customer, $token)?->payment_method !== PaymentMethod::TEST_CARD) {
                throw ValidationException::withMessages(['payment' => 'This checkout is not using the test card.']);
            }
            if ($reservation?->verified_at) {
                return;
            }
            if ($reservation?->status !== CheckoutReservation::PENDING || ! $reservation->payment_due_at?->isFuture()) {
                throw ValidationException::withMessages(['payment' => 'The payment session is unavailable. Review checkout to try again.']);
            }
            $request->validate(['code' => ['required', 'string', Rule::in([self::DEMO_OTP])]], [
                'code.in' => 'Enter the demo code 123456.',
            ]);
            $ready = now()->addSeconds(2);
            $reservation->update(['verified_at' => now(), 'payment_due_at' => $ready]);
            SettleDemoCheckout::dispatch($reservation->id)->onQueue('checkout-payments')->delay($ready)->afterCommit();
        }, attempts: 3);

        return to_route('checkout.show', status: 303);
    }

    public function completeDemo(Request $request): RedirectResponse
    {
        $token = $this->checkoutToken($request);
        $customer = $request->user('web');
        if ($reservation = $this->reservations->forCustomer($customer, $token)) {
            $this->payment->settle($reservation->id);
        }

        $order = $this->orderForCheckout($customer, $token);
        if ($order && ($order->cancellation_reason !== null || $order->delivery_failed_at !== null
            || in_array($order->payment_status, [PaymentStatus::PAID, PaymentStatus::TEST_PAID], true)
            || ($order->payment_method === PaymentMethod::COD && OrderStatus::awaitsShipment($order->status)))) {
            return $this->orderReceipt($request, $order, $token);
        }
        $this->sessionItems($request, $token);

        return to_route('checkout.show', status: 303);
    }

    private function lockedReservation(User $customer, string $token): ?CheckoutReservation
    {
        return CheckoutReservation::query()->where('user_id', $customer->id)
            ->where('token', $token)->lockForUpdate()->first();
    }

    private function requireHold(?CheckoutReservation $reservation): void
    {
        if (! $reservation?->canPay()) {
            throw ValidationException::withMessages(['checkout' => 'Your stock hold ended. Start a new checkout to continue.']);
        }
    }

    private function sessionItems(Request $request, string $token): Collection
    {
        $items = collect((array) $request->session()->get('checkout.items', []));
        if ($items->isEmpty() || $request->session()->get('checkout.number') !== $token) {
            throw ValidationException::withMessages(['checkout' => 'Start a new checkout from your bag or a product page.']);
        }

        return $items;
    }

    private function pendingCheckout(Request $request): void
    {
        $token = $this->checkoutToken($request);
        $this->sessionItems($request, $token);
        if ($this->checkoutCountry($request) !== ShoppingCountry::fromRequest($request)->current?->code) {
            throw ValidationException::withMessages(['checkout' => 'Your shopping country changed. Start a new checkout from your bag.']);
        }
        $this->requireHold($this->reservations->forCustomer($request->user('web'), $token));
    }

    private function checkoutCountry(Request $request): string
    {
        return $request->session()->get('checkout.country_code', DeliveryCountries::QATAR);
    }

    private function checkoutSummary(Collection $items, SiteSettings $settings, Country $country, ?array $address, ?int $reservationId, ?string $code = null): array
    {
        $lines = $this->availableLines($items, $country->code, includeSummary: true, ownReservation: $reservationId);
        $subtotal = $this->subtotal($lines);
        $discount = $code ? $country->discountCodes()->where('code', $code)->first() : null;
        $discountAmount = $discount?->amount($subtotal) ?? 0;
        $net = $subtotal - $discountAmount;
        $rate = $address && $address['complete'] ? DeliveryRates::rate($country, $address) : null;
        $deliveryAmount = $rate ? DeliveryRates::amount($country, $rate['fee'], $net) : null;
        $tax = $settings->taxForSubtotal($net);

        return [
            'items' => $lines->all(),
            'unavailableCount' => $items->count() - $lines->count(),
            'currency' => $country->currency_code,
            'subtotal' => $subtotal,
            'deliveryAmount' => $deliveryAmount,
            'discountCode' => $discountAmount > 0 ? $discount->code : null,
            'discountAmount' => $discountAmount,
            'deliveryArea' => $rate['area'] ?? null,
            'tax' => $tax,
            'total' => $deliveryAmount === null ? null : $net + $deliveryAmount + ($tax['amount'] ?? 0),
            'freeDeliveryThreshold' => $country->canDeliver() ? $country->free_delivery_threshold : null,
            'deliveryEstimate' => $rate ? ['min' => $country->delivery_min_days, 'max' => $country->delivery_max_days] : ['min' => null, 'max' => null],
        ];
    }

    private function addressData(UserAddress $address, Country $profile): array
    {
        $country = $address->country_code ?? DeliveryCountries::QATAR;
        $selection = $address->delivery_area_key;
        $fields = [
            ...$address->only(UserAddress::DISPLAY_FIELDS),
            'country_code' => $country,
            'pincode' => $country === DeliveryCountries::QATAR ? null : $address->pincode,
            'address_type' => AddressType::label($address->address_type),
            'delivery_area_key' => $selection,
        ];
        $rate = DeliveryRates::rate($profile, $fields);
        $validator = Validator::make($fields, DeliveryAddressData::rules($country));
        $complete = $validator->passes();

        return [
            'id' => $address->id,
            ...$fields,
            'country_name' => DeliveryCountries::name($country),
            'complete' => $complete,
            'phoneError' => $validator->errors()->first('phone') ?: null,
            'delivery_area' => $rate['area'] ?? null,
            'deliveryIssue' => match (true) {
                $country !== $profile->code => 'Choose an address in the shopping country for this checkout.',
                ! $profile->canDeliver() => 'Delivery is currently unavailable in this country.',
                $country !== DeliveryCountries::QATAR && $rate === null => 'Edit this address to choose a supported delivery area.',
                $country === DeliveryCountries::QATAR && $rate === null && filled($fields['zone_number']) => 'Delivery is unavailable in this zone. Choose another address.',
                default => null,
            },
        ];
    }

    public function store(Request $request): RedirectResponse
    {
        $token = $this->checkoutToken($request);
        $order = $this->orderForCheckout($request->user('web'), $token);
        if ($order && ($order->cancellation_reason !== null || $order->delivery_failed_at !== null
            || in_array($order->payment_status, [PaymentStatus::PAID, PaymentStatus::TEST_PAID], true)
            || ($order->payment_method === PaymentMethod::COD && OrderStatus::awaitsShipment($order->status)))) {
            return $this->orderReceipt($request, $order, $token);
        }
        $this->sessionItems($request, $token);

        return to_route('checkout.show', status: 303);
    }

    private function checkoutToken(Request $request): string
    {
        return $request->validate([
            'order_number' => ['required', 'string', 'regex:/^(?:MA|NM|ZYL)-[0-9A-HJKMNP-TV-Z]{26}$/D'],
        ])['order_number'];
    }

    private function orderReceipt(Request $request, Order $order, string $checkoutToken): RedirectResponse
    {
        if ($request->session()->get('checkout.number') === $checkoutToken) {
            if ($order->cancellation_reason === null && $order->delivery_failed_at === null) {
                Inertia::flash('placedOrder', true);
                if ($request->session()->get('checkout.from_bag', false)) {
                    Inertia::flash('purchasedItems', $request->session()->get('checkout.items', []));
                }
            }
            $request->session()->forget('checkout');
        }

        return to_route('customer.orders.show', ['orderNumber' => $order->order_number], 303);
    }

    private function orderForCheckout(User $customer, string $checkoutToken): ?Order
    {
        return $customer->orders()
            ->useWritePdo()
            ->where(fn ($orders) => $orders->where('checkout_token', $checkoutToken)->orWhere('previous_order_number', $checkoutToken))
            ->first();
    }

    private function newCheckoutToken(): string
    {
        return OrderNumber::PREFIX.strtoupper((string) Str::ulid());
    }

    /**
     * @param  Collection<array-key, mixed>  $items
     * @return Collection<int, CheckoutLine>
     */
    private function availableLines(Collection $items, string $countryCode, bool $includeSummary = false, ?int $ownReservation = null): Collection
    {
        $country = Country::query()->with('warehouse')->find($countryCode);
        if (! $country?->warehouse) {
            return collect();
        }

        $query = RetailAvailability::query($country, $ownReservation)
            ->whereKey($items->pluck('variantId')->all());

        if ($includeSummary) {
            $query->with('product:id,brand_id,name,name_ar', 'product.brand:id,name,name_ar')
                ->addSelect(['image_path' => Catalogue::variantPhotoPath()]);
        } else {
            $query->with('product:id,name,name_ar');
        }

        $variants = $query->get()->keyBy('id');

        return $items->map(function (array $item) use ($variants, $includeSummary) {
            $variant = $variants->get($item['variantId']);
            if (! $variant || ($item['quantity'] > $variant->available_quantity)) {
                return null;
            }

            $price = $variant->cataloguePrice()['price'];

            return [
                'variantId' => $variant->id,
                'productName' => StorefrontLocale::text($variant->product, 'name', ''),
                'variantName' => StorefrontLocale::text($variant, 'name', ''),
                'brand' => $includeSummary ? StorefrontLocale::text($variant->product->brand, 'name', '') : '',
                'image' => $includeSummary ? get_file_asset($variant->image_path) : '',
                'sku' => $variant->sku,
                'quantity' => (int) $item['quantity'],
                'price' => $price,
                'unitAmount' => (int) round($price * 1000),
                'href' => route('products.show', ['id' => $variant->product_id, 'variant' => $variant->id], false),
            ];
        })->filter(fn ($line) => $line !== null)->values();

    }

    /**
     * @param  Collection<int, CheckoutLine>  $lines
     */
    private function subtotal(Collection $lines): int
    {
        return $lines->sum(fn (array $line) => $line['unitAmount'] * $line['quantity']);
    }
}
