<?php

namespace App\Jobs;

use App\Models\User;
use App\Notifications\CustomerSignInLink;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

final class SendCustomerSignInLink implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly string $email,
        private readonly ?string $destination,
    ) {}

    public function handle(): void
    {
        $customer = User::query()->whereRaw('LOWER(email) = ?', [$this->email])->first();
        if (! $customer) {
            return;
        }

        $token = Str::random(64);
        $expiresAt = now()->addMinutes(15);
        $path = URL::temporarySignedRoute('customer.sign-in-link.confirm', $expiresAt, ['token' => $token], absolute: false);

        DB::table('customer_sign_in_links')->where('expires_at', '<=', now())->delete();
        DB::table('customer_sign_in_links')->insert([
            'token_hash' => hash('sha256', $token),
            'user_id' => $customer->id,
            'email' => $customer->email,
            'destination' => $this->destination,
            'expires_at' => $expiresAt,
        ]);

        $customer->notify(new CustomerSignInLink(rtrim(config('app.url'), '/').$path));
    }
}
