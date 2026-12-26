<?php

namespace App\Constants;

enum OrderReturnAction: string
{
    case Approve = 'approve';
    case Decline = 'decline';
    case Complete = 'complete';
    case RecordRefund = 'record-refund';
}
