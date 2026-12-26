<?php

namespace Tests\Feature;

use App\Constants\OrderStatus;
use App\Constants\PaymentGateway;
use App\Constants\PaymentMethod;
use App\Constants\PaymentStatus;
use App\Constants\TransactionStatus;
use App\Http\Middleware\CommerceInertia;
use App\Jobs\GenerateOrderInvoice;
use App\Models\Admin;
use App\Models\Order;
use App\Models\OrderReturn;
use App\Models\User;
use App\Models\Warehouse;
use App\Notifications\AdminOrderStatusMail;
use App\Notifications\CustomerOrderStatusMail;
use App\Notifications\CustomerOrderUpdate;
use App\Notifications\OrderAttention;
use App\Orders\OrderInvoice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

final class RetailOrderResolutionTest extends TestCase
{
    use RefreshDatabase;

    public function test_order_emails_queue_after_commit_and_send_to_the_customer_and_active_admins(): void
    {
        config(['queue.default' => 'database']);
        $transport = Mail::mailer('array')->getSymfonyTransport();
        $admin = $this->admin();
        $inactive = Admin::query()->create([
            'name' => 'Inactive admin', 'email' => 'inactive@example.com', 'password' => 'password', 'is_active' => false,
        ]);
        $customer = User::factory()->create();
        $order = $this->order($customer, OrderStatus::SHIPPED, PaymentStatus::PAID);
        $order->update([
            'shipping_address' => ['country_name' => 'UAE', 'address_line' => '19 Palm Street'],
            'shipping_carrier' => 'Meridian Delivery', 'tracking_number' => 'MA-TRACK',
            'tracking_url' => 'https://example.com/tracking/MA-TRACK',
        ]);
        $path = '/admin/orders/'.$order->id;
        $this->actingAs($admin, 'admin');

        DB::beginTransaction();
        try {
            $this->put($path, ['action' => 'out-for-delivery'])->assertRedirect()->assertSessionHasNoErrors();
            $this->assertDatabaseCount('jobs', 0);
        } finally {
            DB::rollBack();
        }
        $this->assertDatabaseCount('jobs', 0);
        $this->assertNull($order->fresh()->out_for_delivery_at);

        $this->put($path, ['action' => 'out-for-delivery'])->assertRedirect()->assertSessionHasNoErrors();
        $this->put($path, ['action' => 'out-for-delivery'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseCount('jobs', 2);
        $this->assertCount(0, $transport->messages());
        $order->update(['status' => OrderStatus::DELIVERED, 'tracking_number' => 'CHANGED']);

        $this->artisan('queue:work', ['--stop-when-empty' => true, '--sleep' => 0])->assertSuccessful();
        $this->assertDatabaseCount('jobs', 0);
        $this->assertDatabaseCount('failed_jobs', 0);
        $this->assertCount(2, $transport->messages());
        $messages = $transport->messages()->map(fn ($sent) => $sent->getOriginalMessage())
            ->keyBy(fn ($message) => $message->getTo()[0]->getAddress());
        $this->assertFalse($messages->has($inactive->email));
        $this->assertSame('Out for delivery · '.$order->order_number, $messages[$customer->email]->getSubject());
        $this->assertStringContainsString('/my-orders/'.$order->order_number, $messages[$customer->email]->getHtmlBody());
        $this->assertStringContainsString('19 Palm Street', $messages[$customer->email]->getHtmlBody());
        $this->assertStringContainsString('Pralines (200 g pack), AED 25.00 each, AED 50.00 total', $messages[$customer->email]->getTextBody());
        $this->assertStringContainsString('Tracking number: MA-TRACK', $messages[$customer->email]->getTextBody());
        $this->assertStringNotContainsString('CHANGED', $messages[$customer->email]->getTextBody());
        $this->assertSame('Out for delivery · '.$order->order_number, $messages[$admin->email]->getSubject());
        $this->assertStringContainsString('/admin/orders?search='.$order->order_number, $messages[$admin->email]->getHtmlBody());
        $this->assertStringContainsString('MA-PRALINES', $messages[$admin->email]->getHtmlBody());
        $this->assertStringNotContainsString('19 Palm Street', $messages[$admin->email]->getTextBody());
    }

    public function test_order_list_previews_the_saved_pack_and_quantity_of_the_first_item(): void
    {
        $customer = User::factory()->create();
        $older = $this->order($customer, OrderStatus::CONFIRMED, PaymentStatus::UNPAID);
        $older->items()->update(['variant_name' => '', 'quantity' => 1]);
        $latest = $this->order($customer, OrderStatus::CONFIRMED, PaymentStatus::UNPAID);
        $latest->items()->create([
            'product_name' => 'Milk candy', 'variant_name' => '1 kg pack', 'sku' => 'MA-MILK',
            'quantity' => 3, 'unit_price' => 10, 'total_price' => 30,
        ]);

        $this->actingAs($customer)->get('/my-orders')->assertInertia(fn (Assert $page) => $page
            ->component('customer-orders/index')
            ->where('orders.data.0.number', $latest->order_number)
            ->where('orders.data.0.itemsCount', 2)
            ->has('orders.data.0.previewItems', 1)
            ->where('orders.data.0.previewItems.0.name', 'Pralines')
            ->where('orders.data.0.previewItems.0.variant_name', '200 g pack')
            ->where('orders.data.0.previewItems.0.quantity', 2)
            ->where('orders.data.1.number', $older->order_number)
            ->where('orders.data.1.previewItems.0.variant_name', '')
            ->where('orders.data.1.previewItems.0.quantity', 1));
    }

    public function test_customer_can_cancel_before_dispatch_and_shipment_can_use_an_in_house_carrier(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $customer = User::factory()->create();
        $order = $this->order($customer, OrderStatus::CONFIRMED, PaymentStatus::PAID);
        $other = $this->order($customer, OrderStatus::CONFIRMED, PaymentStatus::UNPAID);
        $path = '/my-orders/'.$order->order_number;
        $this->actingAs(User::factory()->create())->postJson($path.'/cancel', ['reason' => 'Changed my mind'])->assertNotFound();
        $this->actingAs($customer)->get($path)->assertInertia(fn (Assert $page) => $page->where('order.canCancel', true));
        $this->post($path.'/cancel', ['reason' => 'Changed my mind'])->assertRedirect($path);
        $this->post($path.'/cancel', ['reason' => 'Retry'])->assertRedirect($path);
        $this->assertTrue($order->fresh()->cancelled_by_customer);
        $this->assertSame('Changed my mind', $order->fresh()->cancellation_reason);
        $this->assertSame(TransactionStatus::REFUND_PENDING, $order->transactions()->where('status', TransactionStatus::REFUND_PENDING)->sole()->status);
        Notification::assertSentToTimes($admin, OrderAttention::class, 1);
        $this->get($path)->assertInertia(fn (Assert $page) => $page
            ->where('order.canCancel', false)->where('order.status', 'Cancelled')
            ->where('order.progress.2.state', 'stopped')->where('order.refund.amount', '50.000'));

        $this->actingAs($admin, 'admin')->put('/admin/orders/'.$other->id, [
            'action' => 'shipment', 'shipping_carrier' => 'Meridian delivery',
        ])->assertRedirect();
        $this->actingAs($customer, 'web')->get('/my-orders/'.$other->order_number)->assertInertia(fn (Assert $page) => $page
            ->where('order.shipment.carrier', 'Meridian delivery')->where('order.shipment.trackingUrl', null)
            ->where('order.canCancel', false)->where('order.progress.2.state', 'current'));
        $this->postJson('/my-orders/'.$other->order_number.'/cancel', ['reason' => 'Too late'])->assertUnprocessable();
    }

    public function test_tracking_includes_all_steps_and_uses_the_order_delivery_window(): void
    {
        Notification::fake();
        $this->travelTo(now('UTC')->setDate(2026, 12, 24)->setTime(22, 0));
        $customer = User::factory()->create();
        $admin = $this->admin();
        $order = $this->order($customer, OrderStatus::AWAITING_REVIEW, PaymentStatus::UNPAID);
        $order->update([
            'warehouse_id' => Warehouse::query()->where('country_code', 'AE')->sole()->id,
            'delivery_min_days' => 2,
            'delivery_max_days' => 4,
        ]);
        $path = '/my-orders/'.$order->order_number;
        $adminPath = '/admin/orders/'.$order->id;

        $this->actingAs($customer, 'web')->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('order.progress', 5)
            ->where('order.progress.0.label', 'Placed')->where('order.progress.0.state', 'current')
            ->where('order.progress.1.label', 'Confirmed')->where('order.progress.1.date', null)
            ->where('order.progress.2.label', 'Shipped')->where('order.progress.2.state', 'upcoming')
            ->where('order.progress.3.label', 'Out for delivery')->where('order.progress.3.state', 'upcoming')
            ->where('order.progress.4.label', 'Delivered')->where('order.progress.4.state', 'upcoming')
            ->where('order.deliveryEstimate', ['start' => '2026-12-27', 'end' => '2026-12-29']));

        $this->actingAs($admin, 'admin')->putJson($adminPath, ['action' => 'out-for-delivery'])->assertUnprocessable();
        $this->put($adminPath, ['action' => 'confirm'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNotNull($order->fresh()->confirmed_at);
        $this->put($adminPath, ['action' => 'shipment', 'shipping_carrier' => 'Local delivery'])->assertRedirect();
        $this->put($adminPath, ['action' => 'out-for-delivery'])->assertRedirect()->assertSessionHasNoErrors();
        $outAt = $order->fresh()->out_for_delivery_at;
        $this->assertNotNull($outAt);
        $this->travel(10)->minutes();
        $this->put($adminPath, ['action' => 'out-for-delivery'])->assertRedirect();
        $this->assertEquals($outAt, $order->fresh()->out_for_delivery_at);
        $this->assertCount(1, Notification::sent($customer, CustomerOrderUpdate::class, fn (CustomerOrderUpdate $update) => $update->title === 'Out for delivery'));

        $poll = fn (string $component, string $props) => [
            'X-Inertia' => 'true',
            'X-Inertia-Version' => app(CommerceInertia::class)->version(request()),
            'X-Inertia-Partial-Component' => $component,
            'X-Inertia-Partial-Data' => $props,
        ];
        $this->get('/admin/orders/in-transit', $poll('admin/orders', 'orders'))->assertOk()
            ->assertJsonCount(1, 'props.orders.data')
            ->assertJsonPath('props.orders.data.0.status_label', 'Out for delivery');
        $this->get('/admin/customers/'.$customer->id, $poll('admin/customer-show', 'orders'))->assertOk()
            ->assertJsonPath('props.orders.data.0.status', 'Out for delivery')
            ->assertJsonMissingPath('props.addresses');

        $this->actingAs($customer, 'web')->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('order.status', 'Out for delivery')->where('order.progress.3.state', 'current')
            ->where('order.progress.3.date', $outAt->toIso8601String())
            ->where('order.deliveryEstimate.end', '2026-12-29'));
        $this->get($path, $poll('customer-orders/show', 'order,invoice'))->assertOk()
            ->assertJsonPath('props.order.status', 'Out for delivery')
            ->assertJsonStructure(['props' => ['invoice' => ['status']]]);

        $this->actingAs($admin, 'admin')->put($adminPath, ['action' => 'deliver'])->assertRedirect();
        $this->actingAs($customer, 'web')->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('order.progress.3.state', 'complete')->where('order.progress.4.state', 'current')
            ->where('order.deliveryEstimate', null));
    }

    public function test_confirmation_queues_a_private_invoice_for_the_order_owner(): void
    {
        Notification::fake();
        Queue::fake([GenerateOrderInvoice::class]);
        $customer = User::factory()->create();
        $order = $this->order($customer, OrderStatus::AWAITING_REVIEW, PaymentStatus::UNPAID);
        $details = '/my-orders/'.$order->order_number;
        $path = $details.'/invoice';

        $this->get($path)->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->get($path)->assertNotFound();
        $this->actingAs($customer)->get($details)->assertInertia(fn (Assert $page) => $page
            ->where('invoice.status', 'waiting')->where('invoice.url', null));
        $this->get($path)->assertNotFound();
        Queue::assertNotPushed(GenerateOrderInvoice::class);

        $this->actingAs($this->admin(), 'admin')->put('/admin/orders/'.$order->id, ['action' => 'confirm'])
            ->assertRedirect()->assertSessionHasNoErrors();
        Queue::assertPushed(GenerateOrderInvoice::class, fn (GenerateOrderInvoice $job) => $job->orderId === $order->id);
        $this->assertNull($order->fresh()->invoice_generated_at);
        $this->actingAs($customer, 'web')->get($details)->assertInertia(fn (Assert $page) => $page
            ->where('invoice.status', 'preparing')->where('invoice.url', null));
        $this->get($path)->assertNotFound();
        Queue::assertPushedOnce(GenerateOrderInvoice::class);

        $job = new GenerateOrderInvoice($order->id);
        $job->handle(app(OrderInvoice::class));
        $this->assertNotNull($order->fresh()->invoice_generated_at);
        $this->get($details)->assertInertia(fn (Assert $page) => $page
            ->where('invoice.status', 'ready')->where('invoice.url', $path));
        $this->actingAs(User::factory()->create())->get($path)->assertNotFound();
        $response = $this->actingAs($customer)->get($path)->assertOk()
            ->assertDownload('invoice-'.strtolower($order->order_number).'.pdf')
            ->assertHeader('Content-Type', 'application/pdf');
        $pdf = $response->streamedContent();
        $this->assertStringStartsWith('%PDF-', $pdf);

        $order->items()->update(['product_name' => 'Updated after the invoice was issued']);
        $job->handle(app(OrderInvoice::class));
        $this->assertSame($pdf, $this->get($path)->assertOk()->streamedContent());
    }

    public function test_a_legacy_order_invoice_can_recover_from_a_failed_job(): void
    {
        Queue::fake([GenerateOrderInvoice::class]);
        $customer = User::factory()->create();
        $order = $this->order($customer, OrderStatus::DELIVERED, PaymentStatus::PAID);
        $details = '/my-orders/'.$order->order_number;
        $this->actingAs($customer)->get($details)->assertInertia(fn (Assert $page) => $page
            ->where('invoice.status', 'preparing')->where('invoice.url', null));
        Queue::assertPushed(GenerateOrderInvoice::class, fn (GenerateOrderInvoice $job) => $job->orderId === $order->id);

        $job = new GenerateOrderInvoice($order->id);
        $job->failed(new RuntimeException('The PDF could not be prepared.'));
        $this->get($details)->assertInertia(fn (Assert $page) => $page
            ->where('invoice.status', 'failed')->where('invoice.url', null));
        $this->get($details.'/invoice')->assertNotFound();

        $job->handle(app(OrderInvoice::class));
        $this->assertNull($order->fresh()->invoice_failed_at);
        $this->get($details)->assertInertia(fn (Assert $page) => $page->where('invoice.status', 'ready'));
    }

    public function test_returns_are_scoped_to_the_order_and_refunds_exclude_delivery_fees(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $customer = User::factory()->create();
        $order = $this->order($customer, OrderStatus::DELIVERED, PaymentStatus::PAID);
        $order->update(['shipping_amount' => 20, 'total_amount' => 70]);
        $order->transactions()->update(['amount' => 70]);
        $line = $order->items()->sole();
        $other = $this->order($customer, OrderStatus::DELIVERED, PaymentStatus::PAID);
        $path = '/my-orders/'.$order->order_number.'/returns';
        $payload = ['request_key' => (string) Str::uuid(), 'items' => [$line->id => 1], 'reason' => 'Pack arrived damaged'];

        $this->actingAs(User::factory()->create())->postJson($path, $payload)->assertNotFound();
        $this->actingAs($customer)->postJson($path, [...$payload, 'items' => [$other->items()->sole()->id => 1]])->assertUnprocessable();
        $this->postJson($path, [...$payload, 'items' => [$line->id => 3]])->assertUnprocessable();
        $this->post($path, $payload)->assertRedirect();
        $this->post($path, $payload)->assertRedirect();
        $case = $order->returns()->sole();
        $this->postJson($path, [...$payload, 'request_key' => (string) Str::uuid()])->assertUnprocessable();
        $this->get('/my-orders/'.$order->order_number)->assertInertia(fn (Assert $page) => $page
            ->where('order.progress.4.label', 'Delivered')->where('order.progress.4.state', 'current')
            ->where('order.returns.0.status', OrderReturn::REQUESTED)
            ->where('order.returns.0.items.0.quantity', 1));

        $this->actingAs($admin, 'admin');
        $this->get('/admin/orders/returns')->assertInertia(fn (Assert $page) => $page
            ->where('queue', 'returns')->has('orders.data', 1)
            ->where('orders.data.0.returns.0.id', $case->id)
            ->where('orders.data.0.return_refund_limit', '50.000'));
        $review = ['action' => 'approve', 'customer_message' => 'Keep the lot label for our review.'];
        $this->putJson('/admin/orders/'.$other->id.'/returns/'.$case->id, $review)->assertNotFound();
        $adminPath = '/admin/orders/'.$order->id.'/returns/'.$case->id;
        $this->putJson($adminPath, ['action' => 'complete', 'refund_amount' => 25])->assertUnprocessable();
        $this->put($adminPath, $review)->assertRedirect();
        $this->putJson($adminPath, ['action' => 'complete', 'refund_amount' => 50.001])
            ->assertUnprocessable()->assertJsonValidationErrors('refund_amount');
        $this->put($adminPath, ['action' => 'complete', 'refund_amount' => 25])->assertRedirect();
        $this->put($adminPath, ['action' => 'complete', 'refund_amount' => 25])->assertRedirect();
        $this->assertSame(TransactionStatus::REFUND_PENDING, $case->fresh()->refund->status);
        $this->assertSame(PaymentStatus::PAID, $order->fresh()->payment_status);

        $this->actingAs($customer, 'web')->get('/my-orders/'.$order->order_number)->assertInertia(fn (Assert $page) => $page
            ->where('order.returns.0.refund.pending', true)->where('order.returnQuantities.'.$line->id, 1));
        $this->postJson($path, [...$payload, 'request_key' => (string) Str::uuid(), 'items' => [$line->id => 2]])->assertUnprocessable();
        $this->post($path, [...$payload, 'request_key' => (string) Str::uuid()])->assertRedirect();
        $second = '/admin/orders/'.$order->id.'/returns/'.$order->returns()->firstOrFail()->id;

        $this->actingAs($admin, 'admin');
        $this->put($second, $review)->assertRedirect();
        $this->putJson($second, ['action' => 'complete', 'refund_amount' => 25.01])->assertUnprocessable();
        $this->put($second, ['action' => 'complete', 'refund_amount' => 25])->assertRedirect();
        $this->put($adminPath, ['action' => 'record-refund', 'refund_reference' => 'PAY-REFUND-1'])->assertRedirect();
        $this->assertSame(PaymentStatus::PARTIALLY_REFUNDED, $order->fresh()->payment_status);
        $this->putJson($second, ['action' => 'record-refund', 'refund_reference' => 'pay-refund-1'])->assertUnprocessable();
        $this->put($second, ['action' => 'record-refund', 'refund_reference' => 'PAY-REFUND-2'])->assertRedirect();
        $this->put($second, ['action' => 'record-refund', 'refund_reference' => 'PAY-REFUND-2'])->assertRedirect();
        $this->assertSame(PaymentStatus::PARTIALLY_REFUNDED, $order->fresh()->payment_status);
        $this->assertSame(OrderStatus::DELIVERED, $order->fresh()->status);
        $this->assertSame(2, $order->transactions()->where('status', TransactionStatus::REFUNDED)->count());
        $customerMail = Notification::sent($customer, CustomerOrderStatusMail::class)->last()->toMail();
        $adminMail = Notification::sent($admin, AdminOrderStatusMail::class)->last()->toMail();
        foreach ([$customerMail, $adminMail] as $mail) {
            $details = $mail->data()['details'];
            $this->assertSame('AED 25.00', $details->resolution['Refund amount']);
            $this->assertSame('PAY-REFUND-2', $details->resolution['Refund reference']);
            $this->assertSame(1, $details->returnItems[0]['quantity']);
        }
        $this->get('/admin/orders/returns')->assertInertia(fn (Assert $page) => $page->has('orders.data', 0));
    }

    public function test_declining_a_return_releases_the_quantities_and_a_test_refund_stays_a_test(): void
    {
        Notification::fake();
        $customer = User::factory()->create();
        $admin = $this->admin();
        $order = $this->order($customer, OrderStatus::DELIVERED, PaymentStatus::TEST_PAID);
        $path = '/my-orders/'.$order->order_number.'/returns';
        $payload = ['request_key' => (string) Str::uuid(), 'items' => [$order->items()->sole()->id => 2], 'reason' => 'Seal broken'];
        $this->actingAs($customer, 'web')->post($path, $payload)->assertRedirect();
        $this->actingAs($admin, 'admin')->put('/admin/orders/'.$order->id.'/returns/'.$order->returns()->sole()->id, [
            'action' => 'decline', 'customer_message' => 'Please confirm the batch number.',
        ])->assertRedirect();
        $this->actingAs($customer, 'web')->post($path, [...$payload, 'request_key' => (string) Str::uuid()])->assertRedirect();
        $case = $order->returns()->firstOrFail();
        $adminPath = '/admin/orders/'.$order->id.'/returns/'.$case->id;
        $this->actingAs($admin, 'admin')->put($adminPath, [
            'action' => 'approve', 'customer_message' => 'The batch number matched.',
        ])->assertRedirect();
        $this->put($adminPath, ['action' => 'complete', 'refund_amount' => 50])->assertRedirect();
        $this->assertSame(TransactionStatus::TEST_REFUNDED, $case->fresh()->refund->status);
        $this->assertSame(PaymentStatus::TEST_REFUNDED, $order->fresh()->payment_status);
    }

    private function order(User $customer, int $status, int $payment): Order
    {
        $test = $payment === PaymentStatus::TEST_PAID;
        $order = $customer->orders()->create([
            'order_number' => 'NM-'.(73000 + Order::query()->count()),
            'currency_code' => 'AED', 'shipping_address' => ['country_code' => 'AE'],
            'status' => $status, 'payment_status' => $payment,
            'payment_method' => $test ? PaymentMethod::TEST_CARD : PaymentMethod::ONLINE,
            'subtotal' => 50, 'total_amount' => 50,
            'shipped_at' => $status === OrderStatus::DELIVERED ? now()->subDay() : null,
            'delivered_at' => $status === OrderStatus::DELIVERED ? now() : null,
        ]);
        $order->items()->create(['product_name' => 'Pralines', 'variant_name' => '200 g pack', 'sku' => 'MA-PRALINES',
            'quantity' => 2, 'unit_price' => 25, 'total_price' => 50]);
        if ($payment !== PaymentStatus::UNPAID) {
            $order->transactions()->create([
                'user_id' => $customer->id, 'reference' => 'PAY-'.$order->order_number,
                'gateway' => $test ? PaymentGateway::DEMO : PaymentGateway::MYFATOORAH,
                'status' => $test ? TransactionStatus::TEST_PAID : TransactionStatus::PAID, 'amount' => 50,
            ]);
        }

        return $order;
    }

    private function admin(): Admin
    {
        return Admin::create(['name' => 'Orders Admin', 'email' => 'orders@example.test', 'password' => 'test-password', 'is_active' => true]);
    }
}
