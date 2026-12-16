<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ConfirmPasswordResetRequest;
use App\Http\Requests\Auth\RequestPasswordResetRequest;
use App\Models\User;
use App\Services\Auth\ResetPasswordAction;
use App\Services\Auth\SendPasswordResetLinkAction;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Recuperación de contraseña (público).
 *
 * El flujo es el de un enlace de un solo uso: se pide, se recibe por email
 * y se confirma. La respuesta del endpoint público es siempre la misma,
 * exista o no la cuenta, para que no sirva de detector de correos dados de
 * alta.
 */
class PasswordResetController extends Controller
{
    /**
     * Mensaje de la respuesta pública.
     *
     * Es idéntico exista o no la cuenta: la interfaz no puede usarse para
     * averiguar qué correos están registrados.
     */
    private const MESSAGE = 'Si la cuenta existe, te hemos enviado un email con el enlace para cambiar la contraseña.';

    /**
     * Pide un enlace de recuperación.
     */
    public function request(RequestPasswordResetRequest $request, SendPasswordResetLinkAction $action): JsonResponse
    {
        $email = mb_strtolower($request->string('email')->toString());

        $user = User::query()->where('email', $email)->first();

        if ($user !== null) {
            try {
                $action->execute($user);
            } catch (Throwable $exception) {
                // Si el correo no sale, la respuesta sigue siendo la misma:
                // nadie debe poder deducir si la cuenta existe.
                Log::error('No se pudo enviar el email de recuperación de contraseña.', [
                    'user_id' => $user->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        return response()->json(['data' => ['message' => self::MESSAGE]], 202);
    }

    /**
     * Consulta si un enlace sigue vivo.
     *
     * Un token inválido responde 200 con `valid: false` (y no un error):
     * la SPA muestra un mensaje amable en vez de romperse.
     */
    public function show(string $token, ResetPasswordAction $action): JsonResponse
    {
        $reset = $action->findToken($token);

        if ($reset === null || ! $reset->isUsable() || $reset->user === null) {
            return response()->json([
                'data' => [
                    'valid' => false,
                    'email' => null,
                    'expires_at' => null,
                ],
            ]);
        }

        return response()->json([
            'data' => [
                'valid' => true,
                'email' => $this->maskEmail((string) $reset->user->email),
                'expires_at' => $reset->expires_at->toISOString(),
            ],
        ]);
    }

    /**
     * Confirma el enlace y guarda la contraseña nueva.
     */
    public function confirm(ConfirmPasswordResetRequest $request, string $token, ResetPasswordAction $action): JsonResponse
    {
        $action->execute($token, $request->string('password')->toString());

        return response()->json([
            'data' => ['message' => 'Tu contraseña se ha actualizado. Ya puedes iniciar sesión.'],
        ]);
    }

    /**
     * Enmascara el correo: se ven los dos primeros caracteres y el dominio.
     *
     * La dirección completa nunca sale por la API.
     */
    private function maskEmail(string $email): string
    {
        $position = mb_strrpos($email, '@');

        if ($position === false) {
            return '***';
        }

        $local = mb_substr($email, 0, $position);
        $domain = mb_substr($email, $position + 1);

        return mb_substr($local, 0, 2).'***@'.$domain;
    }
}
