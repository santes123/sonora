<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;

/**
 * Email con el enlace para cambiar la contraseña.
 *
 * Es la única vez que el token en claro sale del servidor: en la base de
 * datos solo está su hash sha256.
 */
class PasswordResetMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public readonly User $user,
        public readonly string $token,
        public readonly Carbon $expiresAt,
    ) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Cambia tu contraseña de Sonora',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'mail.password-reset',
            with: [
                'user' => $this->user,
                'url' => $this->resetUrl(),
                'expiresAt' => $this->expiresAt,
            ],
        );
    }

    /**
     * Enlace del frontend donde se introduce la contraseña nueva.
     *
     * La ruta sale de la configuración (`auth.password_reset.route`) para que
     * el frontend y el email no puedan separarse.
     */
    public function resetUrl(): string
    {
        $route = trim((string) config('auth.password_reset.route', 'reset-password'), '/');

        return rtrim((string) config('app.url'), '/').'/'.$route.'/'.$this->token;
    }
}
