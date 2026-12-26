<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\User;
use App\Support\CustomerProfile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;
use ZipArchive;

class StorefrontOperationsTest extends TestCase
{
    use RefreshDatabase;

    public function test_signed_unsubscribe_requires_a_post_and_keeps_the_account(): void
    {
        $customer = User::factory()->create();
        $customer->forceFill(['marketing_opted_in_at' => now()])->save();
        $url = CustomerProfile::unsubscribeUrl($customer);

        $this->get($url)->assertOk();
        $this->assertTrue(CustomerProfile::subscribed($customer->refresh()));
        $this->post($url)->assertOk();
        $this->assertFalse(CustomerProfile::subscribed($customer->refresh()));
        $this->post(route('marketing.unsubscribe', $customer))->assertForbidden();
    }

    public function test_only_active_admins_can_download_the_aggregate_workbook(): void
    {
        $this->get('/admin/reports/export')->assertRedirect(route('admin.login'));
        $this->actingAs(User::factory()->create(), 'web')
            ->get('/admin/reports/export')->assertRedirect(route('admin.login'));

        $admin = Admin::query()->create([
            'name' => 'Reports Admin',
            'email' => 'reports-admin@example.test',
            'password' => Hash::make('test-password'),
            'is_active' => false,
        ]);
        $this->actingAs($admin, 'admin')->get('/admin/reports/export')->assertForbidden();

        $admin->update(['is_active' => true]);
        $this->actingAs($admin, 'admin')->get('/admin/reports?country=AE')->assertInertia(fn (Assert $page) => $page
            ->where('country.code', 'QA')->has('rows', 1)->where('rows.0.country', 'Qatar'));
        $response = $this->get('/admin/reports/export?country=AE');
        $response->assertOk()->assertDownload('meridian-country-report.xlsx');
        $archive = new ZipArchive;
        $path = $response->baseResponse->getFile()->getPathname();
        $this->assertTrue($archive->open($path));
        try {
            $sheet = $archive->getFromName('xl/worksheets/sheet1.xml');
            $this->assertIsString($sheet);
            $this->assertStringContainsString('Anonymous visitors', $sheet);
            $this->assertStringNotContainsString($admin->email, $sheet);
        } finally {
            $archive->close();
            unlink($path);
        }
        $this->assertDatabaseHas('storefront_report_exports', ['admin_id' => $admin->id, 'country_code' => 'QA']);
    }
}
