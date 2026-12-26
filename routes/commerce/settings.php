<?php

use App\Http\Controllers\CommerceSettings\ProfileController;
use App\Http\Controllers\CommerceSettings\SecurityController;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

$routes = Route::getRoutes()->getRoutesByName();

Route::middleware('auth')->group(function () use ($routes) {
    if (! isset($routes['profile.edit'])) {
        Route::redirect('settings', '/settings/profile');
        Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    }

    if (! isset($routes['profile.update'])) {
        Route::patch('settings/profile', [ProfileController::class, 'update'])->name('profile.update');
    }
});

Route::middleware(['auth', 'verified'])->group(function () use ($routes) {
    if (! isset($routes['profile.destroy'])) {
        Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
    }

    if (! isset($routes['security.edit'])) {
        Route::get('settings/security', [SecurityController::class, 'edit'])
            ->middleware(RequirePassword::class)->name('security.edit');
    }

    if (! isset($routes['user-password.update'])) {
        Route::put('settings/password', [SecurityController::class, 'update'])
            ->middleware('throttle:6,1')->name('user-password.update');
    }

    if (! isset($routes['appearance.edit'])) {
        Route::inertia('settings/appearance', 'settings/appearance')->name('appearance.edit');
    }
});

if (! isset($routes['well-known.passkeys'])) {
    Route::get('.well-known/passkey-endpoints', fn () => response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]))->name('well-known.passkeys');
}
