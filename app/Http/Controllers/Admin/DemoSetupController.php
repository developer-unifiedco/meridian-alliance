<?php

namespace App\Http\Controllers\Admin;

use App\Actions\CreateAdministrator;
use App\Exceptions\DemoStoreConflict;
use App\Http\Controllers\Controller;
use Database\Seeders\DemoStoreSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class DemoSetupController extends Controller
{
    private const array STAGES = ['admin' => 'Administrator account', ...DemoStoreSeeder::STAGES];

    private const array HEADERS = [
        'Cache-Control' => 'no-store, no-transform',
        'Content-Security-Policy' => "frame-ancestors 'none'",
        'X-Robots-Tag' => 'noindex, nofollow',
        'Referrer-Policy' => 'no-referrer',
    ];

    public function show(Request $request): Response
    {
        $this->configuredKey();

        $response = Inertia::render('admin/demo-setup', [
            'csrfToken' => csrf_token(),
            'runUrl' => route('developer.setup.run', absolute: false),
            'stages' => self::STAGES,
        ])->toResponse($request);
        $response->headers->add(self::HEADERS);

        return $response;
    }

    public function run(Request $request, CreateAdministrator $administrators, DemoStoreSeeder $catalogue): StreamedResponse
    {
        $key = $this->configuredKey();
        $provided = $request->json('setup_key');
        abort_unless(is_string($provided) && hash_equals($key, $provided), 403, 'Enter the setup key configured for this deployment.');

        $operation = $request->json('operation');
        abort_unless(in_array($operation, ['full', 'admin', 'catalogue'], true), 422, 'Choose a setup operation.');

        $createAdmin = static function () use ($request, $administrators): void {
            $identity = $administrators->identity($request->json('name'), $request->json('email'));
            $administrators->create($identity, $request->json('password'), $request->json('password_confirmation'));
        };

        return response()->stream(function () use ($operation, $createAdmin, $catalogue): void {
            $send = static function (array $event): void {
                echo json_encode($event, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE)."\n";

                if (! app()->runningUnitTests()) {
                    if (ob_get_level() > 0) {
                        ob_flush();
                    }
                    flush();
                }
            };
            $activeStage = 'starting';
            $progress = static function (string $stage, string $status) use ($send, &$activeStage): void {
                $activeStage = $stage;
                $send(['type' => 'stage', 'stage' => $stage, 'status' => $status]);
            };

            try {
                if ($operation === 'admin') {
                    $progress('admin', 'running');
                    $createAdmin();
                    $progress('admin', 'complete');
                    $message = 'Administrator created.';
                } else {
                    $catalogue->restore($progress, $operation === 'full' ? $createAdmin : null);
                    $message = 'The Meridian demo is ready.';
                }
                $send(['type' => 'complete', 'message' => $message]);
            } catch (ValidationException $exception) {
                $send(['type' => 'error', 'message' => 'Check the administrator details and try again.', 'fields' => $exception->errors()]);
            } catch (DemoStoreConflict $exception) {
                $send(['type' => 'error', 'message' => $exception->getMessage()]);
            } catch (Throwable $exception) {
                // Database exceptions may contain credential bindings in their formatted messages.
                report(new RuntimeException("Demo setup {$operation} failed during {$activeStage} (".$exception::class.', code '.$exception->getCode().').'));
                $message = 'Setup could not finish. Check the deployment logs before trying again.';
                if ($exception instanceof QueryException) {
                    $message = match ((string) $exception->getCode()) {
                        '55P03' => 'Setup could not get a database lock. Let any other setup run finish, then try again.',
                        '57014' => 'A database query timed out. Check the deployment logs before trying again.',
                        default => $message,
                    };
                }
                $send(['type' => 'error', 'message' => $message]);
            }
        }, headers: [
            ...self::HEADERS,
            'Content-Type' => 'application/x-ndjson; charset=UTF-8',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    private function configuredKey(): string
    {
        $key = config('demo-setup.key');
        abort_unless(is_string($key) && strlen($key) >= 32, 404);

        return $key;
    }
}
