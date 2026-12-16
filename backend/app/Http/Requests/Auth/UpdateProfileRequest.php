<?php

namespace App\Http\Requests\Auth;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $user = $this->user();

        $email = ['nullable', 'string', 'email:rfc', 'max:255'];

        // El correo se guarda en minúsculas, así que la unicidad se comprueba
        // contra el propio usuario (cambiar solo el nombre no falla).
        if ($user instanceof User) {
            $email[] = Rule::unique('users', 'email')->ignore($user->id);
        }

        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => $email,
            'current_password' => ['nullable', 'string'],
        ];
    }

    /**
     * Cambiar el correo exige la contraseña actual.
     *
     * Solo se pide si el correo cambia de verdad: si se reenvía el mismo,
     * no hay nada que proteger.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $user = $this->user();

            if (! $user instanceof User) {
                return;
            }

            $email = $this->input('email');

            if (! is_string($email) || $email === '') {
                return;
            }

            if (mb_strtolower($email) === mb_strtolower((string) $user->email)) {
                return;
            }

            $currentPassword = $this->input('current_password');

            if (! is_string($currentPassword) || $currentPassword === '') {
                $validator->errors()->add(
                    'current_password',
                    'Necesitamos tu contraseña actual para cambiar el correo.',
                );
            }
        });
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'email.unique' => 'Ya existe una cuenta con ese correo.',
        ];
    }
}
