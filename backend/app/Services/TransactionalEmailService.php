<?php

namespace App\Services;

use App\Support\InputNormalizer;
use Illuminate\Contracts\Mail\Mailable;
use Illuminate\Mail\PendingMail;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class TransactionalEmailService
{
    public function mailer(): string
    {
        return (string) config('mail.default', 'log');
    }

    /**
     * Check whether the active mailer has usable transport settings.
     */
    public function isConfigured(): bool
    {
        $mailer = $this->mailer();
        if ($mailer === 'smtp') {
            $host = trim((string) config('mail.mailers.smtp.host', ''));
            $from = trim((string) config('mail.from.address', ''));

            return $host !== '' && filter_var($from, FILTER_VALIDATE_EMAIL) !== false;
        }

        return $mailer !== '';
    }

    /**
     * Build an absolute frontend URL from a relative path using FRONTEND_URL config.
     */
    public function buildFrontendUrl(string $path): string
    {
        $baseUrl = rtrim((string) config('app.frontend_url', config('app.url', 'http://localhost:5173')), '/');

        return $baseUrl.'/'.ltrim($path, '/');
    }

    /**
     * Filter and normalize email addresses into unique valid lowercase strings.
     *
     * @param  string|array<int, string|null>|null  $addresses
     * @return list<string>
     */
    public function normalizeRecipients(string|array|null $addresses): array
    {
        $rawList = is_array($addresses) ? $addresses : [$addresses];
        $valid = [];

        foreach ($rawList as $candidate) {
            if ($candidate === null) {
                continue;
            }

            $normalized = InputNormalizer::nullableText((string) $candidate);
            if ($normalized === null) {
                continue;
            }

            $lower = mb_strtolower($normalized);
            if (filter_var($lower, FILTER_VALIDATE_EMAIL) === false) {
                continue;
            }

            if (! in_array($lower, $valid, true)) {
                $valid[] = $lower;
            }
        }

        return $valid;
    }

    /**
     * Send a Mailable or fail validation if no valid recipient address is supplied.
     *
     * @param  string|array<int, string|null>  $to
     * @param  string|array<int, string|null>  $cc
     * @param  string|array<int, string|null>  $bcc
     */
    public function send(
        string|array $to,
        Mailable $mailable,
        ?string $replyTo = null,
        string|array $cc = [],
        string|array $bcc = [],
        bool $queue = false,
    ): bool {
        $recipients = $this->normalizeRecipients($to);
        if ($recipients === []) {
            throw ValidationException::withMessages([
                'email' => ['Alamat email penerima tidak valid atau kosong.'],
            ]);
        }

        $pending = $this->preparePendingMail($recipients, $cc, $bcc);

        $resolvedReplyTo = $replyTo !== null
            ? ($this->normalizeRecipients($replyTo)[0] ?? null)
            : ($this->normalizeRecipients(config('mail.reply_to.address'))[0] ?? null);

        if ($resolvedReplyTo !== null && method_exists($mailable, 'replyTo')) {
            $mailable->replyTo($resolvedReplyTo);
        }

        if ($queue) {
            $pending->queue($mailable);
        } else {
            $pending->send($mailable);
        }

        return true;
    }

    /**
     * Send a Mailable only when at least one valid recipient exists; returns false otherwise.
     *
     * @param  string|array<int, string|null>|null  $to
     * @param  string|array<int, string|null>  $cc
     * @param  string|array<int, string|null>  $bcc
     */
    public function sendIfValid(
        string|array|null $to,
        Mailable $mailable,
        ?string $replyTo = null,
        string|array $cc = [],
        string|array $bcc = [],
        bool $queue = false,
    ): bool {
        $recipients = $this->normalizeRecipients($to);
        if ($recipients === []) {
            return false;
        }

        return $this->send($recipients, $mailable, $replyTo, $cc, $bcc, $queue);
    }

    /**
     * @param  list<string>  $recipients
     * @param  string|array<int, string|null>  $cc
     * @param  string|array<int, string|null>  $bcc
     */
    private function preparePendingMail(
        array $recipients,
        string|array $cc,
        string|array $bcc,
    ): PendingMail {
        $pending = Mail::to($recipients);

        $ccList = $this->normalizeRecipients($cc);
        if ($ccList !== []) {
            $pending->cc($ccList);
        }

        $bccList = $this->normalizeRecipients($bcc);
        if ($bccList !== []) {
            $pending->bcc($bccList);
        }

        return $pending;
    }
}
