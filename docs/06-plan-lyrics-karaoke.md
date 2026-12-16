# Plan: lyrics sincronizadas (karaoke)

Documento de **planteamiento**, no de implementación. Describe cómo añadir
letras sincronizadas con la reproducción —estilo karaoke, como en Spotify— a la
página de reproducción actual (`/now-playing`), y cómo afecta a la
reproducción aleatoria.

Nada de esto está implementado todavía: la página `/now-playing` ya tiene el
hueco preparado (`aria-label="Letra"`) para que quepa aquí.

---

## 1. Qué se quiere

- Al reproducir una canción, su letra aparece en `/now-playing` y **avanza sola**
  línea a línea, sincronizada con el audio.
- Modo **karaoke**: la línea activa se resalta y, dentro de ella, la palabra que
  se está cantando también se resalta (requiere letra con tiempos por palabra).
- Al usar la **reproducción aleatoria**, la letra cambia a la canción que suena
  (dentro de una playlist o del catálogo completo) sin que el usuario tenga que
  hacer nada.
- La letra es **editable desde el panel de administración** (importar/subir).

---

## 2. Decisión previa: de dónde salen las letras

Es lo primero que hay que decidir, porque condiciona todo lo demás.

| Opción | Ventajas | Inconvenientes |
|---|---|---|
| **A. Importación manual desde el panel** | Control total, sin dependencias, sin problemas de derechos | Trabajo manual por canción |
| **B. API externa (LRCLIB y similares)** | Automático, hay API pública gratuita | Dependencia externa, disponibilidad, y **los derechos de autor de la letra siguen en pie** |
| **C. Archivo `.lrc` subido junto al audio** | Natural para quien ya tiene las letras | Mismo trabajo manual que A |

**Recomendación: A como base (importación manual de un archivo LRC), dejando la
interfaz preparada para B más adelante.** Motivo: las letras son obra protegida
y su publicación depende de la licencia; empezar por un mecanismo donde el
sitio decide qué letra muestra evita problemas. Si más adelante se quiere
automaticidad, se añade un "buscar en LRCLIB" **además** del importador, sin
cambiar el modelo de datos.

---

## 3. Modelo de datos

Tabla nueva `song_lyrics`:

| Columna | Tipo | Para qué |
|---|---|---|
| `id` | bigint | PK |
| `song_id` | FK → `songs` | Canción (borrado en cascada) |
| `format` | enum(`lrc`, `plain`) | `lrc` = con tiempos; `plain` = solo texto |
| `content` | longtext | La letra tal cual (formato LRC) |
| `lines` | json | Versión **parseada**: `[{"time": 12.34, "text": "…", "words": [{"time": 12.34, "text": "…"}]}]` |
| `source` | string | `manual`, `lrc` (subida), `lrclib`, … |
| `language` | string, nullable | `es`, `en`, … |
| `created_at` / `updated_at` | timestamps | — |

Índices: `song_id` (único si solo hay una letra activa por canción),
`created_at`.

**Por qué guardar `lines` parseado en JSON y no parsear en cada lectura:**

- La letra se lee muchísimas veces (cada reproducción) y el parseo de LRC es
  O(n) por línea: cachearlo en la base de datos lo convierte en un `SELECT`.
- La versión parseada es también el formato que consume el frontend, así que
  no hay trabajo de parseo en el móvil.

**Una canción puede tener varias letras** (idiomas distintos). Si se quiere
mantenerlo simple: `song_id` único y, cuando llega otra, se sustituye. Es lo
que hace Spotify con la letra por defecto de cada canción.

---

## 4. Backend

### 4.1 Endpoint de lectura

```
GET /api/v1/songs/{song}/lyrics
```

Respuesta:

```json
{
  "data": {
    "song_id": 42,
    "format": "lrc",
    "lines": [
      { "time": 12.34, "text": "Primera línea", "words": [] },
      { "time": 15.10, "text": "Segunda línea", "words": [] }
    ],
    "source": "manual",
    "language": "es"
  }
}
```

