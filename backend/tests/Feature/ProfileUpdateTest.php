<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Edición del perfil del usuario conectado: nombre, correo y avatar.
 */
class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('media');
        config(['media.x_accel' => false]);
    }

    public function test_a_user_can_change_their_name(): void
    {
        $user = User::factory()->create(['name' => 'Nombre Viejo']);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', ['name' => 'Nombre Nuevo'])
            ->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.name', 'Nombre Nuevo');

        $this->assertSame('Nombre Nuevo', $user->refresh()->name);
    }

    public function test_the_name_is_required(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->patchJson('/api/v1/me/profile', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors('name');
    }

    public function test_changing_the_email_requires_the_current_password(): void
    {
        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'despues@example.com',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('current_password');

        $this->assertSame('antes@example.com', $user->refresh()->email);
    }

    public function test_changing_the_email_with_a_wrong_current_password_fails(): void
    {
        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'despues@example.com',
            'current_password' => 'no-es-la-buena',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('current_password');

        $this->assertSame('antes@example.com', $user->refresh()->email);
    }

    public function test_changing_the_email_with_the_current_password_works(): void
    {
        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'despues@example.com',
            'current_password' => 'password123',
        ])->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.email', 'despues@example.com');

        $this->assertSame('despues@example.com', $user->refresh()->email);
    }

    public function test_the_email_is_stored_in_lowercase(): void
    {
        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'DESPUES@Example.com',
            'current_password' => 'password123',
        ])->assertOk()
            ->assertJsonPath('data.email', 'despues@example.com');

        $this->assertSame('despues@example.com', $user->refresh()->email);
    }

    public function test_the_same_email_can_be_sent_again_without_the_current_password(): void
    {
        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'antes@example.com',
        ])->assertOk()
            ->assertJsonPath('data.email', 'antes@example.com');
    }

    public function test_the_email_must_be_unique(): void
    {
        User::factory()->create(['email' => 'ocupado@example.com']);

        $user = User::factory()->create([
            'email' => 'antes@example.com',
            'password' => 'password123',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/v1/me/profile', [
            'name' => 'Yo',
            'email' => 'ocupado@example.com',
            'current_password' => 'password123',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('email');

        $this->assertSame('antes@example.com', $user->refresh()->email);
    }

    public function test_the_profile_requires_authentication(): void
    {
        $this->patchJson('/api/v1/me/profile', ['name' => 'Anonimo'])->assertUnauthorized();
    }

    public function test_a_user_can_upload_an_avatar(): void
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        $response = $this->post('/api/v1/me/avatar', [
            'file' => UploadedFile::fake()->createWithContent('avatar.png', $this->pngBytes()),
        ], ['Accept' => 'application/json'])->assertOk();

        $this->assertSame("avatars/{$user->id}.webp", $user->refresh()->avatar_path);
        $this->assertTrue(Storage::disk('media')->exists("avatars/{$user->id}.webp"));
        $this->assertNotNull($response->json('data.avatar_url'));
    }

    public function test_the_avatar_is_converted_to_webp(): void
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        $this->post('/api/v1/me/avatar', [
            'file' => UploadedFile::fake()->createWithContent('avatar.png', $this->pngBytes()),
        ], ['Accept' => 'application/json'])->assertOk();

        $contents = Storage::disk('media')->get($user->refresh()->avatar_path);

        // Firma RIFF....WEBP de los ficheros WebP.
        $this->assertSame('RIFF', substr($contents, 0, 4));
        $this->assertSame('WEBP', substr($contents, 8, 4));
    }

    public function test_non_image_files_are_rejected(): void
    {
        $user = User::factory()->create();

        Sanctum::actingAs($user);

        $this->post('/api/v1/me/avatar', [
            'file' => UploadedFile::fake()->createWithContent('notas.txt', 'no soy una imagen'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');

        $this->assertNull($user->refresh()->avatar_path);
    }

    public function test_uploading_an_avatar_requires_a_file(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->post('/api/v1/me/avatar', [], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonValidationErrors('file');
    }

    public function test_uploading_an_avatar_deletes_the_previous_one(): void
    {
        $user = User::factory()->create(['avatar_path' => 'avatars/avatar-antiguo.webp']);

        Storage::disk('media')->put('avatars/avatar-antiguo.webp', 'contenido viejo');

        Sanctum::actingAs($user);

        $this->post('/api/v1/me/avatar', [
            'file' => UploadedFile::fake()->createWithContent('avatar.png', $this->pngBytes()),
        ], ['Accept' => 'application/json'])->assertOk();

        $this->assertFalse(Storage::disk('media')->exists('avatars/avatar-antiguo.webp'));
        $this->assertTrue(Storage::disk('media')->exists("avatars/{$user->id}.webp"));
    }

    public function test_the_avatar_requires_authentication(): void
    {
        $this->post('/api/v1/me/avatar', [
            'file' => UploadedFile::fake()->createWithContent('avatar.png', $this->pngBytes()),
        ], ['Accept' => 'application/json'])->assertUnauthorized();
    }

    /**
     * Genera bytes PNG reales con GD.
     */
    private function pngBytes(int $width = 64, int $height = 64): string
    {
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, imagecolorallocate($image, 139, 92, 246));

        ob_start();
        imagepng($image);
        $bytes = ob_get_clean();

        imagedestroy($image);

        return $bytes;
    }
}
