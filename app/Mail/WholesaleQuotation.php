<?php

namespace App\Mail;

use App\Models\WholesaleQuote;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

final class WholesaleQuotation extends Mailable
{
    public function __construct(public WholesaleQuote $quote, public string $quotation) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            replyTo: [new Address((string) config('services.meridian.wholesale_email'), 'Meridian Alliance')],
            subject: 'Meridian Alliance quotation '.$this->quote->reference,
        );
    }

    public function content(): Content
    {
        return new Content(view: 'emails.wholesale-quotation');
    }
}