- **404** si la canción no tiene letra (no es un error: la interfaz simplemente
  no pinta el panel). Mejor: `200` con `{"data": null}` para no ensuciar los
  logs de errores del cliente.
- Requiere sesión (`auth:sanctum`), como el resto del catálogo.

### 4.2 Endpoint de escritura (administración)

```
POST /api/v1/admin/songs/{song}/lyrics        (texto plano o LRC)
DELETE /api/v1/admin/songs/{song}/lyrics
```

- Acción transaccional en `app/Services/Catalog/...` (o `app/Services/Lyrics/`),
  siguiendo el patrón del proyecto: parseo + validación + guardado.
- Límite de tamaño (p. ej. 200 KB) y validación del formato LRC: si no se puede
  parsear, se rechaza con 422 y un mensaje claro.

### 4.3 Parseo de LRC

Un LRC típico:

```
[ar:Artista]
[ti:Título]
[00:12.34]Primera línea
[00:15.10]Segunda línea
[00:18.00][00:21.00]Tercera línea repetida
```

Reglas del parser:

1. Se ignoran las etiquetas de metadatos (`[ar:]`, `[ti:]`, `[al:]`, `[by:]`,
   `[offset:]`).
2. Cada etiqueta de tiempo es `[mm:ss.xx]` (o `[mm:ss.xxx]`, o `[mm:ss]`).
3. Una línea puede tener **varias** etiquetas de tiempo → se genera una entrada
   por cada una.
4. `[offset:]` se aplica como desplazamiento (en milisegundos) al final.
5. Las líneas se ordenan por tiempo.
6. Las líneas sin tiempo (`format: plain`) se muestran al principio, sin
   resaltado.

Cuidado con los casos raros: tiempos duplicados, líneas vacías, textos con
corchetes, caracteres no UTF-8.

### 4.4 Karaoke real (tiempos por palabra)

Para el resaltado **palabra a palabra** hace falta un formato con tiempos por
palabra. Hay dos vías:

- **LRC avanzado** (`[00:12.34]<00:12.34>Primera <00:12.90>palabra`): no es un
  estándar widespread, pero es el que usa la mayoría de herramientas de karaoke.
- **SRT con tiempos por token**, o **JSON** propio.

Recomendación: el parser acepta el LRC "de línea" y, si encuentra marcas por
palabra, rellena `words[]`. Si no las hay, la interfaz funciona en modo
**línea** (resalta la línea completa), que ya aporta el 80 % del efecto.

### 4.5 Rendimiento y cuellos de botella (preventivos)

| Riesgo | Mitigación |
|---|---|
| Leer la letra de la BD en cada reproducción | Cachear en Redis (`Cache::remember`, 24 h) e invalidar al guardar |
| Letra muy grande (una canción de 5 min puede tener 5 000 palabras) | Truncar el JSON a lo que se necesita y paginar/virtualizar si hace falta |
| N+1 al pintar la lista deReproducción actual | La letra se pide **solo** de la canción que suena |
| Coste de parseo en cada request | Parseo en la acción de escritura, no en la lectura |

---

## 5. Frontend

### 5.1 Componente

`frontend/src/components/LyricsPanel.tsx`:

```tsx
interface LyricsPanelProps {
  songId: number
  currentTime: number
  isPlaying: boolean
}
```

- Recibe `currentTime` **ya suavizado** desde el reproductor (no vuelve a
  subscribirse a `timeupdate`).
- Pide la letra con TanStack Query: `['lyrics', songId]`.
- Si no hay letra: no pinta nada (o un texto discreto).

### 5.2 Sincronización (el núcleo)

Estado: `activeIndex` = índice de la línea activa.

```
activeIndex = último i tal que lines[i].time <= currentTime
```

- Cálculo por **búsqueda binaria** sobre `lines` (ordenadas por tiempo): O(log n)
  en vez de O(n). Con 200 líneas no importa, pero es gratis hacerlo bien.
