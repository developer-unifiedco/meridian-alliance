<?php

namespace App\Constants;

enum OrderAction: string
{
    case Confirm = 'confirm';
    case Reject = 'reject';
    case Details = 'details';
    case Shipment = 'shipment';
    case OutForDelivery = 'out-for-delivery';
    case Deliver = 'deliver';
    case FailDelivery = 'fail-delivery';
    case Cancel = 'cancel';
    case RecordRefund = 'record-refund';
}
