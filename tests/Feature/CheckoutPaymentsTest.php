<?php

namespace Tests\Feature;

use App\Checkout\CheckoutReservations;
use App\Checkout\PaymentOptions;
use App\Constants\OrderStatus;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Jobs\GenerateOrderInvoice;
use App\Models\Admin;
use App\Models\Brand;
use App\Models\Category;
use App\Models\CheckoutReservation;
use App\Models\Country;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Models\Warehouse;
use App\Notifications\AdminOrderStatusMail;
use App\Notifications\CustomerOrderStatusMail;
use App\Notifications\OrderConfirmation;
use App\Support\ShoppingCountry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CheckoutPaymentsTest extends TestCase
{
    use RefreshDatabase;

    public function test_production_checkout_never_offers_the_demo_card(): void
    {
        config(['commerce.demo_checkout' => true]);
        $this->app->instance('env', 'production');
        $country = Country::findOrFail('AE');
        $options = app(PaymentOptions::class);

        $this->assertSame([], $options->forCountry($country));
        $country->cash_on_delivery_enabled = true;
        $this->assertSame([['value' => 'cod', 'label' => 'Cash on delivery']], $options->forCountry($country));
    }

    public function test_admin_can_manage_payment_availability_and_country_specific_discount_codes(): void
    {
        $this->actingAs($this->admin(), 'admin');
        $data = ['online_payment_enabled' => true, 'cash_on_delivery_enabled' => true, 'discounts' => [
            ['code' => 'treat', 'type' => 'percent', 'value' => 15, 'minimum_subtotal' => 30, 'is_active' => true],
        ]];
        $this->putJson('/admin/checkout-settings/AE', $data)->assertUnprocessable()->assertJsonValidationErrors('warehouse');
        $this->put('/admin/warehouse-preference', ['warehouse_id' => Warehouse::where('country_code', 'AE')->sole()->id])->assertRedirect();
        $this->put('/admin/checkout-settings/AE', $data)->assertRedirect('/admin/checkout-settings');
        $this->get('/admin/checkout-settings?country=QA')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('country.code', 'AE')->where('settings.cash_on_delivery_enabled', true)->where('configured', false));
        $this->get('/admin/offers')->assertInertia(fn (Assert $page) => $page->where('discounts.data.0.code', 'TREAT'));
        $this->assertFalse(Country::findOrFail('QA')->cash_on_delivery_enabled);
        $this->assertSame(0, Country::findOrFail('QA')->discountCodes()->count());
        $data['discounts'][] = [...$data['discounts'][0], 'code' => 'TREAT'];
        $this->putJson('/admin/checkout-settings/AE', $data)->assertUnprocessable()->assertJsonValidationErrors('discounts.1.code');
    }

    public function test_cod_rechecks_discount_allocates_once_and_records_cash_on_delivery(): void
    {
        config(['commerce.demo_checkout' => true]);
        Notification::fake();
        Queue::fake([GenerateOrderInvoice::class]);
        $country = Country::findOrFail('QA');
        $country->update(['cash_on_delivery_enabled' => true, 'delivery_fee' => 10, 'free_delivery_threshold' => 50]);
        $country->discountCodes()->create(['code' => 'TREAT', 'type' => 'percent', 'value' => 20, 'minimum_subtotal' => 30]);
        [$token, $batch] = $this->checkout($country);
        $this->postJson('/checkout/discount', ['order_number' => $token, 'code' => 'MISSING'])
            ->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->post('/checkout/discount', ['order_number' => $token, 'code' => 'treat'])->assertRedirect('/checkout');
        $this->get('/checkout')->assertInertia(fn (Assert $page) => $page
            ->where('discountCode', 'TREAT')->where('discountAmount', 10000)
            ->where('deliveryAmount', 10000)->where('total', 50000)->where('tax', null)
            ->where('paymentOptions', [
                ['value' => 'cod', 'label' => 'Cash on delivery'],
                ['value' => 'demo', 'label' => 'Test card'],
            ]));

        $payment = ['order_number' => $token, 'method' => 'cod', 'subtotal' => 50000, 'delivery_amount' => 10000,
            'discount_amount' => 10000, 'discount_code' => 'TREAT', 'currency' => 'QAR'];
        $this->postJson('/checkout/place', [...$payment, 'discount_amount' => 20000])->assertUnprocessable();
        $this->post('/checkout/place', $payment)->assertRedirect('/checkout');
        $this->post('/checkout/place', $payment)->assertRedirect('/checkout');
        $order = Order::query()->sole();
        $this->assertSame(PaymentMethod::COD, $order->payment_method);
        $this->assertSame(PaymentStatus::UNPAID, $order->payment_status);
        $this->assertSame('10.000', $order->discount_amount);
        $this->assertSame(4, $batch->fresh()->quantity);
        $this->assertSame($batch->id, $order->items()->sole()->batch_allocations[0]['batch_id']);
        Notification::assertSentToTimes($order->user, OrderConfirmation::class, 1);
        Queue::assertPushed(GenerateOrderInvoice::class, fn (GenerateOrderInvoice $job) => $job->orderId === $order->id);
        Queue::assertPushedOnce(GenerateOrderInvoice::class);
        $this->get('/checkout')->assertRedirect('/my-orders/'.$order->order_number);

        $order->update(['status' => OrderStatus::SHIPPED, 'shipped_at' => now()]);
        $this->actingAs($this->admin(), 'admin')->put('/admin/orders/'.$order->id, ['action' => 'deliver'])->assertRedirect();
        $this->assertSame(PaymentStatus::PAID, $order->fresh()->payment_status);
        $this->assertSame(TransactionStatus::PAID, $order->transactions()->sole()->status);
    }

    public function test_hosted_checkout_verifies_the_invoice_currency_and_amount_before_allocating(): void
    {
        $country = $this->onlineCountry();
        [$token, $batch] = $this->checkout($country);
        $this->openInvoice($token);
        $order = Order::query()->sole();
        $this->assertSame(PaymentStatus::PENDING, $order->payment_status);
        $this->assertSame(5, $batch->fresh()->quantity);
        $this->postJson('/checkout/demo/verify', ['order_number' => $token, 'code' => '123456'])
            ->assertUnprocessable()->assertJsonValidationErrors('payment');

        $result = $this->providerResponse($order, 'Paid', 'QAR', '50.00');
        Http::fake(['*/v2/GetPaymentStatus' => Http::sequence()
            ->push($result)->push($this->providerResponse($order, 'Paid', 'AED', '49.00'))
            ->push($this->providerResponse($order, 'Paid', 'AED', '50.00'))]);
        $return = '/checkout/online/'.$order->order_number;
        $this->get($return.'?paymentId=untrusted')->assertRedirect('/checkout');
        $this->assertSame(PaymentStatus::PENDING, $order->fresh()->payment_status);
        $this->get($return)->assertRedirect('/checkout');
        $this->assertSame(5, $batch->fresh()->quantity);
        $this->get($return)->assertRedirect('/checkout');
        $this->get($return)->assertRedirect('/checkout');
        $this->assertSame(PaymentStatus::TEST_PAID, $order->fresh()->payment_status);
        $this->assertSame('AED', $order->currency_code);
        $this->assertSame(4, $batch->fresh()->quantity);
        $this->assertSame('PAY-VERIFIED', $order->transactions()->sole()->payload['payment_id']);
    }

    public function test_a_signed_webhook_reconciles_the_correct_country_once_without_the_customer(): void
    {
        Notification::fake();
        $country = $this->onlineCountry();
        config([
            'services.myfatoorah.webhook_secrets.AE' => 'fixture-secret',
            'services.myfatoorah.webhook_secrets.QA' => 'fixture-secret',
        ]);
        [$token, $batch] = $this->checkout($country);
        $this->openInvoice($token);
        $url = '/api/storefront/payments/myfatoorah/AE';
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/SendPayment')
            && $request['WebhookUrl'] === 'https://merchant.example.test'.$url);

        $order = Order::query()->sole();
        $payload = ['Event' => ['Code' => 1], 'Data' => [
            'Invoice' => ['Id' => '301', 'Status' => 'PAID', 'ExternalIdentifier' => null],
            'Transaction' => ['Status' => 'SUCCESS', 'PaymentId' => 'PAY-VERIFIED'],
        ]];
        $message = 'Invoice.Id=301,Invoice.Status=PAID,Transaction.Status=SUCCESS,Transaction.PaymentId=PAY-VERIFIED,Invoice.ExternalIdentifier=';
        $signature = ['MyFatoorah-Signature' => base64_encode(hash_hmac('sha256', $message, 'fixture-secret', true))];
        Http::fake(['*/v2/GetPaymentStatus' => Http::sequence()
            ->pushStatus(503)
            ->push($this->providerResponse($order, 'Paid', 'AED', '50.00'))]);
        $this->app['auth']->forgetGuards();
        $this->flushSession();

        $this->postJson($url, $payload)->assertForbidden();
        $this->postJson('/api/storefront/payments/myfatoorah/QA', $payload, $signature)->assertOk();
        Http::assertNothingSent();
        $this->postJson($url, $payload, $signature)->assertStatus(503);
        $this->assertSame(PaymentStatus::PENDING, $order->fresh()->payment_status);
        $this->postJson($url, $payload, $signature)->assertOk();
        $this->postJson($url, $payload, $signature)->assertOk();
        Http::assertSentCount(2);
        $this->assertSame(PaymentStatus::TEST_PAID, $order->fresh()->payment_status);
        $this->assertSame(4, $batch->fresh()->quantity);
    }

    public function test_maintenance_preserves_stock_while_a_gateway_transaction_is_in_progress(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $country = $this->onlineCountry();
        [$token, $batch] = $this->checkout($country);
        $this->openInvoice($token);
        $order = Order::query()->sole();
        $this->travel(30)->minutes();
        $processing = $this->providerResponse($order, 'Pending');
        $processing['Data']['InvoiceTransactions'] = [['TransactionStatus' => 'InProgress']];
        Http::fake(['*/v2/GetPaymentStatus' => Http::sequence()
            ->push($processing)
            ->push($this->providerResponse($order, 'Canceled'))]);
        $this->artisan('checkout:maintain')->assertSuccessful();
        $this->assertSame(CheckoutReservation::PENDING, CheckoutReservation::query()->sole()->status);
        $this->travel(2)->minutes();
        $this->artisan('checkout:maintain')->assertSuccessful();
        $this->assertSame(CheckoutReservation::FAILED, CheckoutReservation::query()->sole()->status);
        $this->assertSame(PaymentStatus::FAILED, $order->fresh()->payment_status);
        $this->assertSame(5, $batch->fresh()->quantity);
        $subjects = ['Order awaiting payment · '.$order->order_number, 'Payment cancelled · '.$order->order_number];
        $this->assertSame($subjects, Notification::sent($order->user, CustomerOrderStatusMail::class)
            ->map(fn (CustomerOrderStatusMail $notification) => $notification->toMail()->subject)->all());
        $this->assertSame($subjects, Notification::sent($admin, AdminOrderStatusMail::class)
            ->map(fn (AdminOrderStatusMail $notification) => $notification->toMail()->subject)->all());
    }

    public function test_maintenance_releases_expired_stock_holds_and_still_reconciles_late_payments(): void
    {
        $country = $this->onlineCountry();
        [$token, $batch] = $this->checkout($country);
        $this->openInvoice($token);
        $order = Order::query()->sole();
        $this->travel(30)->minutes();
        Http::fake(['*/v2/GetPaymentStatus' => Http::sequence()
            ->push($this->providerResponse($order, 'Pending'))
            ->push($this->providerResponse($order, 'Paid', 'AED', '50.00'))]);
        $this->artisan('checkout:maintain')->assertSuccessful();
        $this->assertSame(CheckoutReservation::EXPIRED, CheckoutReservation::query()->sole()->status);
        $this->assertSame(0, CheckoutReservations::reservedQuantity($batch->product_variant_id, $batch->warehouse_id));
        $this->assertSame(PaymentStatus::PENDING, $order->fresh()->payment_status);
        $this->get('/checkout')->assertInertia(fn (Assert $page) => $page
            ->where('stage', 'online')->where('onlinePaymentUrl', null));

        $this->get('/checkout/online/'.$order->order_number)->assertRedirect('/checkout');
        $this->assertSame(PaymentStatus::TEST_PAID, $order->fresh()->payment_status);
        $this->assertSame(4, $batch->fresh()->quantity);
    }

    public function test_a_verified_payment_for_expired_stock_is_recorded_for_refund(): void
    {
        Notification::fake();
        $country = $this->onlineCountry();
        config(['services.myfatoorah.sandbox' => false]);
        [$token, $batch] = $this->checkout($country);
        $this->openInvoice($token);
        $batch->update(['expires_at' => today()->subDays(2)]);
        $order = Order::query()->sole();

        Http::fake(['*/v2/GetPaymentStatus' => Http::response($this->providerResponse($order, 'Paid', 'AED', '50.00'))]);
        $this->get('/checkout/online/'.$order->order_number)->assertRedirect('/checkout');
        $this->assertSame(OrderStatus::CANCELLED, $order->fresh()->status);
        $this->assertSame(PaymentStatus::PAID, $order->fresh()->payment_status);
        $this->assertSame('PAY-VERIFIED', $order->fresh()->payment_reference);
        $this->assertSame(5, $batch->fresh()->quantity);
        $this->assertDatabaseHas('transactions', [
            'order_id' => $order->id, 'status' => TransactionStatus::REFUND_PENDING, 'amount' => 50,
        ]);
    }

    private function onlineCountry(): Country
    {
        config([
            'app.url' => 'https://merchant.example.test',
            'services.myfatoorah.sandbox' => true,
            'services.myfatoorah.tokens.AE' => 'test-fixture',
        ]);
        $country = Country::findOrFail('AE');
        $country->update(['delivery_enabled' => true, 'online_payment_enabled' => true, 'delivery_fee' => 0]);

        return $country;
    }

    private function openInvoice(string $token): void
    {
        Http::fake([
            '*/v2/InitiatePayment' => Http::response(['IsSuccess' => true, 'Data' => ['PaymentMethods' => [
                ['PaymentMethodId' => 7, 'PaymentCurrencyIso' => 'AED', 'TotalAmount' => 50],
                ['PaymentMethodId' => 2, 'PaymentCurrencyIso' => 'QAR', 'TotalAmount' => 50],
                ['PaymentMethodId' => 8, 'PaymentCurrencyIso' => 'AED', 'TotalAmount' => 52],
            ]]]),
            '*/v2/SendPayment' => Http::response([
                'IsSuccess' => true, 'Data' => ['InvoiceId' => 301, 'InvoiceURL' => 'https://demo.myfatoorah.com/checkout/test'],
            ]),
        ]);
        $this->withHeader('X-Inertia', 'true')->post('/checkout/place', [
            'order_number' => $token, 'method' => 'online', 'subtotal' => 50000, 'delivery_amount' => 0, 'currency' => 'AED',
        ])->assertStatus(409)->assertHeader('X-Inertia-Location', 'https://demo.myfatoorah.com/checkout/test');
        $this->flushHeaders();
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/SendPayment')
            && $request['InvoicePaymentMethods'] === [7] && $request['DisplayCurrencyIso'] === 'AED'
            && $request['NotificationOption'] === 'LNK' && (float) $request['InvoiceValue'] === 50.0);
    }

    private function providerResponse(Order $order, string $status, ?string $currency = null, ?string $amount = null): array
    {
        return ['IsSuccess' => true, 'Data' => [
            'InvoiceId' => 301, 'CustomerReference' => $order->payment_reference, 'InvoiceStatus' => $status,
            'InvoiceTransactions' => $currency ? [[
                'TransactionStatus' => 'Succss', 'PaidCurrency' => $currency, 'PaidCurrencyValue' => $amount, 'PaymentId' => 'PAY-VERIFIED',
            ]] : [],
        ]];
    }

    private function checkout(Country $country): array
    {
        $brand = Brand::create(['name' => 'Checkout test', 'slug' => 'checkout-test']);
        $category = Category::create(['name' => 'Chocolate', 'slug' => 'chocolate']);
        $product = Product::create(['name' => 'Pralines', 'slug' => 'pralines', 'brand_id' => $brand->id, 'category_id' => $category->id]);
        $variant = $product->variants()->create(['sku' => 'MA-CHECKOUT', 'name' => 'Single pack', 'price' => 0]);
        $product->markets()->create(['country_code' => $country->code, 'is_active' => true]);
        $variant->marketPrices()->create(['country_code' => $country->code, 'regular_price' => 50]);
        $batch = $variant->batches()->create(['warehouse_id' => $country->warehouse->id, 'batch_number' => 'CHECKOUT-LOT',
            'quantity' => 5, 'expires_at' => today()->addWeek()]);
        $customer = User::factory()->create();
        $this->actingAs($customer)->withCredentials()->withCookie(ShoppingCountry::COOKIE, $country->code);
        $this->post('/checkout', ['items' => [['variantId' => $variant->id, 'quantity' => 1]]])->assertRedirect('/checkout');
        $token = session('checkout.number');
        $this->post('/checkout/address', [
            'order_number' => $token, 'country_code' => $country->code, 'city' => 'Delivery city',
            'zone_number' => '5', 'street_number' => '11', 'building_number' => '8', 'address_line' => 'Test building',
            'recipient_name' => 'Test Customer', 'phone' => $country->code === 'AE' ? '0501234567' : '55551122', 'address_type' => 'Home',
        ])->assertRedirect('/checkout');
        $this->post('/checkout/delivery', ['order_number' => $token, 'address_id' => $customer->addresses()->sole()->id, 'confirm' => true])
            ->assertRedirect('/checkout');

        return [$token, $batch];
    }

    private function admin(): Admin
    {
        return Admin::create(['name' => 'Checkout Admin', 'email' => 'checkout@example.test', 'password' => 'test-password', 'is_active' => true]);
    }
}
