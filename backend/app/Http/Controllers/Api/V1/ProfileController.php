<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\Profile\AvatarService;
use App\Services\Profile\UpdateProfileAction;
use Illuminate\Http\Request;

/**
 * Perfil del usuario conectado.
 */
class ProfileController extends Controller
{
    /**
     * Edita nombre, correo y (opcionalmente) avatar.
     */
    public function update(UpdateProfileRequest $request, UpdateProfileAction $action): UserResource
    {
        /** @var User $user */
        $user = $request->user();

        return new UserResource($action->execute($user, $request->validated()));
    }

    /**
     * Sube el avatar del usuario.
     *
     * La imagen se convierte a un WebP cuadrado de 512×512 y se guarda en el
     * disco privado de medios; la respuesta es el propio usuario para que el
     * frontend vea la nueva `avatar_url` sin tener que pedirla aparte.
     */
    public function avatar(Request $request, AvatarService $avatars): UserResource
    {
        $request->validate([
            'file' => ['required', 'file', 'max:5120', 'mimetypes:image/jpeg,image/png,image/webp'],
        ], [
            'file.required' => 'Selecciona una imagen para tu avatar.',
            'file.max' => 'La imagen supera el límite de 5 MB.',
            'file.mimetypes' => 'Formato no soportado. Se aceptan JPEG, PNG y WebP.',
        ]);

        /** @var User $user */
        $user = $request->user();

        $avatars->store($user, $request->file('file'));

        return new UserResource($user->refresh());
    }
}
