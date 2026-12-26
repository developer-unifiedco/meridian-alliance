<?php

namespace App\Mail;

use App\Models\WholesaleQuote;
use App\Support\DeliveryCountries;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

class WholesaleQuoteRequest extends Mailable
{
    public function __construct(public WholesaleQuote $quote) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            replyTo: [new Address($this->quote->email)],
            subject: 'Wholesale quote request '.$this->quote->reference,
        );
    }

    public function content(): Content
    {
        return new Content(view: 'emails.wholesale-quote', with: ['country' => DeliveryCountries::name($this->quote->country_code)]);
    }
}
