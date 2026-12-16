<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Token de un solo uso para cambiar la contraseña.
 *
 * En la base de datos solo vive el hash sha256 del token: el valor en claro
 * únicamente viaja en el email, de modo que leer la tabla no permite cambiar
 * la contraseña de nadie. Un token usado o caducado no vale nunca más.
 *
 * @property int $id
 * @property int $user_id
 * @property string $token_hash
 * @property Carbon $expires_at
 * @property Carbon|null $used_at
 */
class PasswordResetToken extends Model
{
    protected $table = 'password_reset_tokens';

    protected $fillable = [
        'user_id',
        'token_hash',
        'expires_at',
        'used_at',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'used_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Hash sha256 del token en claro: es lo único que se guarda.
     */
    public static function hashFor(string $rawToken): string
    {
        return hash('sha256', $rawToken);
    }

    public function isExpired(): bool
    {
        return $this->expires_at->isPast();
    }

    public function isUsed(): bool
    {
        return $this->used_at !== null;
    }

    /**
     * Un token solo sirve si no se ha usado y no ha caducado.
     */
    public function isUsable(): bool
    {
        return ! $this->isUsed() && ! $this->isExpired();
    }

    /**
     * @param  Builder<PasswordResetToken>  $query
     * @return Builder<PasswordResetToken>
     */
    public function scopeUsable(Builder $query): Builder
    {
        return $query->whereNull('used_at')->where('expires_at', '>', now());
    }
}
