<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tokens de un solo uso para cambiar la contraseña.
     *
     * La tabla que crea la migración de usuarios es la de Laravel (correo +
     * token en claro) y no encaja con este flujo: aquí solo se guarda el hash
     * sha256 del token, con su caducidad y su marca de uso. Así, una copia de
     * la tabla no sirve para cambiar la contraseña de nadie.
     */
    public function up(): void
    {
        Schema::dropIfExists('password_reset_tokens');

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('used_at')->nullable();
            $table->timestamps();

            // Búsqueda habitual: tokens vivos de un usuario concreto.
            $table->index(['user_id', 'used_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('password_reset_tokens');
    }
};
