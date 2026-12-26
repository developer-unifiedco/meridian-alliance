<?php

namespace App\Http\Controllers;

use App\Checkout\CheckoutReservations;
use App\Models\CheckoutReservation;
use App\Models\Country;
use App\Models\Product;
use App\Support\ShoppingCountry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Uri;
use Illuminate\Validation\ValidationException;

class ShoppingCountryController extends Controller
{
    public function __invoke(Request $request, CheckoutReservations $reservations): RedirectResponse
    {
        $data = $request->validate(['shopping_country' => ['required', 'string', 'size:2']]);
        $code = strtoupper($data['shopping_country']);

        if (! Country::query()->available()->whereKey($code)->exists()) {
            throw ValidationException::withMessages(['shopping_country' => 'Choose an available shopping country.']);
        }

        $previousUrl = url()->previous();
        $previousPath = parse_url($previousUrl, PHP_URL_PATH) ?: '';
        $token = $request->session()->get('checkout.number');
        if ($token && $request->session()->get('checkout.country_code', config('commerce.default_shopping_country')) !== $code) {
            $customer = $request->user('web');
            $hold = $customer ? $reservations->forCustomer($customer, $token) : null;
            if ($previousPath === '/checkout' || $hold?->canPay() || $hold?->status === CheckoutReservation::PENDING) {
                throw ValidationException::withMessages(['shopping_country' => 'Leave checkout before changing your shopping country.']);
            }

            $orderExists = $customer && $customer->orders()->where('checkout_token', $token)->exists();
            if (! $orderExists) {
                if ($customer) {
                    $reservations->release($customer, $token);
                }
                $request->session()->forget('checkout');
            }
        }

        $hiddenProduct = preg_match('~\A/discover/products/([0-9]+)\z~', $previousPath, $match)
            && ! Product::query()->listedIn($code)->whereKey($match[1])->exists();
        $listing = Str::is(['/products', '/shop', '/discover/brands/*', '/discover/categories/*', '/discover/collections/*'], $previousPath);
        $response = match (true) {
            $hiddenProduct => to_route('products', status: 303),
            $listing => redirect()->to((string) Uri::of($previousUrl)->withoutQuery('page'), 303),
            default => back(303),
        };

        return $response->withCookie(cookie(ShoppingCountry::COOKIE, $code, 60 * 24 * 365));
    }
}
