<?php

use App\Http\Controllers\Api\V1\Admin\SettingsController as AdminSettingsController;
use App\Http\Controllers\Api\V1\Admin\UserController as AdminUserController;
use App\Http\Controllers\Api\V1\AlbumController;
use App\Http\Controllers\Api\V1\ArtistController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\FavoritesController;
use App\Http\Controllers\Api\V1\GoogleAuthController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\HistoryController;
use App\Http\Controllers\Api\V1\OfflineController;
use App\Http\Controllers\Api\V1\PasswordResetController;
use App\Http\Controllers\Api\V1\PlaylistController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\SettingsController;
use App\Http\Controllers\Api\V1\SongController;
use App\Http\Controllers\Api\V1\SongLikeController;
use App\Http\Controllers\Api\V1\StreamMediaController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::get('/health', HealthController::class)->name('health');

    // Ajustes públicos: la interfaz necesita saber si el registro está
    // abierto antes de poder iniciar sesión.
    Route::get('/settings', SettingsController::class)->name('settings');

    // URL firmada: no requiere sesión (el HMAC es la capability).
    // `signed:relative` porque MediaStorage genera la URL relativa (misma
    // origen), evitando que un proxy cambie el host e invalide el HMAC.
    // El `{song}` opcional identifica la canción: permite rechazar el audio
    // de una canción eliminada aunque se conserve una URL ya emitida.
    Route::get('/media/{token}/{song?}', StreamMediaController::class)
        ->middleware('signed:relative')
        ->where('token', '[A-Za-z0-9_-]+')
        ->where('song', '[0-9]+')
        ->name('media.stream');

    Route::middleware('throttle:auth')->group(function (): void {
        Route::post('/auth/register', [AuthController::class, 'register'])->name('auth.register');
        Route::post('/auth/login', [AuthController::class, 'login'])->name('auth.login');
    });

    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('auth.google.redirect');
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');

    // Recuperación de contraseña: es público, pero con límites por IP y, en
    // el pedido, también por correo (para que no sirva de spam).
    Route::prefix('password-reset')->group(function (): void {
        Route::post('/request', [PasswordResetController::class, 'request'])
            ->middleware(['throttle:password-reset', 'throttle:password-reset-email'])
            ->name('password-reset.request');
        Route::get('/{token}', [PasswordResetController::class, 'show'])
            ->middleware('throttle:password-reset')
            ->name('password-reset.show');
        Route::post('/{token}', [PasswordResetController::class, 'confirm'])
            ->middleware('throttle:password-reset')
            ->name('password-reset.confirm');
    });

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('/auth/me', [AuthController::class, 'me'])->name('auth.me');
        Route::post('/auth/logout', [AuthController::class, 'logout'])->name('auth.logout');

        Route::get('/songs', [SongController::class, 'index'])->name('songs.index');
        Route::get('/songs/{song}', [SongController::class, 'show'])->name('songs.show');
        Route::post('/songs', [SongController::class, 'store'])
            ->middleware('throttle:uploads')
            ->name('songs.store');
        Route::patch('/songs/{song}', [SongController::class, 'update'])->name('songs.update');
        Route::post('/songs/{song}/cover', [SongController::class, 'updateCover'])
            ->name('songs.cover.store');
        Route::delete('/songs/{song}', [SongController::class, 'destroy'])->name('songs.destroy');
        // Restaurar una canción eliminada: el borrado es lógico, así que
        // volver a ponerla en el catálogo es inmediato.
        Route::post('/songs/{song}/restore', [SongController::class, 'restore'])
            ->withTrashed()
            ->name('songs.restore');
        Route::post('/songs/{song}/like', [SongLikeController::class, 'store'])->name('songs.like');
        Route::delete('/songs/{song}/like', [SongLikeController::class, 'destroy'])->name('songs.unlike');
        Route::get('/me/favorites', [FavoritesController::class, 'index'])->name('me.favorites');

        // Perfil del usuario conectado: datos y avatar.
        Route::patch('/me/profile', [ProfileController::class, 'update'])->name('me.profile.update');
        Route::post('/me/avatar', [ProfileController::class, 'avatar'])->name('me.avatar.store');

        Route::get('/artists', [ArtistController::class, 'index'])->name('artists.index');
        Route::get('/artists/{artist}', [ArtistController::class, 'show'])->name('artists.show');
        Route::get('/albums', [AlbumController::class, 'index'])->name('albums.index');
        Route::get('/albums/{album}', [AlbumController::class, 'show'])->name('albums.show');

        Route::get('/playlists', [PlaylistController::class, 'index'])->name('playlists.index');
        Route::post('/playlists', [PlaylistController::class, 'store'])->name('playlists.store');
        Route::get('/playlists/{playlist}', [PlaylistController::class, 'show'])->name('playlists.show');
        Route::patch('/playlists/{playlist}', [PlaylistController::class, 'update'])->name('playlists.update');
        Route::delete('/playlists/{playlist}', [PlaylistController::class, 'destroy'])->name('playlists.destroy');

        Route::post('/playlists/{playlist}/items', [PlaylistController::class, 'addItem'])->name('playlists.items.store');
        Route::delete('/playlists/{playlist}/items/{song}', [PlaylistController::class, 'removeItem'])->name('playlists.items.destroy');
        Route::put('/playlists/{playlist}/items', [PlaylistController::class, 'reorder'])->name('playlists.items.reorder');
        Route::post('/playlists/{playlist}/cover', [PlaylistController::class, 'updateCover'])->name('playlists.cover.store');

        // Historial de reproducción del usuario.
        Route::get('/history', [HistoryController::class, 'index'])->name('history.index');
        Route::post('/history', [HistoryController::class, 'store'])->name('history.store');
        Route::delete('/history', [HistoryController::class, 'destroy'])->name('history.destroy');

        // Descarga offline: URLs firmadas en lote para guardar el audio en el
        // dispositivo. La capacidad es la propia URL firmada.
        Route::post('/offline/urls', [OfflineController::class, 'urls'])->name('offline.urls');
    });

    // Panel de administración: ajustes del sitio y alta de cuentas.
    // El registro público está cerrado; aquí es donde nace una cuenta nueva.
    Route::middleware(['auth:sanctum', 'admin'])->prefix('admin')->group(function (): void {
        Route::get('/settings', [AdminSettingsController::class, 'index'])->name('admin.settings.index');
        Route::patch('/settings', [AdminSettingsController::class, 'update'])->name('admin.settings.update');
        Route::get('/users', [AdminUserController::class, 'index'])->name('admin.users.index');
        Route::post('/users', [AdminUserController::class, 'store'])->name('admin.users.store');
        // Envío del enlace para cambiar la contraseña de una cuenta.
        Route::post('/users/{user}/password-reset', [AdminUserController::class, 'sendPasswordReset'])
            ->middleware('throttle:admin-password-reset')
            ->name('admin.users.password-reset');
    });
});
