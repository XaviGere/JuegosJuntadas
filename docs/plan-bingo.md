# Plan — Bingo / Ruleta de contenido (propuesta, no implementado)

> Estado: **PROPUESTA**. Pendiente de aprobación del responsable antes de implementar
> (AgentRules §3: no inventar mecánicas sin validación). Al implementarse, lo aprobado se
> pasa a `docs/specs-inicial.md`.

## 1. Idea

Una ruleta cuyo contenido se elige al jugar ("relleno"). El relleno puede ser números
(bingo clásico 1–90), letras, o un **pack de medios** armado por el usuario: memes (foto /
video / audio) y canciones. Se gira, sale un ítem, se agranda y se reproduce; al terminar
queda en espera para girar de nuevo (o gira solo cada N segundos).

## 2. Ubicación y archivos

```text
src/frontend/Juegos/Bingo/
├── index.html      Pantallas: Setup (elegir relleno) · Ruleta · Editor de packs
├── style.css       Mismo sistema visual que Trivia (navbar, panel-lateral, btn-gigante…)
├── script.js       Flujo de juego: estado, giro, eliminación, modo auto
├── ruleta.js       Dibujo y animación de la ruleta (canvas) — sin lógica de juego
├── packs.js        CRUD de packs + almacenamiento de medios (IndexedDB)
├── packs-base.js   Definición de los packs prearmados (ver §3.1)
└── assets/
    ├── emojis/     50 imágenes de emojis (SVG/PNG chicos)
    └── animales/   50 fotos de animales (JPG/WebP comprimidas, ~30 KB c/u)
```

Y en el hub (`src/frontend/index.html`): reemplazar la tarjeta "Próximamente" por
**🎡 Bingo**.

## 3. Modelo de datos

**Pack** (un "relleno"):

```js
{
  id: "pack_xxx",
  nombre: "Memes",
  tipo: "medios",            // "numeros" | "letras" | "medios"
  items: [
    {
      id: "it_xxx",
      titulo: "Gato sorprendido",
      miniatura: "blob-id",  // imagen chica (≈160px) usada en la ruleta
      media: "blob-id",      // archivo original (img / video / audio)
      tipoMedia: "imagen",   // "imagen" | "video" | "audio" | "texto"
      inicio: 0, fin: null   // opcional: recorte en segundos (estribillo de una canción)
    }
  ]
}
```

### 3.1 Packs prearmados (vienen con el juego)

| Pack | Contenido | Origen de los medios | Cantidad |
|---|---|---|---|
| 🔢 **Números** | 1 a N (texto grande, voz opcional) | Generado por código | Default 90, ajustable (ej. 10–99) |
| 🔤 **Letras** | A–Z | Generado por código | 26, ajustable |
| 😀 **Emojis** | 50 emojis con nombre ("Risa", "Fuego"…) | Imágenes incluidas en `assets/emojis/` | Hasta 50, ajustable |
| 🐶 **Animales** | 50 animales con foto y nombre | Fotos incluidas en `assets/animales/` | Hasta 50, ajustable |

Además, plantillas **vacías listas para llenar** (el usuario sube sus archivos):

| Pack | Tipo de medio esperado |
|---|---|
| 😂 **Memes** | foto / video / audio |
| 🎵 **Canciones** | audio (mp3) + portada opcional, con recorte del estribillo |
| 🎬 **Escenas** | video |
| ＋ **Pack propio** | cualquier mezcla |

Reglas:

- Los packs prearmados son **de solo lectura** y se cargan desde `assets/` (no ocupan
  IndexedDB). Se pueden **duplicar** para editarlos como pack propio.
- **Cantidad ajustable** en el Setup: control "Cantidad de ítems" (slider + número),
  de 5 al máximo del pack. Opción **"Elegir al azar"** (default) o **"Elegir cuáles"**
  (grilla de miniaturas con check para marcar/desmarcar).
- La cantidad elegida se recuerda por pack en `arcade_bingo_config`.
- Peso estimado en el repo: emojis ~0,5 MB + animales ~1,5 MB → apto para GitHub Pages.
- Licencias: emojis de un set libre (**Noto Emoji**, Apache 2.0, u **OpenMoji**,
  CC BY-SA) para que se vean igual en todos los dispositivos; fotos de animales de
  dominio público / CC0 (Wikimedia Commons, Pexels, Unsplash). Se deja un
  `assets/CREDITOS.md` con la fuente de cada archivo.
- Memes y canciones **no se suben al repo** (derechos de autor): solo viven en el
  navegador de cada usuario (IndexedDB) o en packs exportados.

**Persistencia — punto clave:** `localStorage` tiene ~5 MB y solo guarda texto; no
alcanza para fotos, videos ni canciones. Propuesta:

| Dato | Dónde | Por qué |
|---|---|---|
| Metadatos de packs (nombres, títulos, orden) | IndexedDB store `packs` | Estructurado y migrable |
| Archivos (Blob) + miniaturas | IndexedDB store `medios` | Soporta cientos de MB, binario nativo |
| Preferencias del juego (modo, auto, segundos) | `localStorage` `arcade_bingo_config` | Igual que el resto del hub |

Sin dependencias: IndexedDB nativo con un wrapper chico en `packs.js`. Para la Fase 2,
`scripts/migrate_localstorage.py` no cubre blobs: los medios se migrarían a storage de
archivos del backend (agregar al `esquema_db.md` cuando se apruebe).

