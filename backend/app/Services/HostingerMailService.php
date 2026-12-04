<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class HostingerMailService
{
    public function hasToken(): bool
    {
        return trim((string) config('mail.hostinger.token', '')) !== '';
    }

    public function shouldSendAutomatically(): bool
    {
        if (! $this->hasToken()) {
            return false;
        }

        if (app()->runningUnitTests() && ! (bool) config('mail.hostinger.send_in_tests', false)) {
            return false;
        }

        return true;
    }

    /**
     * Resolve the managed Hostinger mailbox resource ID via config or GET /api/v1/me.
     *
     * @return array{resourceId: string, address: string|null}
     */
    public function resolveMailbox(): array
    {
        $configuredId = trim((string) config('mail.hostinger.mailbox_id', ''));
        if ($configuredId !== '') {
            return [
                'resourceId' => $configuredId,
                'address' => null,
            ];
        }

        $token = trim((string) config('mail.hostinger.token', ''));
        if ($token === '') {
            throw ValidationException::withMessages([
                'hostinger_email' => ['HOSTINGER_EMAIL_API_TOKEN belum dikonfigurasi.'],
            ]);
        }

        $cacheKey = 'erp_foodlab:mail:hostinger_mailbox:'.hash('sha256', $token);

        return Cache::remember($cacheKey, 3600, function () use ($token): array {
            $baseUrl = rtrim((string) config('mail.hostinger.base_url', 'https://api.mail.hostinger.com'), '/');

            try {
                $response = Http::withToken($token)
                    ->acceptJson()
                    ->timeout(15)
                    ->get("{$baseUrl}/api/v1/me");
            } catch (ConnectionException $exception) {
                throw ValidationException::withMessages([
                    'hostinger_email' => ['Gagal terhubung ke server Hostinger Mail API: '.$exception->getMessage()],
                ]);
            }

            $data = $response->json();
            if (! $response->successful() || ! is_array($data)) {
                $message = is_array($data) && isset($data['message'])
                    ? (string) $data['message']
                    : 'Token Hostinger Mail API tidak valid atau gagal mengambil profil mailbox.';
                throw ValidationException::withMessages([
                    'hostinger_email' => ["Hostinger Mail API ({$response->status()}): {$message}"],
                ]);
            }

            $mailboxes = $data['data']['mailboxes'] ?? null;
            if (! is_array($mailboxes) || $mailboxes === [] || ! isset($mailboxes[0]['resourceId'])) {
                throw ValidationException::withMessages([
                    'hostinger_email' => ['Tidak ada mailbox aktif yang terhubung dengan HOSTINGER_EMAIL_API_TOKEN.'],
                ]);
            }

            return [
                'resourceId' => (string) $mailboxes[0]['resourceId'],
                'address' => isset($mailboxes[0]['address']) ? (string) $mailboxes[0]['address'] : null,
            ];
        });
    }

    /**
     * Send an email via Hostinger Mail API `POST /api/v1/mailboxes/{mailboxResourceId}/send`.
     *
     * @param  list<string>  $to
     * @param  list<string>  $cc
     * @param  list<string>  $bcc
     * @return array<string, mixed>
     */
    public function send(
        array $to,
        string $subject,
        string $html,
        ?string $text = null,
        array $cc = [],
        array $bcc = [],
        ?string $displayName = null,
    ): array {
        $token = trim((string) config('mail.hostinger.token', ''));
        if ($token === '') {
            throw ValidationException::withMessages([
                'hostinger_email' => ['HOSTINGER_EMAIL_API_TOKEN belum dikonfigurasi.'],
            ]);
        }

        $mailbox = $this->resolveMailbox();
        $mailboxId = $mailbox['resourceId'];
        $baseUrl = rtrim((string) config('mail.hostinger.base_url', 'https://api.mail.hostinger.com'), '/');

        $resolvedDisplayName = trim((string) ($displayName ?? config('mail.hostinger.display_name', 'PT. Slaras Nusa Foodlab')));
        if ($resolvedDisplayName === '') {
            $resolvedDisplayName = 'PT. Slaras Nusa Foodlab';
        }

        $payload = array_filter([
            'to' => array_values($to),
            'cc' => $cc !== [] ? array_values($cc) : null,
            'bcc' => $bcc !== [] ? array_values($bcc) : null,
            'displayName' => $resolvedDisplayName !== '' ? $resolvedDisplayName : null,
            'subject' => $subject,
            'text' => $text !== null && trim($text) !== '' ? $text : null,
            'html' => $html,
        ], static fn (mixed $v): bool => $v !== null);

        try {
            $response = Http::withToken($token)
                ->acceptJson()
                ->asJson()
                ->timeout(15)
                ->post("{$baseUrl}/api/v1/mailboxes/".urlencode($mailboxId).'/send', $payload);
        } catch (ConnectionException $exception) {
            throw ValidationException::withMessages([
                'hostinger_email' => ['Gagal terhubung ke server Hostinger Mail API: '.$exception->getMessage()],
            ]);
        }

        $data = $response->json();
        if (! $response->successful()) {
            $message = is_array($data) && isset($data['message'])
                ? (string) $data['message']
                : 'Hostinger Mail API menolak pengiriman email.';
            throw ValidationException::withMessages([
                'hostinger_email' => ["Hostinger Mail API ({$response->status()}): {$message}"],
            ]);
        }

        return is_array($data) ? $data : ['status' => $response->status()];
    }
}
