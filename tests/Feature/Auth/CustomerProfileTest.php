<?php

namespace Tests\Feature\Auth;

use App\Constants\AddressType;
use App\Models\Country;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CustomerProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_profile_validates_and_saves_an_emirati_mobile_number(): void
    {
        Country::query()->updateOrCreate(['code' => 'AE'], ['currency_code' => 'AED', 'is_active' => true]);
        $customer = User::factory()->create();
        $profile = route('customer.profile.show');
        $details = ['name' => 'Customer Name', 'profile_country' => 'AE', 'phone' => '50123456'];

        $this->actingAs($customer)->from($profile)->put(route('customer.profile.update'), $details)
            ->assertRedirect($profile)->assertSessionHasErrors(['phone' => 'Enter 9 digits after +971.']);

        $this->put(route('customer.profile.update'), [...$details, 'phone' => '050 123 4567'])
            ->assertRedirect($profile)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('users', [
            'id' => $customer->id,
            'name' => 'Customer Name',
            'profile_country' => 'AE',
            'phone' => '+971501234567',
        ]);
    }

    public function test_profile_shows_full_addresses_and_only_allows_removing_an_owned_address_when_another_remains(): void
    {
        Country::query()->updateOrCreate(['code' => 'QA'], ['currency_code' => 'QAR', 'is_active' => true]);
        $customer = User::factory()->create();
        $other = User::factory()->create();
        $profile = route('customer.profile.show');
        $fields = [
            'country_code' => 'QA', 'city' => 'Doha', 'zone_number' => '55',
            'street_number' => '16', 'building_number' => '10', 'unit' => '4A', 'phone' => '+97455551234',
        ];
        $foreignAddress = $other->addresses()->create($fields);

        $this->actingAs($customer)->post(route('customer.addresses.store'), $fields)->assertRedirect($profile);
        $first = $customer->addresses()->sole();
        $this->get($profile)->assertInertia(fn (Assert $page) => $page
            ->component('customer-account/profile')
            ->has('addresses', 1)
            ->where('addresses.0.id', $first->id)
            ->where('addresses.0.street_number', '16')
            ->where('addresses.0.unit', '4A'));
        $this->delete(route('customer.addresses.destroy', $foreignAddress))->assertNotFound();
        $this->from($profile)->delete(route('customer.addresses.destroy', $first))
            ->assertRedirect($profile)->assertSessionHasErrors('address');

        $this->post(route('customer.addresses.store'), [...$fields, 'building_number' => '11'])->assertRedirect($profile);
        $this->withSession(['checkout' => ['address_id' => $first->id, 'shipping' => ['id' => $first->id]]])
            ->delete(route('customer.addresses.destroy', $first))->assertRedirect($profile)
            ->assertSessionMissing('checkout.address_id')->assertSessionMissing('checkout.shipping');
        $this->assertDatabaseMissing('user_addresses', ['id' => $first->id]);
        $this->assertSame('11', $customer->addresses()->sole()->building_number);
    }

    public function test_customer_can_edit_only_their_own_saved_address(): void
    {
        Country::query()->updateOrCreate(['code' => 'QA'], ['currency_code' => 'QAR', 'is_active' => true]);
        $uae = Country::query()->updateOrCreate(['code' => 'AE'], ['currency_code' => 'AED', 'is_active' => true]);
        $uae->deliveryAreas()->create(['match_key' => 'al barsha', 'name' => 'Al Barsha', 'fee' => 15]);
        $customer = User::factory()->create();
        $original = [
            'country_code' => 'QA', 'city' => 'Doha', 'zone_number' => '55',
            'street_number' => '16', 'building_number' => '10', 'unit' => '4A', 'phone' => '+97455551234',
        ];
        $saved = $customer->addresses()->create($original);
        $foreign = User::factory()->create()->addresses()->create($original);
        $profile = route('customer.profile.show');
        $update = route('customer.addresses.update', $saved);
        $changes = [
            'country_code' => 'AE', 'city' => 'Dubai', 'delivery_area_key' => 'al barsha',
            'address_line' => '12 Sample Street', 'unit' => '4B', 'phone' => '+971501234567',
            'recipient_name' => 'Updated Recipient', 'address_type' => 'Office',
        ];

        $this->actingAs($customer)->put(route('customer.addresses.update', $foreign), $changes)->assertNotFound();
        $this->from($profile)->put($update, [...$changes, 'city' => 'Invalid emirate'])
            ->assertRedirect($profile)->assertSessionHasErrors('city');
        $this->assertSame('Doha', $saved->fresh()->city);

        $this->withSession(['checkout' => ['address_id' => $saved->id, 'shipping' => ['id' => $saved->id]]])
            ->put($update, $changes)->assertRedirect($profile)->assertSessionHasNoErrors()
            ->assertSessionHas('checkout.address_id', $saved->id)->assertSessionMissing('checkout.shipping');
        $this->assertSame($saved->id, $customer->addresses()->sole()->id);
        $this->assertDatabaseHas('user_addresses', [
            ...$changes,
            'id' => $saved->id,
            'address_type' => AddressType::OFFICE,
            'area' => 'Al Barsha',
            'zone_number' => null,
            'street_number' => null,
            'building_number' => null,
        ]);
        $this->get($profile)->assertInertia(fn (Assert $page) => $page
            ->has('addresses', 1)
            ->where('addresses.0.id', $saved->id)
            ->where('addresses.0.label', 'Office')
            ->where('addresses.0.delivery_area_key', 'al barsha')
            ->where('addresses.0.recipient_name', 'Updated Recipient')
            ->where('addresses.0.address_line', '12 Sample Street'));
    }

    public function test_saved_qatar_addresses_validate_municipality_and_store_the_number_with_its_calling_code(): void
    {
        Country::query()->updateOrCreate(['code' => 'QA'], ['currency_code' => 'QAR', 'is_active' => true]);
        $customer = User::factory()->create();
        $profile = route('customer.profile.show');
        $fields = [
            'country_code' => 'QA', 'city' => 'Doha', 'zone_number' => '55',
            'street_number' => '16', 'building_number' => '10', 'phone' => '55551234',
            'recipient_name' => 'Work Recipient', 'address_type' => 'Office',
        ];

        $this->actingAs($customer)->from($profile);
        $this->post(route('customer.addresses.store'), [...$fields, 'city' => 'Kochi'])
            ->assertRedirect($profile)->assertSessionHasErrors(['city' => 'Choose a municipality in Qatar.']);
        $this->post(route('customer.addresses.store'), [...$fields, 'phone' => '5555123'])
            ->assertRedirect($profile)->assertSessionHasErrors(['phone' => 'Enter 8 digits after +974.']);
        $this->assertCount(0, $customer->addresses);

        $this->post(route('customer.addresses.store'), $fields)
            ->assertRedirect($profile)->assertSessionHasNoErrors();
        $address = $customer->addresses()->sole();
        $this->assertSame('Work Recipient', $address->recipient_name);
        $this->assertSame(AddressType::OFFICE, $address->address_type);
        $this->assertSame('+97455551234', $address->phone);
        $this->put(route('customer.addresses.update', $address), [...$fields, 'city' => 'Al Rayyan', 'phone' => '55554321'])
            ->assertRedirect($profile)->assertSessionHasNoErrors();
        $this->assertSame('Al Rayyan', $address->fresh()->city);
        $this->assertSame('+97455554321', $address->fresh()->phone);
    }
}