- **No recalcular en cada `timeupdate`**: `timeupdate` dispara ~4 veces por
  segundo; con re-render de React en cada evento, la página se atasca en
  móviles de gama media.
  - Opción recomendada: un `requestAnimationFrame` (o un `setInterval` de
    100 ms) que solo actualiza el estado **si el índice activo ha cambiado**.
  - Alternativa: mantener el índice en un `ref` y tocar el DOM directamente
    (más rápido, menos idiomático).
- Solo se actualiza el estado cuando el índice cambia → como mucho una
  actualización por línea (unas 30-60 por canción).

### 5.3 Karaoke (palabra activa)

Si `words[]` está disponible:

- Se calcula la palabra activa con la misma búsqueda binaria sobre los tiempos
  de palabra de la línea actual.
- El resaltado se aplica con un `style` calculado (no con clases por palabra):
  se parte la línea en tres trozos (antes, palabra, después) y se pintan.

### 5.4 Desplazamiento automático

- La línea activa se mantiene visible: `scrollIntoView({ block: 'center' })`
  sobre el contenedor con `scroll-behavior: smooth`.
- **Respetar `prefers-reduced-motion`**: sin scroll suave si el usuario lo
  desactivó (el proyecto ya tiene esa media query en `index.css`).
- Botón para **desactivar el auto-scroll** (el usuario quiere leer tranquilamente).
- Indicador de la posición dentro de la letra (línea X de Y).

### 5.5 Reproducción aleatoria

La letra va **ligada a la canción**, no a la cola:

- El reproductor ya cambia `current` al cambiar de canción.
- `LyricsPanel` recibe `songId` → la query de TanStack Query se invalida sola
  al cambiar la clave (`['lyrics', songId]`).
- **Precarga opcional**: pedir la letra de la siguiente canción mientras suena la
  actual, para que al cambiar no haya un hueco vacío. Se puede pedir al
  reproductor la "siguiente" de la cola; con la cola aleatoria la siguiente se
  conoce de antemano (es el orden barajado).

Cuidado: la precarga multiplica las peticiones (una por canción escuchada).
Con la caché de Redis en el backend, el coste real es bajo.

### 5.6 Interacción con `/now-playing`

- La página ya tiene un hueco reservado (`aria-label="Letra"`).
- Se propone esta disposición (móvil portrait primero):
  1. Portada + título + autor.
  2. Menú de reproducción (shuffle, anterior, play, siguiente, repeat).
  3. Barra de progreso.
  4. **Letra sincronizada** (debajo, desplazable).
  5. Información básica de la canción (álbum, año, género, duración).
- En escritorio, la letra puede ir en una columna lateral.

---

## 6. Fases de implementación (propuesta)

| Fase | Contenido | Criterio de aceptación |
|---|---|---|
| **L1** | Modelo de datos + parser LRC + endpoint de lectura | `GET /songs/{id}/lyrics` devuelve líneas con tiempo; 200 con `null` si no hay letra |
| **L2** | Panel de letras línea a línea | La línea activa avanza sola y encaja con el audio (±0,3 s) |
| **L3** | Importador en el panel de administración | Se sube un `.lrc` y aparece en `/now-playing` |
| **L4** | Resaltado por palabra (karaoke) | Con letra con tiempos por palabra, la palabra activa se resalta |
| **L5** | Precarga en la reproducción aleatoria | Al cambiar de canción no hay pantalla en blanco |

Cada fase se despliega y se prueba por separado, con sus tests (backend con
PHPUnit, frontend con Vitest).

---

## 7. Decisiones pendientes (para el usuario)

1. **¿De dónde salen las letras?** ¿Importación manual, API externa, o archivos
   `.lrc` subidos con el audio? (Recomendación: manual primero).
2. **¿Una letra por canción o varias por idioma?** (Recomendación: una, con
   campo de idioma preparado).
3. **¿Se puede editar la letra desde el panel?** (Recomendación: sí, es el
   mismo sitio que ya gestiona canciones y usuarios).
4. **¿Modo karaoke palabra a palabra desde el principio?** Requiere que la
   fuente de las letras traiga tiempos por palabra; si no, sale en la fase L4.
