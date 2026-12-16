<?php

namespace App\Services\Profile;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Actualiza los datos del perfil del usuario conectado.
 *
 * Cambiar el correo exige la contraseña actual: es la prueba de que quien
 * edita el perfil es quien dice ser. El correo se guarda en minúsculas para
 * que "Ana@Example.com" y "ana@example.com" sean la misma cuenta.
 */
final class UpdateProfileAction
{
    /**
     * @param  array{name?: string|null, email?: string|null, current_password?: string|null}  $changes
     */
    public function execute(User $user, array $changes): User
    {
        if (array_key_exists('name', $changes) && $changes['name'] !== null) {
            $user->name = $changes['name'];
        }

        $email = $changes['email'] ?? null;

        if (is_string($email) && $email !== '') {
            $email = mb_strtolower($email);

            // Si el correo no cambia, no hace falta la contraseña actual.
            if ($email !== mb_strtolower((string) $user->email)) {
                $this->assertCurrentPassword($user, $changes['current_password'] ?? null);

                $user->email = $email;
            }
        }

        $user->save();

        return $user;
    }

    private function assertCurrentPassword(User $user, ?string $currentPassword): void
    {
        if (! is_string($currentPassword) || $currentPassword === '') {
            throw ValidationException::withMessages([
                'current_password' => 'Necesitamos tu contraseña actual para cambiar el correo.',
            ]);
        }

        if (! Hash::check($currentPassword, (string) $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => 'La contraseña actual no coincide.',
            ]);
        }
    }
}
