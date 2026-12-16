<?php

namespace Tests\Feature;

use App\Mail\PasswordResetMail;
use App\Models\PasswordResetToken;
use App\Models\User;
use App\Services\Auth\SendPasswordResetLinkAction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Mailer;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Cambio de contraseña con token de un solo uso.
 *
 * Hay dos caminos: el público ("he olvidado mi contraseña") y el del panel de
 * administración. Los dos terminan en el mismo sitio: un enlace que solo
 * sirve una vez y dentro de su plazo de caducidad.
 */
class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
    }

    public function test_admin_can_send_a_password_reset_link_to_a_user(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $user = User::factory()->create(['email' => 'persona@example.com']);

        Sanctum::actingAs($admin);

        $response = $this->postJson("/api/v1/admin/users/{$user->id}/password-reset")
            ->assertOk()
            ->assertJsonPath('data.email', 'persona@example.com');

        $this->assertNotNull($response->json('data.expires_at'));

        Mail::assertSent(PasswordResetMail::class, fn (PasswordResetMail $mail) => $mail->hasTo('persona@example.com'));

        $this->assertDatabaseHas('password_reset_tokens', ['user_id' => $user->id]);
    }

    public function test_regular_users_cannot_send_a_password_reset_link_to_another_user(): void
    {
        $user = User::factory()->create();
        $other = User::factory()->create();

        Sanctum::actingAs($user);

        $this->postJson("/api/v1/admin/users/{$other->id}/password-reset")->assertForbidden();

        Mail::assertNothingSent();
        $this->assertDatabaseCount('password_reset_tokens', 0);
    }

    public function test_a_valid_token_allows_changing_the_password(): void
    {
        $user = User::factory()->create([
            'email' => 'cambio@example.com',
            'password' => 'password123',
        ]);

        $token = $this->issueToken($user);

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertOk()
            ->assertJsonPath('data.message', 'Tu contraseña se ha actualizado. Ya puedes iniciar sesión.');

        $this->assertTrue(Hash::check('nuevacontra123', $user->refresh()->password));

        // El token queda marcado como usado.
        $this->assertNotNull(PasswordResetToken::query()->where('user_id', $user->id)->first()->used_at);
    }

    public function test_the_new_password_can_be_used_to_log_in(): void
    {
        $user = User::factory()->create([
            'email' => 'cambio@example.com',
            'password' => 'password123',
        ]);

        $token = $this->issueToken($user);

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertOk();

        // `Sanctum::actingAs` deja al usuario en el guard de la petición: hay
        // que restaurarlo para poder iniciar sesión de verdad.
        $this->app['auth']->forgetGuards();
        config(['auth.defaults.guard' => 'web']);

        $this->withHeader('Origin', 'http://localhost')
            ->postJson('/api/v1/auth/login', [
                'email' => 'cambio@example.com',
                'password' => 'nuevacontra123',
            ])->assertOk()
            ->assertJsonPath('data.email', 'cambio@example.com');
    }

    public function test_the_same_token_cannot_be_used_twice(): void
    {
        $user = User::factory()->create(['password' => 'password123']);

        $token = $this->issueToken($user);

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertOk();

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'otracontra123',
            'password_confirmation' => 'otracontra123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('token');

        $this->assertTrue(Hash::check('nuevacontra123', $user->refresh()->password));
    }

    public function test_an_expired_token_is_rejected(): void
    {
        // Un enlace caducado es un enlace que no existe.
        config(['auth.password_reset.expire_minutes' => -1]);

        $user = User::factory()->create(['password' => 'password123']);

        $token = $this->issueToken($user);

        $this->getJson("/api/v1/password-reset/{$token}")
            ->assertOk()
            ->assertJsonPath('data.valid', false)
            ->assertJsonPath('data.email', null)
            ->assertJsonPath('data.expires_at', null);

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('token');

        $this->assertTrue(Hash::check('password123', $user->refresh()->password));
    }

    public function test_an_unknown_token_is_rejected(): void
    {
        $this->getJson('/api/v1/password-reset/token-que-no-existe')
            ->assertOk()
            ->assertJsonPath('data.valid', false);

        $this->postJson('/api/v1/password-reset/token-que-no-existe', [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('token');
    }

    public function test_the_email_of_the_response_is_masked(): void
    {
        $user = User::factory()->create(['email' => 'antonio@gmail.com']);

        $token = $this->issueToken($user);

        $response = $this->getJson("/api/v1/password-reset/{$token}")
            ->assertOk()
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.email', 'an***@gmail.com');

        $this->assertStringNotContainsString('antonio@gmail.com', $response->getContent());
    }

    public function test_the_public_request_always_answers_202(): void
    {
        User::factory()->create(['email' => 'existe@example.com']);

        $this->postJson('/api/v1/password-reset/request', ['email' => 'existe@example.com'])
            ->assertStatus(202)
            ->assertJsonPath(
                'data.message',
                'Si la cuenta existe, te hemos enviado un email con el enlace para cambiar la contraseña.',
            );

        Mail::assertSent(PasswordResetMail::class, fn (PasswordResetMail $mail) => $mail->hasTo('existe@example.com'));

        // Un correo que no existe responde exactamente lo mismo y no envía
        // ningún email: la respuesta no revela si la cuenta existe.
        $this->postJson('/api/v1/password-reset/request', ['email' => 'nadie@example.com'])
            ->assertStatus(202)
            ->assertJsonPath(
                'data.message',
                'Si la cuenta existe, te hemos enviado un email con el enlace para cambiar la contraseña.',
            );

        Mail::assertSentCount(1);
    }

    public function test_a_new_link_invalidates_the_previous_one(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $user = User::factory()->create(['password' => 'password123']);

        Sanctum::actingAs($admin);

        $this->postJson("/api/v1/admin/users/{$user->id}/password-reset")->assertOk();
        $this->postJson("/api/v1/admin/users/{$user->id}/password-reset")->assertOk();

        $tokens = $this->sentTokens();

        $this->assertCount(2, $tokens);
        $this->assertNotSame($tokens[0], $tokens[1]);

        // El primer enlace ya no vale.
        $this->postJson("/api/v1/password-reset/{$tokens[0]}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('token');
    }

    public function test_the_token_expiry_is_configurable(): void
    {
        config(['auth.password_reset.expire_minutes' => 5]);

        $user = User::factory()->create();

        $this->issueToken($user);

        $token = PasswordResetToken::query()->where('user_id', $user->id)->firstOrFail();

        $this->assertEqualsWithDelta(
            now()->addMinutes(5)->getTimestamp(),
            $token->expires_at->getTimestamp(),
            5,
        );
    }

    public function test_changing_the_password_revokes_the_other_sessions(): void
    {
        $user = User::factory()->create(['password' => 'password123']);

        $user->tokens()->create([
            'name' => 'otro-dispositivo',
            'token' => str_repeat('a', 40),
            'abilities' => ['*'],
        ]);

        $this->assertDatabaseCount('personal_access_tokens', 1);

        $token = $this->issueToken($user);

        $this->postJson("/api/v1/password-reset/{$token}", [
            'password' => 'nuevacontra123',
            'password_confirmation' => 'nuevacontra123',
        ])->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_the_public_endpoints_are_rate_limited(): void
    {
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->getJson('/api/v1/password-reset/token-que-no-existe')->assertOk();
        }

        $this->getJson('/api/v1/password-reset/token-que-no-existe')->assertStatus(429);
    }

    public function test_the_email_contains_the_link_to_change_the_password(): void
    {
        $user = User::factory()->create(['name' => 'Persona Receptora']);

        $mail = new PasswordResetMail($user, 'token-en-claro', now()->addHour());

        $rendered = $mail->render();

        $this->assertStringContainsString('Persona Receptora', $rendered);
        $this->assertStringContainsString('token-en-claro', $rendered);
        $this->assertStringContainsString($mail->resetUrl(), $rendered);
    }

    /**
     * El enlace apunta a la SPA, no a la API.
     *
     * En desarrollo la aplicación se sirve en el 5173 y la API en el 8080: con
     * la URL de la API el enlace del email no llevaría a ninguna parte.
     */
    public function test_the_link_points_to_the_frontend(): void
    {
        config(['app.frontend_url' => 'https://sonora.example.com']);

        $user = User::factory()->create();
        $mail = new PasswordResetMail($user, 'token-en-claro', now()->addHour());

        $this->assertSame(
            'https://sonora.example.com/reset-password/token-en-claro',
            $mail->resetUrl(),
        );

        // Sin FRONTEND_URL se usa la URL de la aplicación.
        config(['app.frontend_url' => '', 'app.url' => 'https://api.example.com']);

        $this->assertSame(
            'https://api.example.com/reset-password/token-en-claro',
            $mail->resetUrl(),
        );
    }

    public function test_the_email_is_built_and_sent(): void
    {
        // Se usa un mailer real (transport `array`) y no el doble: así se
        // comprueba que el email se construye de verdad (asunto, remitente y
        // cuerpo), no solo que se encoló la llamada.
        $user = User::factory()->create([
            'name' => 'Persona Receptora',
            'email' => 'persona@example.com',
        ]);

        $transport = new ArrayTransport;

        $mailer = new Mailer('array', app('view'), $transport, app('events'));
        $mailer->alwaysFrom(config('mail.from.address'), config('mail.from.name'));

        $mailer->to($user->email)->send(new PasswordResetMail($user, 'token-en-claro', now()->addHour()));

        $messages = $transport->messages();

        $this->assertCount(1, $messages);

        $message = $messages[0]->getOriginalMessage();

        $this->assertSame('Cambia tu contraseña de Sonora', $message->getSubject());

        $from = $message->getFrom()[0];

        $this->assertSame((string) config('mail.from.address'), $from->getAddress());
        $this->assertSame((string) config('mail.from.name'), $from->getName());
        $this->assertStringContainsString('token-en-claro', (string) $message->getHtmlBody());
    }

    /**
     * Genera un enlace real (acción + email) y devuelve el token en claro.
     */
    private function issueToken(User $user): string
    {
        app(SendPasswordResetLinkAction::class)->execute($user);

        $tokens = $this->sentTokens();

        return end($tokens);
    }

    /**
     * Tokens en claro de los emails enviados (el mailable los lleva).
     *
     * @return list<string>
     */
    private function sentTokens(): array
    {
        $tokens = [];

        Mail::assertSent(PasswordResetMail::class, function (PasswordResetMail $mail) use (&$tokens): bool {
            $tokens[] = $mail->token;

            return true;
        });

        return $tokens;
    }
}
