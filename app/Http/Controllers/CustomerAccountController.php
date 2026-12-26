<?php

namespace App\Http\Controllers;

use App\Constants\AddressType;
use App\Http\Responses\CustomerSignInPrompt;
use App\Models\Country;
use App\Models\User;
use App\Models\UserAddress;
use App\Support\CustomerDelivery;
use App\Support\CustomerPhone;
use App\Support\CustomerProfile;
use App\Support\DeliveryAddressData;
use App\Support\DeliveryCountries;
use App\Support\ShoppingCountry;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CustomerAccountController extends Controller
{
    public function entry(Request $request): RedirectResponse
    {
        if ($request->user('web')) {
            return to_route('customer.profile.show');
        }

        CustomerSignInPrompt::rememberStorefrontPage($request, replace: true);

        if (GoogleSignInController::configured() && config('auth.customer_mode') === 'google') {
            return to_route('google.redirect');
        }

        return CustomerSignInPrompt::show($request);
    }

    public function profile(Request $request): Response
    {
        $customer = $request->user('web');
        $address = $customer->preferredDeliveryAddress();
        $country = $customer->profile_country ?? $address?->country_code ?? ShoppingCountry::fromRequest($request)->current?->code;

        return Inertia::render('customer-account/profile', [
            'profile' => [
                ...$customer->only(['name', 'email']),
                'phone' => $customer->phone ?? $address?->phone,
                'country' => $country,
                'marketing' => CustomerProfile::subscribed($customer),
            ],
            'countries' => CustomerProfile::countries(),
            'deliveryCountries' => CustomerDelivery::countries(),
            'addressTypes' => array_values(AddressType::labels()),
            'addresses' => $customer->addresses()
                ->latest('id')
                ->get()
                ->map(fn (UserAddress $address) => [
                    ...$address->only(['id', 'delivery_area_key', ...UserAddress::DISPLAY_FIELDS]),
                    'label' => AddressType::label($address->address_type),
                    'country_name' => DeliveryCountries::name($address->country_code ?? DeliveryCountries::QATAR),
                ]),
        ]);
    }

    public function updateProfile(Request $request): RedirectResponse
    {
        $owner = $request->user('web');
        $country = $request->input('profile_country');
        $phone = $request->input('phone');
        if (is_string($phone) && is_string($country)) {
            $request->merge(['phone' => CustomerPhone::profileNumber($phone, $country)]);
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            ...CustomerProfile::rules($owner),
        ], [], ['profile_country' => 'country', 'phone' => 'mobile number']);
        try {
            DB::transaction(function () use ($owner, $data): void {
                $customer = User::query()->lockForUpdate()->findOrFail($owner->id);
                $customer->forceFill(['name' => $data['name'], ...CustomerProfile::details($customer, $data)]);
                $customer->save();
            });
        } catch (UniqueConstraintViolationException $error) {
            CustomerPhone::rejectIfRegistered($data['phone'], $owner);

            throw $error;
        }

        return back(303);
    }

    public function completeDelivery(Request $request): Response|RedirectResponse
    {
        $customer = $request->user('web');
        if (! $customer->google_id || ! CustomerDelivery::needsAddress($customer)) {
            return redirect()->route('customer.profile.show');
        }

        return Inertia::render('customer-account/complete-delivery', [
            'customer' => $customer->only(['name', 'email']),
            ...CustomerDelivery::formData($customer, ShoppingCountry::fromRequest($request)->current?->code),
        ]);
    }

    public function saveDelivery(Request $request): RedirectResponse
    {
        $owner = $request->user('web');
        abort_unless($owner->google_id, 403);
        $input = $request->all();
        $country = CustomerDelivery::country($input);
        $data = $request->validate(CustomerDelivery::rules($country, $input, $owner), DeliveryAddressData::messages(), [
            'country_code' => 'country',
            'delivery_area_key' => 'delivery area',
        ]);
        assert($country !== null);
        try {
            DB::transaction(function () use ($owner, $country, $data): void {
                $customer = User::query()->lockForUpdate()->findOrFail($owner->id);
                CustomerDelivery::save($customer, $country, $data);
            });
        } catch (UniqueConstraintViolationException $error) {
            CustomerPhone::rejectIfRegistered($data['phone'], $owner);

            throw $error;
        }

        return redirect()->intended(route('products'), 303);
    }

    public function marketing(Request $request): RedirectResponse
    {
        $data = $request->validate(['marketing_opt_in' => ['required', 'boolean']]);
        DB::transaction(function () use ($request, $data): void {
            $customer = User::query()->lockForUpdate()->findOrFail($request->user('web')->id);
            CustomerProfile::applyMarketingChoice($customer, (bool) $data['marketing_opt_in']);
            $customer->save();
        });

        return back(303);
    }

    public function addresses(): RedirectResponse
    {
        return redirect()->to(route('customer.profile.show').'#saved-addresses');
    }

    public function addAddress(Request $request): RedirectResponse
    {
        [$country, $data] = $this->validateAddress($request);

        DB::transaction(function () use ($request, $country, $data): void {
            $customer = User::query()->lockForUpdate()->findOrFail($request->user('web')->id);
            CustomerDelivery::saveAddress($customer, $country, $data);
        });

        return to_route('customer.profile.show', status: 303);
    }

    public function updateAddress(Request $request, int $address): RedirectResponse
    {
        DB::transaction(function () use ($request, $address): void {
            $saved = $request->user('web')->addresses()->lockForUpdate()->findOrFail($address);
            [$country, $data] = $this->validateAddress($request, editing: true);
            CustomerDelivery::updateAddress($saved, $country, $data);
        });

        if ((int) $request->session()->get('checkout.address_id') === $address) {
            $request->session()->forget('checkout.shipping');
        }

        return to_route('customer.profile.show', status: 303);
    }

    public function deleteAddress(Request $request, int $address): RedirectResponse
    {
        DB::transaction(function () use ($request, $address): void {
            $addresses = $request->user('web')->addresses()->orderBy('id')->lockForUpdate()->get(['id']);
            $saved = $addresses->find($address);
            abort_unless($saved, 404);
            if ($addresses->count() < 2) {
                throw ValidationException::withMessages(['address' => 'Add another address before deleting this one.']);
            }

            $saved->delete();
        });

        if ((int) $request->session()->get('checkout.address_id') === $address) {
            $request->session()->forget(['checkout.address_id', 'checkout.shipping']);
        }

        return to_route('customer.profile.show', status: 303);
    }

    /** @return array{Country, array} */
    private function validateAddress(Request $request, bool $editing = false): array
    {
        $input = $request->all();
        $country = CustomerDelivery::country($input);
        if ($country && is_string($input['phone'] ?? null)) {
            $request->merge(['phone' => CustomerPhone::profileNumber($input['phone'], $country->code)]);
        }
        $messages = DeliveryAddressData::messages();
        if ($country?->code === DeliveryCountries::QATAR) {
            $messages['city.in'] = 'Choose a municipality in Qatar.';
        }
        $data = $request->validate(CustomerDelivery::savedAddressRules($country, $input, $editing), $messages, [
            'country_code' => 'country',
            'delivery_area_key' => 'delivery area',
            'city' => $country?->code === DeliveryCountries::QATAR ? 'municipality' : 'city',
        ]);
        assert($country !== null);

        return [$country, $data];
    }
}
