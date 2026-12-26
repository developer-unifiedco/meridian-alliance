<?php

namespace App\Http\Controllers\Admin;

use App\Mail\WholesaleQuotation;
use App\Models\WholesaleQuote;
use App\Support\DeliveryCountries;
use App\Wholesale\WholesaleMail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

final class WholesaleQuoteController
{
    public function index(Request $request): Response
    {
        $search = trim($request->string('search')->substr(0, 150)->toString());
        $reference = $request->string('quote')->substr(0, 26)->toString();
        $selected = $reference === '' ? null : WholesaleQuote::query()->where('reference', $reference)->firstOrFail();

        return Inertia::render('admin/wholesale-quotes', [
            'quotes' => WholesaleQuote::query()
                ->when($search !== '', fn ($quotes) => $quotes->where(fn ($matches) => $matches
                    ->whereLike('reference', "%{$search}%")->orWhereLike('company', "%{$search}%")->orWhereLike('email', "%{$search}%")))
                ->orderByRaw('case when sent_at is null then 0 else 1 end')
                ->latest('id')->simplePaginate(16)->withQueryString()->through($this->summary(...)),
            'search' => $search,
            'mailAvailable' => WholesaleMail::available(),
            'selected' => $selected === null ? null : [
                ...$this->summary($selected),
                'destination' => $selected->destination,
                'items' => $selected->items,
                'reply' => $selected->reply,
            ],
        ]);
    }

    public function send(Request $request, WholesaleQuote $quote): RedirectResponse
    {
        $data = $request->validate(['quotation' => ['required', 'string', 'max:10000']]);
        if (! WholesaleMail::available()) {
            throw ValidationException::withMessages(['quotation' => 'Configure an outgoing mail transport before emailing quotations.']);
        }
        DB::transaction(function () use ($quote, $data, $request): void {
            $current = WholesaleQuote::query()->lockForUpdate()->findOrFail($quote->id);
            if ($current->sent_at !== null) {
                if ($current->reply === $data['quotation']) {
                    return;
                }
                throw ValidationException::withMessages(['quotation' => 'A quotation has already been emailed for this request.']);
            }

            try {
                $message = Mail::to($current->email)->send(new WholesaleQuotation($current, $data['quotation']));
                if ($message === null) {
                    throw new \RuntimeException('The quotation email was not accepted by the configured mailer.');
                }
            } catch (Throwable $error) {
                report($error);
                throw ValidationException::withMessages(['quotation' => 'The quotation could not be emailed. Review the mail settings and try again.']);
            }

            $current->update([
                'reply' => $data['quotation'],
                'sent_at' => now(),
                'sent_by_admin_id' => $request->user('admin')->id,
            ]);
        });

        return back(303)->with('success', 'Quotation emailed.');
    }

    /** @return array<string, string|null> */
    private function summary(WholesaleQuote $quote): array
    {
        return [
            'reference' => $quote->reference,
            'company' => $quote->company,
            'email' => $quote->email,
            'country' => DeliveryCountries::name($quote->country_code),
            'sentAt' => $quote->sent_at?->toIso8601String(),
            'createdAt' => $quote->created_at?->toIso8601String(),
        ];
    }
}
