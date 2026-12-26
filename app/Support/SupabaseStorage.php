<?php

namespace App\Support;

use Aws\CommandInterface;

final class SupabaseStorage
{
    public static function omitAcl(CommandInterface $command): void
    {
        // Supabase sets access at the bucket level and does not support S3 object ACLs.
        unset($command['ACL']);
    }
}
