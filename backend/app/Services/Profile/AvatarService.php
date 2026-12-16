<?php

namespace App\Services\Profile;

use App\Models\User;
use App\Services\Media\CoverArtService;
use App\Services\Media\MediaStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

/**
 * Gestiona el avatar del usuario.
 *
 * La imagen se convierte a un WebP cuadrado de 512×512 y se guarda en el disco
 * privado de medios con una ruta por usuario (`avatars/{id}.webp`): así el
 * perfil tiene siempre un avatar y el fichero antiguo se sustituye en lugar
 * de acumularse.
 */
final class AvatarService
{
    /** Tamaño en píxeles del lado del avatar (cuadrado). */
    private const SIZE = 512;

    /** Calidad WebP del avatar. */
    private const QUALITY = 82;

    /** Peso máximo admitido en la subida (5 MB). */
    private const MAX_SOURCE_KB = 5120;

    /**
     * Lado máximo de la imagen original.
     *
     * Acota la memoria del proceso al decodificar (una imagen de 2500 px
     * ocupa ~25 MB, una de 6000 px ocuparía ~144 MB).
     */
    private const MAX_SOURCE_DIMENSION = 2500;

    public function __construct(
        private readonly MediaStorage $storage,
        private readonly CoverArtService $covers,
    ) {}

    /**
     * Guarda el avatar y devuelve la ruta en el disco de medios.
     */
    public function store(User $user, UploadedFile $file): string
    {
        $path = $this->covers->storeFromBinary($file->get(), [
            'max_source_kb' => self::MAX_SOURCE_KB,
            'max_source_dimension' => self::MAX_SOURCE_DIMENSION,
            'size' => self::SIZE,
            'quality' => self::QUALITY,
        ], sprintf('avatars/%d.webp', $user->id));

        if ($path === null) {
            throw ValidationException::withMessages([
                'file' => 'No hemos podido procesar la imagen. Usa un JPEG, PNG o WebP válido.',
            ]);
        }

        $previous = $user->avatar_path;

        $user->forceFill(['avatar_path' => $path])->save();

        // Con ruta por usuario el fichero nuevo sustituye al anterior, así
        // que solo hay que borrar el viejo cuando venía de otro sitio.
        if (is_string($previous) && $previous !== '' && $previous !== $path) {
            $this->storage->delete($previous);
        }

        return $path;
    }
}
