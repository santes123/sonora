# Configuración del correo (Gmail)

Documento de referencia para dejar el **envío de correo** funcionando: es lo que
usa el cambio de contraseña con enlace de un solo uso (el botón «Cambiar
contraseña» del panel de administración y el «He olvidado mi contraseña» del
inicio de sesión).

---

## 1. Dónde se rellena (resumen)

Solo hay **un** fichero que tocar en cada entorno:

| Entorno | Fichero | Ruta en el servidor |
|---|---|---|
| Local | `backend/.env` | — |
| Producción | `backend/.env.production` | `/srv/sonora/app/backend/.env.production` |

Las variables son las mismas en los dos sitios. En el repositorio hay dos
plantillas con valores de ejemplo y marcadores de posición (nunca secretos):

- `backend/.env.example` → para desarrollo.
- `backend/.env.production.example` → para producción.

> El fichero de producción **no se versiona** (está en `.gitignore`). Se edita
> directamente en el servidor y no se sube nunca a GitHub.

---

## 2. Las variables y qué poner en cada una

```dotenv
# --- Correo ---
MAIL_MAILER=gmail
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=tu-cuenta@gmail.com
MAIL_PASSWORD=abcd efgh ijkl mnop        # contraseña de aplicación (16 caracteres)
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=tu-cuenta@gmail.com
MAIL_FROM_NAME="Sonora"
```

| Variable | Qué es | Valor |
|---|---|---|
| `MAIL_MAILER` | Transporte de envío | `gmail` (o `smtp`, que usa los mismos valores) |
| `MAIL_HOST` | Servidor SMTP | `smtp.gmail.com` |
| `MAIL_PORT` | Puerto SMTP | `587` (TLS) |
| `MAIL_USERNAME` | Cuenta de Gmail que envía | la dirección de Gmail |
| `MAIL_PASSWORD` | **Contraseña de aplicación** de Google (NO la contraseña de la cuenta) | la de 16 caracteres |
| `MAIL_ENCRYPTION` | Cifrado de la conexión | `tls` |
| `MAIL_FROM_ADDRESS` | Remitente | la misma cuenta de Gmail (Gmail exige que coincida con `MAIL_USERNAME`) |
| `MAIL_FROM_NAME` | Nombre que se ve en el email | `Sonora` |

En `backend/config/mail.php` está el mailer `gmail` con esos valores por
defecto (también hay un `smtp` genérico con los mismos campos). Si se cambia
el host o el puerto, se ajustan ahí o por variable de entorno.

Dos variables más, para el enlace de un solo uso:

```dotenv
# Minutos de vida del enlace y ruta del frontend donde se cambia la contraseña
AUTH_PASSWORD_RESET_EXPIRE_MINUTES=60
AUTH_PASSWORD_RESET_ROUTE=reset-password
```

---

## 3. Cómo conseguir la contraseña de aplicación de Gmail

Gmail **no** permite enviar correo con la contraseña normal de la cuenta: hay
que crear una «contraseña de aplicación».

1. Entra en la cuenta de Google que enviará los emails.
2. Activa la **verificación en dos pasos**: cuenta de Google → **Seguridad** →
   **Verificación en dos pasos** → *Activar*.
3. En la misma pantalla, dentro de **Contraseñas de aplicación**, crea una
   nueva: ponle nombre (`Sonora`) y cópiala. Google solo la muestra una vez.
4. Esa cadena de 16 caracteres (separada en cuatro grupos de cuatro) es lo que
   va en `MAIL_PASSWORD`. Los espacios no hacen falta: `abcdefghijklmnop`.

> La contraseña de aplicación se puede revocar desde el mismo apartado sin
> cambiar la contraseña de la cuenta.

---

## 4. Probarlo en local (sin Gmail)

El stack de desarrollo trae **Mailpit**: captura todos los correos y los
enseña en una interfaz web, sin enviar nada de verdad.

```bash
# Mailpit ya está levantado con el stack
# Interfaz:  http://localhost:8025
# SMTP:      localhost:1025
```

En `backend/.env` (local) deja:

```dotenv
MAIL_MAILER=smtp
MAIL_HOST=mailpit
MAIL_PORT=1025
MAIL_USERNAME=sonora
MAIL_PASSWORD=sonora
MAIL_FROM_ADDRESS=sonora@local.test
MAIL_FROM_NAME="Sonora"
```
Con esa configuración, al pedir un cambio de contraseña desde
`http://localhost:5173/admin` (o desde «He olvidado mi contraseña») el email
aparece en Mailpit con el enlace.

---

## 5. Probarlo en producción

1. Edita `/srv/sonora/app/backend/.env.production` con los valores del
   apartado 2.
2. Reinicia los contenedores para que lean el `.env`:

   ```bash
   sudo /srv/sonora/deploy/sonora.sh compose up -d --force-recreate app queue
   ```

   O simplemente, en la siguiente iteración de despliegue, `deploy.sh` ya recrea los
   contenedores: si has editado el `.env` **antes** de desplegar, no hace falta
   nada más.

3. Comprueba la configuración que ve la aplicación:

   ```bash
   sudo /srv/sonora/deploy/sonora.sh artisan config:show mail | head -40
   ```

4. Pide un cambio de contraseña desde el panel `/admin` (botón «Cambiar
   contraseña») y comprueba que llega el correo.

---

## 6. Si el enlace no llega

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Authentication failed` | `MAIL_PASSWORD` es la contraseña normal de la cuenta | Usa una contraseña de aplicación |
| `Connection refused` / timeout | Host o puerto incorrectos | `smtp.gmail.com` y `587` |
| `550 5.7.1` (no authorized) | `MAIL_FROM_ADDRESS` no coincide con `MAIL_USERNAME` | Pon la misma cuenta en los dos |
| `Unable to connect` en el panel | `MAIL_MAILER` mal escrito | Debe ser exactamente `smtp` |
| El correo llega a spam | Sin SPF/DKIM propios | Gmail está bien para un sitio pequeño; para volumen, usar un servicio transaccional |

Los errores del envío quedan en el log de la aplicación:

```bash
sudo /srv/sonora/deploy/sonora.sh logs app | grep -i mail
```

---

## 7. Nota sobre el enlace de un solo uso

- El token caduca en **60 minutos** (`config('auth.password_reset.expire_minutes')`).
- Solo se guarda su **hash** en la base de datos: el token en claro solo
  existe en el email.
- Al cambiar la contraseña se revocan las **otras sesiones** abiertas de ese
  usuario.
- La página pública es `/reset-password/<token>` y consume el token: un
  segundo uso falla.

---

## 8. Alternativas a Gmail

Si en algún momento hace falta más volumen o mejores entregabilidad, la
estructura ya lo permite: en `backend/config/mail.php` hay mailers para `ses`,
`postmark` y `resend`. Basta con cambiar `MAIL_MAILER` y rellenar sus
variables; ni el código de la aplicación ni el de la interfaz cambian.
