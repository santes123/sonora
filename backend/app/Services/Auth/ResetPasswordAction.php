<?php

namespace App\Services\Auth;

use App\Models\PasswordResetToken;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Confirma un enlace de recuperación y cambia la contraseña.
 *
 * El token tiene que estar sin usar y sin caducar; al confirmarlo se marca
 * como usado, de modo que el mismo enlace no sirve dos veces. Además se
 * revocan los tokens de API del usuario: una contraseña nueva no debe
 * dejar sesiones vivas ajenas.
 */
final class ResetPasswordAction
{
    /**
     * Busca el token a partir del valor en claro que viaja en el enlace.
     */
    public function findToken(string $rawToken): ?PasswordResetToken
    {
        return PasswordResetToken::query()
            ->with('user')
            ->where('token_hash', PasswordResetToken::hashFor($rawToken))
            ->first();
    }

    public function execute(string $rawToken, string $password): User
    {
        $token = $this->findToken($rawToken);

        if ($token === null || ! $token->isUsable() || $token->user === null) {
            throw ValidationException::withMessages([
                'token' => 'El enlace no es válido o ha caducado. Pide uno nuevo.',
            ]);
        }

        $user = $token->user;

        DB::transaction(function () use ($token, $user, $password): void {
            // El cast `hashed` del modelo se encarga de cifrar la contraseña.
            $user->forceFill(['password' => $password])->save();

            $token->forceFill(['used_at' => now()])->save();

            // Una contraseña cambiada deja sin sesiones vivas ajenas.
            $user->tokens()->delete();
        });

        return $user;
    }
}
