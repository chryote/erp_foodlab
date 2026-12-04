<?php

use App\Mail\TransactionalNotificationMail;
use App\Services\TransactionalEmailService;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

describe('Transactional email groundwork', function () {
    it('exposes mail config and builds frontend action URLs cleanly', function () {
        config()->set('app.frontend_url', 'https://app.foodlab.test/');

        expect(config('mail.default'))->not->toBeEmpty();
        expect(config('mail.mailers'))->toHaveKeys(['smtp', 'log', 'array', 'resend', 'failover']);

        $service = app(TransactionalEmailService::class);
        expect($service->buildFrontendUrl('/contracts/10/sign?token=abc'))
            ->toBe('https://app.foodlab.test/contracts/10/sign?token=abc');
        expect($service->buildFrontendUrl('contracts/10/sign'))
            ->toBe('https://app.foodlab.test/contracts/10/sign');
    });

    it('normalizes recipients, dispatches sync and queued mailables, and rejects invalid addresses', function () {
        Mail::fake();

        $service = app(TransactionalEmailService::class);

        expect($service->normalizeRecipients([
            '  Customer@Example.com ',
            'invalid-email',
            'customer@example.com',
            null,
            '  finance@example.com  ',
        ]))->toBe([
            'customer@example.com',
            'finance@example.com',
        ]);

        $mail = new TransactionalNotificationMail(
            emailSubject: 'Tagihan Paket Usaha',
            heading: 'Detail Pembayaran Mandiri VA',
            introLines: ['Silakan selesaikan pembayaran sebelum batas waktu berakhir.'],
            details: [
                'Order ID' => 'INV-CMO-1-ABC123',
                'Kode VA' => '70012 - 998877665544',
                'Total' => 'Rp 5.000.000',
            ],
            actionLabel: 'Buka Kontrak',
            actionUrl: 'https://app.foodlab.test/contracts/1/sign?token=xyz',
            outroLines: ['Terima kasih telah bermitra.'],
        );

        expect($service->send(
            to: '  MITRA@Example.com ',
            mailable: $mail,
            replyTo: 'Support@Foodlab.Test',
            cc: ['ops@foodlab.test'],
            bcc: ['audit@foodlab.test'],
        ))->toBeTrue();

        Mail::assertSent(TransactionalNotificationMail::class, function (TransactionalNotificationMail $sent): bool {
            return $sent->hasTo('mitra@example.com')
                && $sent->hasCc('ops@foodlab.test')
                && $sent->hasBcc('audit@foodlab.test')
                && $sent->hasReplyTo('support@foodlab.test')
                && $sent->emailSubject === 'Tagihan Paket Usaha';
        });

        $rendered = $mail->render();
        expect($rendered)
            ->toContain('PT. Slaras Nusa Foodlab')
            ->not->toContain('ERP FoodLab API')
            ->toContain('Detail Pembayaran Mandiri VA')
            ->toContain('INV-CMO-1-ABC123')
            ->toContain('70012 - 998877665544')
            ->toContain('https://app.foodlab.test/contracts/1/sign?token=xyz');

        expect($service->send(
            to: 'queued@example.com',
            mailable: $mail,
            queue: true,
        ))->toBeTrue();

        Mail::assertQueued(TransactionalNotificationMail::class, function (TransactionalNotificationMail $queued): bool {
            return $queued->hasTo('queued@example.com');
        });

        expect($service->sendIfValid('not-an-email', $mail))->toBeFalse();
        expect($service->sendIfValid(null, $mail))->toBeFalse();

        expect(fn () => $service->send('bad-email', $mail))
            ->toThrow(ValidationException::class);
    });
});
