<?php

namespace Tests\Feature;

use App\Models\SupportTicket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CustomerSupportTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_support_form_lists_owned_order_details_and_preselects_linked_orders(): void
    {
        $customer = User::factory()->create();
        $this->order($customer, 'MA-96001');
        $this->order(User::factory()->create(), 'MA-96002');
        $this->actingAs($customer);

        $this->get('/my-support/new')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('customer-support/create')
                ->where('selectedOrder', null)->has('orders', 1)
                ->where('orders.0.number', 'MA-96001')
                ->where('orders.0.total', '85.500')
                ->where('orders.0.currency', 'QAR')
                ->where('orders.0.createdAt', fn ($date) => is_string($date) && $date !== ''));
        $this->get('/my-support/new?order=MA-96001')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('selectedOrder', 'MA-96001'));
        $this->get('/my-support/new?order=MA-96002')->assertNotFound();
    }

    public function test_support_requires_an_order_subject_and_message_and_confirms_the_created_ticket(): void
    {
        Notification::fake();
        $customer = User::factory()->create();
        $this->order($customer, 'MA-96003');
        $this->order(User::factory()->create(), 'MA-96004');
        $this->actingAs($customer);

        $this->get('/my-support')->assertInertia(fn (Assert $page) => $page->where('hasTickets', false));
        $this->postJson('/my-support', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'order_number' => 'Choose an order.',
                'subject' => 'Enter a subject.',
                'message' => 'Tell us what happened.',
            ]);
        $request = ['subject' => 'Delivery question', 'message' => 'Can you confirm the delivery date?'];
        $this->postJson('/my-support', [...$request, 'order_number' => 'MA-96004'])
            ->assertUnprocessable()->assertJsonValidationErrors('order_number');

        $response = $this->post('/my-support', [...$request, 'order_number' => 'MA-96003']);
        $ticket = SupportTicket::query()->sole();
        $response->assertStatus(303)->assertRedirect('/my-support/'.$ticket->id);
        $this->get('/my-support/'.$ticket->id)->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('customer-support/index')
                ->hasFlash('supportTicketCreated', true)
                ->where('hasTickets', true)
                ->where('ticket.status', 'pending')
                ->where('ticket.orderNumber', 'MA-96003')
                ->where('ticket.thread.messages.0.body', $request['message']));
        $this->get('/my-support?status=resolved')
            ->assertInertia(fn (Assert $page) => $page->where('hasTickets', true)->has('tickets.data', 0));
    }

    private function order(User $customer, string $number): void
    {
        $customer->orders()->create([
            'order_number' => $number,
            'shipping_address' => [],
            'subtotal' => '85.500',
            'total_amount' => '85.500',
            'currency_code' => 'QAR',
        ]);
    }
}
