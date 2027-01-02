<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyPosSyncSignature
{
    public function handle(Request $request, Closure $next): Response
    {
        $secret = (string) config('pos_sync.secret');
        if ($secret === '') {
            return response()->json(['message' => 'POS sync secret is not configured.'], 503);
        }

        $timestamp = (string) $request->header('X-Pos-Sync-Timestamp', '');
        $signature = (string) $request->header('X-Pos-Sync-Signature', '');

        if ($timestamp === '' || $signature === '' || ! ctype_digit($timestamp)) {
            return response()->json(['message' => 'Missing or invalid POS sync signature headers.'], 401);
        }

        if (abs(now()->timestamp - (int) $timestamp) > 300) {
            return response()->json(['message' => 'POS sync signature expired.'], 401);
        }

        $expected = hash_hmac('sha256', $timestamp.'.'.$request->getContent(), $secret);
        if (! hash_equals($expected, $signature)) {
            return response()->json(['message' => 'Invalid POS sync signature.'], 401);
        }

        return $next($request);
    }
}
