<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Cambia tu contraseña de Sonora</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;padding:32px 12px;">
    <tr>
        <td align="center">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;padding:32px;">
                <tr>
                    <td style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#6b7280;padding-bottom:8px;">
                        Sonora
                    </td>
                </tr>
                <tr>
                    <td style="font-size:24px;font-weight:700;line-height:1.3;color:#111827;padding-bottom:16px;">
                        Hola {{ $user->name }}, cambia tu contraseña
                    </td>
                </tr>
                <tr>
                    <td style="font-size:16px;line-height:1.6;color:#374151;padding-bottom:24px;">
                        Hemos recibido una petición para cambiar la contraseña de tu cuenta de Sonora.
                        Pulsa el botón de abajo y elige una contraseña nueva. Si no has pedido tú este cambio,
                        ignora este email: tu contraseña actual seguirá siendo la misma.
                    </td>
                </tr>
                <tr>
                    <td align="center" style="padding-bottom:24px;">
                        <a href="{{ $url }}"
                           style="display:inline-block;background-color:#111827;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:14px 28px;border-radius:10px;">
                            Cambiar mi contraseña
                        </a>
                    </td>
                </tr>
                <tr>
                    <td style="font-size:14px;line-height:1.6;color:#6b7280;padding-bottom:24px;">
                        Si el botón no funciona, copia esta dirección en tu navegador:<br>
                        <span style="word-break:break-all;color:#374151;">{{ $url }}</span>
                    </td>
                </tr>
                <tr>
                    <td style="font-size:14px;line-height:1.6;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:16px;">
                        El enlace es de un solo uso y caduca el
                        {{ $expiresAt->format('d/m/Y') }} a las {{ $expiresAt->format('H:i') }} (UTC).
                        Pasada esa hora tendrás que pedir un enlace nuevo.
                    </td>
                </tr>
            </table>
        </td>
    </tr>
</table>
</body>
</html>
