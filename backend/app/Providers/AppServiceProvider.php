<?php

namespace App\Providers;

use App\Services\Media\FfprobeMetadataExtractor;
use App\Services\Media\LocalMediaStorage;
use App\Services\Media\MediaStorage;
use App\Services\Media\MetadataExtractor;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(MediaStorage::class, static fn () => new LocalMediaStorage(
            Storage::disk((string) config('media.disk', 'media'))
        ));

        $this->app->bind(MetadataExtractor::class, FfprobeMetadataExtractor::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Detecta N+1 en desarrollo y tests; en producción se desactiva por coste.
        Model::preventLazyLoading(! app()->isProduction());

        RateLimiter::for('api', static fn (Request $request) => Limit::perMinute(120)
            ->by($request->user()?->id ?: $request->ip()));

        RateLimiter::for('auth', static fn (Request $request) => Limit::perMinute(8)
            ->by(Str::lower((string) $request->input('email')).'|'.$request->ip()));

        RateLimiter::for('uploads', static fn (Request $request) => Limit::perHour(120)
            ->by($request->user()?->id ?: $request->ip()));

        // Recuperación de contraseña: los endpoints públicos son el punto
        // débil de un sitio con correo, así que se limitan por IP...
        RateLimiter::for('password-reset', static fn (Request $request) => Limit::perMinute(5)
            ->by($request->ip()));

        // ...y además por correo, para que el endpoint no sirva de spam.
        // La clave es solo el correo (no el par correo+IP): así el límite se
        // cumple aunque el atacante cambie de dirección.
        RateLimiter::for('password-reset-email', static fn (Request $request) => Limit::perMinute(3)
            ->by(Str::lower((string) $request->input('email'))));

        // El envío desde el panel es una acción del administrador: se limita
        // por administrador, no por IP (varias cuentas pueden salir de la
        // misma oficina).
        RateLimiter::for('admin-password-reset', static fn (Request $request) => Limit::perMinute(10)
            ->by($request->user()?->id ?: $request->ip()));
    }
}
