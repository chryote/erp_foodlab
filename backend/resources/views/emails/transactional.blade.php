@php
    $brandName = trim((string) (config('mail.hostinger.display_name') ?: config('mail.from.name') ?: 'PT. Slaras Nusa Foodlab'));
@endphp
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ $emailSubject }}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
                    <tr>
                        <td style="padding:24px 28px 16px;border-bottom:1px solid #e4e4e7;background-color:#fafafa;">
                            <div style="font-size:12px;font-weight:600;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;">
                                {{ $brandName }}
                            </div>
                            <h1 style="margin:8px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#18181b;">
                                {{ $heading }}
                            </h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px 28px;font-size:14px;line-height:1.6;color:#27272a;">
                            @foreach ($introLines as $line)
                                <p style="margin:0 0 14px;">{{ $line }}</p>
                            @endforeach

                            @if ($details !== [])
                                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #e4e4e7;border-radius:8px;border-collapse:separate;overflow:hidden;">
                                    @foreach ($details as $label => $value)
                                        <tr>
                                            <td style="padding:10px 14px;font-size:13px;color:#52525b;border-bottom:1px solid #f4f4f5;background-color:#fafafa;width:42%;">
                                                {{ $label }}
                                            </td>
                                            <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#18181b;border-bottom:1px solid #f4f4f5;text-align:right;">
                                                {{ $value }}
                                            </td>
                                        </tr>
                                    @endforeach
                                </table>
                            @endif

                            @if ($actionLabel && $actionUrl)
                                <div style="margin:24px 0;text-align:center;">
                                    <a href="{{ $actionUrl }}"
                                       target="_blank"
                                       rel="noopener noreferrer"
                                       style="display:inline-block;padding:12px 24px;background-color:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:8px;">
                                        {{ $actionLabel }}
                                    </a>
                                </div>
                                <p style="margin:0 0 16px;font-size:12px;color:#71717a;word-break:break-all;">
                                    Jika tombol tidak berfungsi, salin tautan berikut ke browser Anda:<br>
                                    <a href="{{ $actionUrl }}" style="color:#2563eb;">{{ $actionUrl }}</a>
                                </p>
                            @endif

                            @foreach ($outroLines as $line)
                                <p style="margin:0 0 12px;font-size:13px;color:#52525b;">{{ $line }}</p>
                            @endforeach
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:16px 28px;border-top:1px solid #e4e4e7;background-color:#fafafa;font-size:12px;color:#71717a;text-align:center;">
                            Email ini dikirim secara otomatis oleh sistem {{ $brandName }}.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
