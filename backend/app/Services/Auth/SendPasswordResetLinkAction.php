<?php

namespace App\Services\Auth;

use App\Mail\PasswordResetMail;
use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Genera un token de un solo uso y envía el email con el enlace.
 *
 * El token en claro (64 caracteres aleatorios) solo viaja en el email: en la
 * base de datos queda únicamente su hash sha256. Cada envío invalida los
 * tokens pendientes del usuario, de modo que solo sirve el último enlace
 * recibido.
 *
 * El envío es síncrono a propósito: el enlace es de un solo uso y no puede
 * quedarse esperando en una cola a que arranque el worker.
 */
final class SendPasswordResetLinkAction
{
    public function execute(User $user): PasswordResetToken
    {
        $rawToken = Str::random((int) config('auth.password_reset.token_length', 64));
        $expiresAt = now()->addMinutes((int) config('auth.password_reset.expire_minutes', 60));

        $token = DB::transaction(function () use ($user, $rawToken, $expiresAt): PasswordResetToken {
            // Solo puede haber un enlace vivo por usuario: los anteriores se
            // invalidan para que dejen de servir.
            PasswordResetToken::query()
                ->where('user_id', $user->id)
                ->whereNull('used_at')
                ->update([
                    'used_at' => now(),
                    'updated_at' => now(),
                ]);

            return PasswordResetToken::query()->create([
                'user_id' => $user->id,
                'token_hash' => PasswordResetToken::hashFor($rawToken),
                'expires_at' => $expiresAt,
            ]);
        });

        Mail::to($user->email)->send(new PasswordResetMail($user, $rawToken, $expiresAt));

        return $token;
    }
}
