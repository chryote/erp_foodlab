<?php

namespace App\Enums;

use App\Enums\Concerns\HasEnumHelpers;

/**
 * Supported Meta WhatsApp Cloud API message payload types.
 */
enum WhatsAppMessageType: string
{
    use HasEnumHelpers;

    case Text = 'text';
    case Template = 'template';
    case Document = 'document';
    case Image = 'image';
    case Audio = 'audio';
    case Video = 'video';
    case Interactive = 'interactive';
    case Unknown = 'unknown';

    public function nama(): string
    {
        return match ($this) {
            self::Text => 'Teks',
            self::Template => 'Template',
            self::Document => 'Dokumen',
            self::Image => 'Gambar',
            self::Audio => 'Audio',
            self::Video => 'Video',
            self::Interactive => 'Interaktif',
            self::Unknown => 'Lainnya',
        };
    }
}