Extras opcionales: **Exportar/Importar pack** como `.zip` o `.json` con base64, para
pasar un pack entre dispositivos (GitHub Pages no tiene servidor).

## 4. Pantallas y flujo

1. **Setup — "Elegí el relleno"**: tarjetas con los packs (Números, Letras, Memes,
   Canciones, + Crear pack). Opciones antes de empezar:
   - ☑ **Con eliminación** (default) / ruleta normal (el ítem vuelve a la ruleta).
   - ☑ **Giro automático** cada **N** segundos (después de que termina el medio).
2. **Editor de pack**: arrastrar / elegir archivos (`<input type="file" multiple
   accept="image/*,video/*,audio/*">`). Por cada archivo se genera miniatura:
   - imagen → reducción en canvas;
   - video → frame en el segundo 1 vía `<video>` + canvas;
   - audio → miniatura opcional (subir portada) o ícono 🎵 con color.
   Editar título, recorte inicio/fin, borrar, reordenar.
3. **Ruleta (juego)** — layout de 3 columnas como Trivia:
   - Izquierda: **Historial** de salidos con miniatura y número de orden.
   - Centro: ruleta con miniaturas + puntero + botón **🎡 Girar**; contador
     "Quedan X / Y".
   - Derecha (`panel-lateral`): Relleno actual · Modo (eliminación/normal) · Auto
     (on/off + segundos) · Reiniciar · ⚙️ Configuración.
4. **Revelación**: el segmento ganador "vuela" al centro y se agranda en un modal:
   - imagen → se muestra grande (tiempo de exhibición configurable, default 5 s, o
     clic para cerrar);
   - video/audio → se reproduce; al `ended` (o al llegar a `fin`) termina;
   - números/letras → texto gigante + voz opcional (Web Speech API, "¡B 12!").
   Al terminar: se quita de la ruleta (si hay eliminación), se agrega al historial y
   vuelve a **espera** — o arranca la cuenta regresiva del modo automático.
5. **Fin**: cuando la ruleta queda vacía → modal "¡Salieron todos!" con Reiniciar.

## 5. Máquina de estados (script.js)

```text
ESPERA ──girar──▶ GIRANDO ──fin animación──▶ REVELANDO ──medio termina / cerrar──▶ ESPERA
   ▲                                                                       │
   └──────────── auto: cuenta regresiva N s ◀──────────────────────────────┘
ESPERA con 0 ítems ──▶ FIN
```

Pausa disponible en cualquier estado (detiene cuenta regresiva y medio).

## 6. Detalles técnicos de la ruleta

- **Canvas 2D**, cada segmento con su color y la miniatura recortada en círculo.
- Con muchos ítems (>24) las miniaturas no entran: se muestran solo colores y, en el
  borde, un "carrusel" de miniaturas debajo; o se dibujan las miniaturas solo en los
  segmentos cercanos al puntero. *(a decidir — ver §8)*.
- El ganador se elige **antes** de animar (`crypto.getRandomValues`), y la animación
  calcula el ángulo final para caer en ese segmento (easing `easeOutCubic`, 4–6 s,
  varias vueltas). Sonido de "tic" por segmento con Web Audio (como los otros juegos,
  respetando `arcade_config.volumen`).
- Al eliminar, la ruleta se redibuja con un segmento menos (animación corta).
- Medios: `URL.createObjectURL(blob)` al mostrar, `revokeObjectURL` al cerrar.

## 7. Etapas de implementación

1. ✅ **Implementada** — Esqueleto `Bingo/` + tarjeta en el hub + ruleta con Números y Letras (sin medios).
2. ✅ **Implementada** — Eliminación / modo normal, historial, modo automático, pausa, fin.
3. ✅ **Implementada** — Packs prearmados **Emojis** y **Animales** (assets + créditos)
   y selector de cantidad / elegir cuáles.
4. ✅ **Implementada** — IndexedDB + editor de packs con imágenes (miniaturas) +
   plantillas Memes, Canciones, Escenas.
5. ✅ **Implementada** — Video y audio: reproducción, fin automático, recorte inicio/fin.
6. ✅ **Implementada** — Exportar/Importar packs, modo oscuro, pulido, actualizar
   `specs-inicial.md`.

## 8. Decisiones pendientes del responsable

1. **Canciones**: implementado solamente con archivos locales de audio. YouTube queda
   pendiente de decisión (embed; requiere internet y no permite miniatura propia offline).
2. **¿Cartones de bingo?** Pendiente: ¿se generan cartones (imprimibles o en pantalla)
   con los ítems del pack, o solo es la ruleta y los cartones son externos?
3. **¿Puntaje / jugadores de la sala?** Pendiente: ¿se integra con salas y puntajes
   (ej. +puntos a quien canta bingo) o es independiente como Juego5?
4. **Muchos ítems**: ¿cómo mostrar la ruleta con 50–90 ítems? (solo colores + carrusel,
   o límite de ítems visibles).
5. ~~Packs incluidos~~ → **Decidido**: vienen Números, Letras, Emojis (50) y Animales
   (50) con imágenes precargadas y cantidad ajustable; Memes, Canciones y Escenas
   vienen como plantillas vacías (ver §3.1).
6. ~~Estilo de las fotos de animales~~ → **Decidido**: fotos reales (dominio público / CC0).
