# Juegos-Hub — Especificación Técnica (As-Is)

> Documento generado para que un agente IA entienda el estado **actual** del proyecto.
> Describe lo que **realmente existe y hace el código hoy**, no lo deseado.
> Las notas marcadas como `[DISCREPANCIA]` indican diferencias entre la UI/UX y el código real,
> confirmadas con el responsable del proyecto.

---

## 1. Visión General

**Juegos-Hub** (título en UI: "🎮 Arcade Hub") es una **aplicación web estática frontend-only**
para jugar *party games* locales (juntadas presenciales) en un único dispositivo.

- **Stack:** HTML5 + CSS3 + JavaScript Vanilla (sin frameworks, sin build).
- **Patrón:** SPA simulada mediante navegación entre páginas HTML independientes.
- **Persistencia:** `localStorage` del navegador (volátil, local al dispositivo).
- **Alojamiento:** apto para GitHub Pages (servir `src/frontend/`).
- **Backend:** NO implementado. Existe estructura de directorios placeholder comentada (`src/api/`, `src/core/`, `src/games/`).
- **Tests:** NO implementados. Existe estructura `tests/` con placeholders comentados.

### Filosofía de uso
Un único dispositivo (notebook/celular) actúa como "mesa". Un **moderador/juez** opera la UI
y valida manualmente las respuestas de los jugadores presenciales. No hay input de texto ni
validación automática de palabras en ningún juego (ver §5 y §6).

---

## 2. Estructura de Directorios

```
Juegos-Hub/
├── .devinrules                 # Reglas del agente (idioma ES, no tocar localStorage, etc.)
├── .env.example
├── ContextProject.md           # Contexto histórico + tarea de game design (no es spec técnica)
├── requirements.txt            # Deps Python (FastAPI, pytest...) — sin uso real aún
├── setup.bat / setup.sh        # Scripts de entorno
├── docs/
│   ├── arquitectura.puml       # 2 diagramas: estado actual + futuro fullstack
│   ├── esquema_db.md           # Esquema PostgreSQL PROPUESTO (no implementado)
│   └── specs-inicial.md        # ESTE documento
├── scripts/
│   └── migrate_localstorage.py # Script de migración LS→DB (futuro)
├── src/
│   ├── frontend/               # ★ TODO el producto vivo ★
│   │   ├── index.html          # Hub principal
│   │   ├── script.js           # Lógica del hub (salas, config global)
│   │   ├── style.css           # Estilos globales + theming CSS vars
│   │   └── Juegos/
│   │       ├── Basta/          # Juego 1 (rosco de letras) — ACTIVO
│   │       ├── Letrado/        # Juego 2 (letra aleatoria + categoría) — ACTIVO
│   │       ├── Trivia/         # Juego 3 (Mente Maestra, por equipos) — ACTIVO
│   │       ├── Bingo/          # Ruleta de números/letras — ACTIVO
│   │       ├── ConectandoLetras/ # Juego de cartas de letras — ACTIVO
│   │       ├── Juego4/         # Placeholder VACÍO (script.js sin contenido)
│   │       └── Juego5/         # Prototipo aislado de Basta (NO integrado al hub)
│   ├── api/                    # Placeholder FastAPI (todo comentado)
│   │   ├── main.py
│   │   ├── middleware/cors.py
│   │   ├── models/{database.py, schemas.py}
│   │   └── routers/{auth.py, salas.py, partidas.py}
│   ├── core/                   # Placeholder (auth.py, database.py)
│   └── games/                  # Placeholder vacío (lógica backend futura)
└── tests/                      # Placeholders comentados (pytest)
    ├── conftest.py
    ├── test_auth.py
    ├── test_salas.py
    └── test_juegos/{test_basta,test_letrado,test_trivia}_logic.py
```

**Regla de oro:** `src/frontend/` es lo único funcional. Todo lo bajo `src/api`, `src/core`,
`src/games` y `tests` son *stubs* comentados que preparan la migración futura a fullstack.

---

## 3. Persistencia (localStorage)

Toda la persistencia se hace con estas claves en `localStorage`:

| Clave | Tipo | Contenido | Quien la usa |
|---|---|---|---|
| `arcade_salas` | JSON (Array) | Lista de salas con sus jugadores | Hub + Basta/Letrado/Trivia/Conectando Letras |
| `arcade_sala_activa` | String | `idSala` de la sala seleccionada | Hub + Basta/Letrado/Trivia/Conectando Letras |
| `arcade_config` | JSON | `{ modoOscuro, volumen, idioma }` | Hub + Basta/Letrado/Trivia/Conectando Letras + Bingo (volumen) |
| `arcade_modo_oscuro` | String `"true"`/`"false"` | Estado modo oscuro (duplicado de `arcade_config.modoOscuro`) | Basta/Letrado/Trivia + Bingo; Conectando Letras la sincroniza al escribir |
| `arcade_bingo_config` | JSON | Configuración de Bingo: pack, cantidad por pack, eliminación, auto-giro y tiempos | Bingo |
| `arcade_conectando_config` | JSON | Configuración de Conectando Letras: cantidad de mazos, letras activas, especiales y segundos de revelado | Conectando Letras |
| `no_mostrar_reglas_<Juego>` | String `"true"` | Ocultar modal de reglas al cargar | Basta/Letrado/Trivia/Conectando Letras |

> `[RESUELTO]` El modo oscuro se guarda en DOS lugares por compatibilidad:
> `arcade_config.modoOscuro` (fuente de verdad, hub) y `arcade_modo_oscuro` (clave
> histórica). El hub escribe ambas al cargar y al cambiar el toggle; Basta, Letrado,
> Trivia, Bingo y Conectando Letras priorizan `arcade_config.modoOscuro` (si es
> booleano) y caen a `arcade_modo_oscuro` como respaldo. Basta y Letrado, que tienen
> toggle propio, escriben ambas claves al cambiarlo.

### 3.1 Modelo de datos en localStorage

**Sala** (`arcade_salas[i]`):
```jsonc
{
  "idSala": "1693... (Date.now().toString())",
  "nombre": "Torneo de fin de semana",
  "color": "#FF9500",
  "minimizada": false,
  "jugadores": [ /* Jugador[] */ ]
}
```

**Jugador** (dentro de `sala.jugadores[k]`):
```jsonc
{
  "id": 1693... + Math.random(),   // numérico (Date.now()+random) en creación del hub
  "nombre": "Ana",
  "color": "#FF3B30",
  "puntajeGlobal": 0               // acumulado entre todas las partidas
}
```

> Nota: el `id` del jugador es **numérico** (`Date.now() + Math.random()`) cuando se crea
> desde el hub. Los juegos lo tratan como identificador único para matchear entre
> `jugadoresPartida` y `salaActiva.jugadores`.

---

## 4. El Hub (`src/frontend/`)

Archivo: `src/frontend/index.html` + `script.js`.

### 4.1 Salas
- **Crear/Editar sala:** modal con nombre, color (paleta de 30 colores predefinidos `treintaColores`)
  y lista de jugadores temporales (cada uno con nombre + color único dentro de la sala).
- **Validación de color:** los colores ya usados por otros jugadores de la sala se bloquean
  en la paleta. No pueden repetirse colores dentro de una sala.
- **Sala activa:** se marca una sala como activa (★). Solo una puede estar activa.
  Su `idSala` se guarda en `arcade_sala_activa`. Los juegos leen esta clave al arrancar.
- **Minimizar:** cada sala se puede colapsar (➕/➖).
- **Ranking:** los jugadores se ordenan por `puntajeGlobal` descendente. El primer puesto
  (solo si tiene >0 puntos) se resalta con el color de la sala.

### 4.2 Configuración global (modal ⚙️)
- **Modo oscuro** → `arcade_config.modoOscuro` (togglea clase `dark-mode` en `body`).
- **Volumen** (0–100) → `arcade_config.volumen` (usado por Web Audio API en los juegos).
- **Idioma** (es/en/pt) → `arcade_config.idioma` (almacenado, sin i18n real implementado).
- **Login:** botón "Iniciar Sesión" que solo muestra un `alert('Próximamente')`. No hay auth.

### 4.3 Grid de juegos
El hub muestra **5 tarjetas activas**: Basta, Letrado, Trivia, Bingo y Conectando Letras.
> `[HECHO]` **Juego4 y Juego5 NO están enlazados desde el hub.** Solo se accede a ellos
> abriendo directamente su `index.html`. Confirmado: Juego5 es un prototipo aislado y
> Juego4 es un placeholder vacío.

---

## 5. Juego: Basta (`src/frontend/Juegos/Basta/`)

Juego de rosco estilo *Pasapalabra*. **Validación manual**: el jugador dice una palabra que
empiece con la letra y pertenezca a la categoría; el moderador hace clic en la letra para
marcarla como acertada. No hay input de texto.

### 5.1 Configuración de partida (`configJuego`)
```js
{
  tiempo: 15,                    // segundos por turno
  rondas: 3,
  pasapalabras: 2,               // máx por jugador
  formaTablero: 'disco',         // 'disco' | 'circulos' | 'cuadrado'
  reglaPasapalabra: 'reset',     // 'reset' | 'add1' | 'none' (al avanzar ronda)
  completitud: false,            // tiempo extra cuando queda 1 jugador
  tiempoExtraCompletitud: 0,
  letrasActivas: "ABCDEFGHIJLMNOPRSTUV".split(""),  // 20 letras (sin K,Ñ,W,X,Y,Z)
  categoriasActivas: ["Película","Comida","Animal","Marca","País",
                      "Profesión","Color","Serie","Nombre Mujer","Nombre Hombre"]
}
```
- Mínimo **4 letras** para guardar la config (validación en `guardarConfigJuego`).
- Las letras se eligen de `todasLasLetrasPosibles` = A–Z incluyendo Ñ.

### 5.2 Formas del tablero (`dibujarTablero`)
- **disco:** SVG donut (`<path>` con arcos), viewBox `0 0 600 600`, elástico.
- **circulos:** divs `.letra-flotante` posicionados en círculo por trigonometría.
- **cuadrado:** divs distribuidos en el perímetro de un cuadrado.

### 5.3 Contador / Reloj
- Elemento `#contador` (centro del tablero). Muestra: `▶` (idle), la **categoría** durante
  2s al inicio de cada ronda, el **número de segundos** durante el turno, `💀` al eliminar,
  `🏆` al ganar, `✖` si nadie supera la ronda.
- Color de fondo del reloj = color del jugador en turno.
- Tick de audio (Web Audio API, 800Hz sine) cuando el tiempo restante ≤ 25% del turno.
- `tocarReloj()` (clic en el reloj) = **usar pasapalabra** (consume 1 y pasa turno).

### 5.4 Flujo de ronda
1. `prepararRonda()`: reinicia `letrasDisponibles`, resetea `pasapalabras` según
   `reglaPasapalabra`, `turnoIndex=0`, dibuja tablero.
2. `iniciarTurno()` → si `primerTurnoDeRonda`: muestra categoría 2s, luego `iniciarContadorReal()`.
3. Durante el turno: clic en letra → `manejarClickLetra` la marca `usada`, la quita de
   `letrasDisponibles`. Si quedan letras → `pasarTurno()`. Si no quedan → `verificarVictoria()`.
4. Tiempo agotado → `eliminarJugadorActualConPausa()` (pausa 2s con 💀).
5. Fin de ronda → `avanzarRonda()`: `rondaActual++`, `rotarJugadores()` (rota orden),
   si `rondaActual > rondas` → `finalizarPartidaYGuardarGlobal()`.

### 5.5 Puntuación (AS-IS del código)
> `[DISCREPANCIA CONFIRMADA]` El modal de reglas dice "+50 acierto, +100 sobrevivir,
> +200 último en pie". **El código real hace otra cosa:**

| Evento | Puntos (código real) |
|---|---|
| Acertar una letra | **0** (no suma nada; solo pasa turno) |
| Completar todo el tablero (`verificarVictoria`) | +100 a cada jugador vivo |
| Qedar último en pie (`eliminarJugadorActualConPausa`, sin `completitud`) | +100 al último |
| Sobrevivir ronda (otros) | 0 |
| Nadie supera la ronda | 0 (fin sin puntos) |

Al finalizar la partida, `puntosMesa` de cada jugador se suman a `puntajeGlobal` de la sala
en `arcade_salas` y se persiste.

### 5.6 Eliminación y fin de ronda
- Si `jugadoresVivos.length === 0` → fin sin puntos, avanza ronda.
- Si `jugadoresVivos.length === 1` y **no** hay modo `completitud` → último en pie gana +100.
- Si hay modo `completitud` y queda 1 jugador → sigue jugando solo con `tiempoExtraCompletitud`
  extra hasta completar el tablero o agotar tiempo.

### 5.7 Controles
- Pausa (`alternarPausa`), Reiniciar ronda (`reiniciarRondaManual`, confirmación),
  Reiniciar partida completa (`pedirReinicioCompleto`, borra `puntosMesa` y vuelve a ronda 1),
  Configuración (`abrirConfigJuego`).

---

## 6. Juego: Letrado (`src/frontend/Juegos/Letrado/`)

Juego de letra aleatoria + categoría. **Validación manual**: el jugador dice una palabra que
**contenga** la letra mostrada y pertenezca a la categoría; el moderador hace clic en el
centro para marcar acierto y pasar turno.

### 6.1 Configuración (`configJuego`)
```js
{
  tiempo: 10,                    // segundos por turno
  rondas: 3,
  pasapalabras: 2,
  reglaPasapalabra: 'reset',     // 'reset' | 'add1' | 'none'
  ocurrenciasPorLetra: 1,        // cuántas veces aparece cada letra en la bolsa
  letrasActivas: "ABCDEFGHIJLMNOPRSTUV".split(""),
  categoriasActivas: ["Películas","Países","Comida","Marcas",
                      "Deportes","Animales","Colores"]
}
```
- Mínimo **1 letra** para jugar.

### 6.2 Mecánica de letras (bolsa)
- `generarBolsaLetras()`: crea `bolsaLetras` con cada letra repetida `ocurrenciasPorLetra` veces.
- `obtenerLetraAleatoria()`: saca una letra al azar de la bolsa (sin reposición).
- Cuando la bolsa se vacía → `verificarVictoria()` (completar abecedario).

### 6.3 Contador / Reloj (alta precisión)
- A diferencia de Basta (enteros), Letrado usa **milisegundos** con `Date.now()`.
- Display `#timerDisplay` formato `seg.decimas` (ej. `9.83`).
- Intervalo cada **30ms** recalcula `tiempoRestanteMS = tiempoLimiteMS - (Date.now()-tiempoInicio)`.
- Clase `peligro` cuando `tiempoRestanteMS <= 5000`.
- Pausa guarda `tiempoPausado` y al reanudar setea `tiempoLimiteMS = tiempoPausado`.
- Tick de audio cuando faltan ≤5s.

### 6.4 Interacción
- `tocarCentro()` (clic en círculo central): arranca el juego si estaba idle, o **pasa turno
  con nueva letra** (acierto implícito).
- `usarPasapalabra()` (botón, `stopPropagation`): consume 1 pasapalabra, pasa turno **sin
  cambiar letra** (`iniciarTurno(false)`).
- Categoría: se muestra 2s al inicio de cada ronda (`primerTurnoDeRonda`).

### 6.5 Puntuación (AS-IS del código)
> `[DISCREPANCIA CONFIRMADA]` El modal dice "+75 acierto, +100 sobrevivir, +150 completar
> abecedario". **El código real:**

| Evento | Puntos (código real) |
|---|---|
| Acertar (clic centro) | **0** |
| Último en pie | +100 |
| Completar bolsa (`verificarVictoria`) | +100 a cada vivo |

Al finalizar, `puntosMesa` → `puntajeGlobal` en `arcade_salas`. Muestra modal de resultado
(`mostrarResultado`) y redirige al hub.

### 6.6 Fin de ronda / partida
- `avanzarRonda()`: `rondaActual++`, `rotarJugadores()`, `prepararRonda()`.
- Si `rondaActual > rondas` → `finalizarPartidaYGuardarGlobal()`.

---

## 7. Juego: Trivia / "Mente Maestra" (`src/frontend/Juegos/Trivia/`)

Juego de preguntas **por equipos** con banco de preguntas cargado desde `preguntas.json`.
Un moderador lee la pregunta, el equipo responde, y el moderador valida (✔/✖).

### 7.1 Banco de preguntas (`preguntas.json`)
Array de objetos:
```jsonc
{
  "tematica": "Cultura General",
  "pregunta": "¿Cuál es la capital de Francia?",
  "respuesta": "París",
  "dificultad": "facil",   // "facil" | "medio" | "dificil"
  "puntos": 100            // 100 / 150 / 200 según dificultad
}
```
- Se carga vía `fetch('preguntas.json')` al iniciar. Si falla, hay un fallback hardcodeado
  de 3 preguntas.
- **Banco actual (456 preguntas)** distribuidas en 10 temáticas de cultura general:
  Cultura General (56), Ciencia (50), Historia (50), Geografía (50), Deportes (50),
  Arte (40), Música (40), Literatura (40), Cine (40), Tecnología (40).
- Distribución por dificultad: facil (180), medio (176), dificil (100).
- Puntos por dificultad: facil=100, medio=150, dificil=200.

### 7.2 Configuración (`configJuego`)
```js
{
  rondas: 3,
  dificultadInicial: "facil",
  modoDificultadIncremental: false,// cada 3 preguntas sube de nivel
  categoriasActivas: [ /* 10 temáticas de cultura general */ ],
  dificultadesActivas: ["facil","medio","dificil"]
}
```
> `[CAMBIO]` **`modoRobo` y `modoRevancha` fueron eliminados** del código, del HTML y del
> CSS. Ya no existen toggles ni funciones relacionadas (`iniciarRevancha`, `calificarRevancha`,
> `alternarModoRoboPlaceholder`, `actualizarBotonRoboUI`).

### 7.3 Fase 1 — Setup de equipos
- Pantalla `#pantallaSetup`: cantidad de equipos (2–4), color por equipo
  (`var(--equipo-1..4)`).
- **Aleatorio** (`generarEquiposAleatorios`): mezcla jugadores y reparte round-robin.
- **Manual** (`prepararAsignacionManual`): clic en cada jugador rota su equipo (1→2→...→N).
  Validación: ningún equipo vacío.
- `irAlTablero()` → oculta setup, muestra `#pantallaJuego`.

### 7.4 Fase 2 — Motor de juego
- `prepararRonda()`: elige `tematicaRonda` (primera temática con ≥ `equipos.length` preguntas).
- `iniciarTurno()`: equipo actual, obtiene pregunta con `obtenerPreguntaConDificultad(numeroPreguntaGlobal)`.
- `numeroPreguntaGlobal++` en cada turno (contador global de preguntas).
- La pregunta usada se marca en `preguntasUsadasEnPartida` y se saca de `preguntasDisponibles`.

### 7.5 Contador / Reloj
- `#relojTrivia`: cuenta regresiva **30s fijo** (enteros, intervalo 1s).
- `forzarRespuesta()`: revela la respuesta sin esperar el tiempo.
- A ≤10s el reloj cambia a color `var(--danger-color)`.
- A 0s → `revelarRespuesta()`.

### 7.6 Validación
- `revelarRespuesta()` muestra la respuesta correcta + botones ✔/✖.
- `calificarRespuesta(true)` → `equipos[turno].puntos += pregunta.puntos`.
- `calificarRespuesta(false)` → sin puntos; pasa al siguiente turno.
> `[CAMBIO]` El **modo revancha** (robo de 50% por el siguiente equipo) fue eliminado.
> Ya no existe `iniciarRevancha` ni `calificarRevancha`.

### 7.7 Dificultad incremental
`calcularDificultadActual(n)`: si `modoDificultadIncremental`, sube un nivel cada 3 preguntas
desde `dificultadInicial`, hasta `dificil`.

### 7.8 Puntuación y fin de partida
- Los puntos viven en `equipos[i].puntos` (no en `puntajeGlobal` durante la partida).
- `finalizarPartida()`: divide los puntos del equipo equitativamente entre sus integrantes
  (`Math.floor(eq.puntos / eq.jugadores.length)`) y los suma al `puntajeGlobal` de cada
  jugador en `arcade_salas`. Persiste y redirige al hub.

### 7.9 Controles
- Pausa, Reiniciar ronda (devuelve la pregunta actual al pozo), Reiniciar partida completa
  (puntos a 0, recarga `preguntasDisponibles` desde `dbPreguntas`), Configuración
  (pausa automática al abrir, reanuda al cerrar si no estaba pausado manualmente).

> `[RESUELTO]` Las **dos definiciones duplicadas** de `abrirConfigJuego`/`guardarConfigJuego`
> fueron consolidadas en una sola. La versión única gestiona dificultad incremental, temáticas
> y dificultades activas. `configTemporal` ahora solo contiene `{ categorias: [] }`.

---

## 8. Juego: Bingo (`src/frontend/Juegos/Bingo/`)

Ruleta de contenido implementada en las **etapas 1 a 6** del plan de Bingo. Es un
juego independiente: no lee salas, no usa jugadores del hub y no modifica `puntajeGlobal`.
Incluye packs prearmados, packs personalizados con IndexedDB, imágenes, video, audio,
recortes de reproducción y exportación/importación de packs.

### 8.1 Packs y setup
- **Números**: genera ítems del 1 a N. Cantidad ajustable entre 10 y 99; default 90.
- **Letras**: genera A–Z (26 letras, sin Ñ), sin cantidad ajustable.
- **Emojis**: 50 ítems prearmados con nombre visible e imagen en
  `assets/emojis/<codepoint>.png`.
- **Animales**: 50 ítems prearmados con nombre visible e imagen en
  `assets/animales/<slug>.jpg`.
- Los packs base son de solo lectura, pero pueden **duplicarse** como packs propios;
  al duplicarlos sus imágenes se copian a IndexedDB mediante `fetch(...).blob()`.
- Hay plantillas vacías **Memes** 😂, **Canciones** 🎵, **Escenas** 🎬 y **＋ Crear pack**.
  Al elegir una se crea un pack propio y se abre el editor.
- Los packs propios aparecen como tarjetas con conteo de ítems y acciones **Editar**,
  **Duplicar**, **Exportar** y **Borrar** (borrado con confirmación). Además hay un botón
  **⬆ Importar pack** para archivos `.json` exportados.
- Cada ítem base tiene `{ id, etiqueta, color }`; los ítems con imagen agregan
  `{ imagen, tipoMedia: 'imagen' }`. Los colores rotan una paleta fija de 8.
- El setup permite configurar cantidad (slider + número sincronizados), eliminación,
  giro automático, segundos de auto-giro (3–120) y tiempo de exhibición (2–60).
- En Emojis/Animales la cantidad es ajustable entre 5 y 50 (default 50). En packs propios
  el mínimo es 2 y el máximo/default es la cantidad real de ítems del pack.
- Los packs seleccionables tienen dos modos:
  - **Al azar** (default): al armar la partida se toman N ítems sin repetición mediante
    mezcla Fisher–Yates con `crypto.getRandomValues` y rechazo contra sesgo de módulo.
  - **Elegir cuáles**: grilla de miniaturas con nombre y checkbox, botones **Todos** /
    **Ninguno** y contador "X seleccionados". La cantidad jugada es la cantidad marcada;
    el slider se oculta. Con menos ítems que el mínimo del pack, **Ir a la Ruleta** queda
    deshabilitado y se muestra un aviso.
- Un pack propio necesita al menos 2 ítems para poder jugar.
- Si una imagen no existe, no cargó o falla, la ruleta, la grilla, la revelación y el
  historial usan la etiqueta de texto como fallback; el juego no se interrumpe.

### 8.2 Configuración persistida
Bingo usa la clave `arcade_bingo_config` con esta forma:

```js
{
  packId: 'numeros',
  cantidades: { numeros: 90, emojis: 50, animales: 50 },
  modosSeleccion: { emojis: 'azar', animales: 'azar' }, // 'azar' | 'manual'
  seleccion: { emojis: [], animales: [] },              // ids marcados en modo manual
  eliminacion: true,
  auto: false,
  segundosAuto: 10,
  segundosExhibicion: 5
}
```

La lectura usa `try/catch`; si falta o está corrupta se aplican valores por defecto y se
limitan los rangos numéricos. Los ids de `seleccion` que no existen en el pack se descartan,
se eliminan duplicados y los modos desconocidos vuelven a `'azar'`; las configuraciones
anteriores sin `modosSeleccion`/`seleccion` siguen siendo válidas. Los packs propios agregan
entradas dinámicas en `cantidades`, `modosSeleccion` y `seleccion` usando el id de cada pack.
Si el `packId` guardado ya no existe (por ejemplo, porque el pack fue borrado), la
configuración vuelve automáticamente a `'numeros'`.

### 8.3 Packs propios: IndexedDB y editor
`packs.js` encapsula IndexedDB con Promesas en la base **`arcade_bingo`**, versión 1:

| Store | keyPath | Contenido |
|---|---|---|
| `packs` | `id` | Metadatos del pack y lista de ítems |
| `medios` | `id` | `{ id, blob, tipo, tamano, creado }` para archivos y miniaturas |

La API expuesta es `listarPacks`, `obtenerPack`, `guardarPack`, `borrarPack`,
`guardarMedio(blob)`, `obtenerMedio(id)` y `borrarMedio(id)`. Al borrar un pack también
se borran los medios referenciados por sus ítems. Si IndexedDB no está disponible o la
cuota falla, se muestra un toast y los packs base siguen funcionando.

Modelo de pack propio:

```js
{
  id, nombre, icono,
  tipo: 'medios',
  plantilla: 'memes' | 'canciones' | 'escenas' | null,
  items: [{
    id, titulo,
    miniatura,   // id de medio con imagen JPEG/WebP generada o portada
    media,       // id de medio con el archivo original
    tipoMedia: 'imagen' | 'video' | 'audio',
    inicio: 0,
    fin: null
  }],
  creado, actualizado
}
```

El editor (`#pantallaEditor`) permite:
- editar nombre e ícono/emoji del pack;
- arrastrar y soltar archivos o elegirlos con `<input type="file" multiple>`;
- aceptar `image/*`, `video/*` y `audio/*` no vacíos de hasta 200 MB por archivo;
- editar títulos (por defecto, nombre de archivo sin extensión), mover arriba/abajo y
  borrar ítems;
- generar miniaturas de ~160 px: reducción para imágenes, frame al segundo 1 (o 10% si
  el video es más corto) para videos, y portada o ícono 🎵 generado en canvas para audios;
- elegir una portada de imagen para audios;
- configurar **Desde (s)** / **Hasta (s)** en audio y video, validando
  `inicio < fin <= duración`, y probar el recorte en el editor.

Los ObjectURL se agrupan por contexto (`setup`, `editor`, `juego`, `revelacion`) y se
revocan al salir de cada contexto para no filtrar memoria ni romper imágenes visibles.

### 8.4 Exportación e importación de packs
La acción **Exportar** crea un único `.json` descargado con un `<a download>` generado
dinámicamente. El formato es:

```js
{
  formato: 'arcade-bingo-pack',
  version: 1,
  pack: { /* metadatos e ítems serializados */ },
  medios: {
    '<id-medio>': { tipo: '<MIME>', dataBase64: '<contenido>' }
  }
}
```

La exportación lee los medios secuencialmente para evitar picos innecesarios de memoria.
La importación:
- acepta archivos JSON de hasta 300 MB;
- exige `formato` y `version` correctos;
- valida estructura, textos, recortes, referencias y que no se reutilicen medios entre
  ítems distintos;
- valida tipos MIME permitidos (`image/*`, `video/*`, `audio/*`), que el medio principal
  coincida con `tipoMedia` y que cada miniatura sea imagen;
- valida que cada medio decodificado no esté vacío ni supere 200 MB;
- regenera ids de pack, ítems y medios para no pisar packs existentes;
- muestra errores con toast y limpia medios parcialmente guardados si la importación falla.

Los datos importados se insertan en DOM con `textContent`/propiedades, sin `eval` ni
`innerHTML`.

### 8.5 Estados y sorteo
Estados: `'espera'`, `'girando'`, `'revelando'` y `'fin'`, más la bandera `pausado`.
El botón **Girar** solo está habilitado en `'espera'`, sin pausa y con ítems disponibles.

Al armar la partida, Números y Letras se generan por código; los demás packs usan la muestra
al azar o los ids marcados en modo manual. El ganador se elige antes de animar con
`crypto.getRandomValues` usando rechazo para evitar sesgo de módulo. `ruleta.js` solo dibuja
y anima el canvas; no contiene lógica de juego. Las etiquetas de texto se dibujan radialmente
con el extremo exterior pegado al aro. Las imágenes se precargan con `new Image()` y se dibujan
como miniaturas circulares cerca del aro cuando terminan de cargar; en packs base se cachean por
ruta y en packs propios usan ObjectURL de sus miniaturas en IndexedDB. Si fallan, se mantiene
la etiqueta de texto.

Durante el giro emite ticks por cada borde de segmento cruzado, con Web Audio y volumen de
`arcade_config.volumen` (default 50 si falta o es inválido).

### 8.6 Revelación, medios, eliminación e historial
Al terminar el giro se abre un modal con el texto `Salida #N` y el ítem revelado coincide
con el segmento calculado por `indiceBajoPuntero()` de la ruleta.

- **Texto/imagen**: la imagen se muestra grande dentro de `.media-grande` con
  `object-fit: contain`; si no hay imagen o falla, se usa la etiqueta en tipografía
  gigante. La revelación se cierra con **✔ Listo, seguir** o automáticamente tras
  `segundosExhibicion`.
- **Video**: usa `<video controls>`, intenta autoplay y respeta el recorte. Si el
  navegador bloquea autoplay con sonido, reintenta muteado y muestra **🔊 Activar sonido**.
- **Audio**: muestra la portada grande y un `<audio controls>` con autoplay.
- En audio/video no corre el temporizador de exhibición: la revelación termina en `ended`
  o al alcanzar `fin` mediante `timeupdate`. Empieza en `inicio` y los valores `inicio` /
  `fin` se interpretan en segundos.
- Los medios usan volumen `arcade_config.volumen / 100`. **↺ Repetir** vuelve al inicio
  del recorte; **✔ Listo, seguir** corta la reproducción y continúa el flujo.

Al cerrar la revelación:
- en modo **con eliminación**, el ítem se quita de la ruleta y esta se redibuja;
- en modo **normal**, el ítem queda disponible y puede repetirse;
- el ítem se agrega al historial (más reciente arriba) con número de orden; los ítems con
  imagen usan una miniatura de 42×42 y los de texto conservan la tarjeta de color;
- se actualizan el contador "quedan en la ruleta" y el badge `<Pack> · X / Y`;
- si no quedan ítems, el estado pasa a `'fin'` y se muestra "¡Salieron todos!".

Los medios se pausan/detienen y los ObjectURL de revelación se revocan al cerrar, reiniciar
o volver al setup. Si la carga o reproducción del medio falla, la revelación vuelve al texto
del ítem y usa el temporizador normal de exhibición para no bloquear la partida.

### 8.7 Auto-giro, pausa y controles
- Si `auto` está activo, al volver a `'espera'` se muestra "Auto-giro en N s" y gira solo
  al llegar a 0.
- La pausa detiene la cuenta regresiva del auto-giro, el temporizador de exhibición y el
  medio visible; al reanudar continúan desde el tiempo/posición restante. Si se pausa
  durante el giro, el efecto se aplica al terminar la animación.
- Los botones laterales **Modo** y **Giro automático** alternan la configuración en
  cualquier momento, la persisten y actualizan la UI. Desactivar auto cancela la cuenta en curso.
- **Reiniciar** pide confirmación, restaura los ítems según el modo del pack, vacía el
  historial y vuelve a `'espera'`. En modo **Al azar** se sortea una nueva muestra; en modo
  **Elegir cuáles** se conservan exactamente los ids marcados.
- **⚙️ Configuración** pide confirmación y vuelve al setup descartando la partida actual.
- Barra espaciadora o Enter giran si el estado lo permite, ignorando el atajo cuando el
  foco está en un input, textarea, select o contenido editable.

### 8.8 Modo oscuro, estados vacíos y accesibilidad
- Las pantallas de setup, editor, tarjetas de packs, modales y revelación de medios usan
  variables CSS y conservan contraste con `body.dark-mode`.
- Los packs sin ítems muestran el estado vacío "Este pack no tiene ítems: agregá archivos";
  al agregar el primero se actualiza la lista sin recargar.
- Los controles importantes tienen `label`, `aria-label` o `aria-pressed` según corresponda;
  el contenedor de toasts usa `aria-live="polite"` y los modales principales usan
  `role="dialog"`/`aria-modal`.
- Al abrir un modal se enfoca su acción principal o primer control; al cerrarlo se intenta
  devolver el foco al control origen. Si ese control quedó deshabilitado o fuera del DOM,
  la revelación usa **Girar** como destino de respaldo.
- Escape cierra el modal de confirmación. No cierra los modales de juego (revelación/fin),
  para evitar perder o cortar accidentalmente el flujo de una salida.

---

## 9. Juego: Conectando Letras (`src/frontend/Juegos/ConectandoLetras/`)

Juego de cartas para **2 a 7 jugadores** de la sala activa. Cada jugador tiene su propio
mazo. En cada ronda todos dan vuelta una carta al mismo tiempo y las cartas sobre la mesa
forman las reglas de la palabra que hay que decir. No hay input de texto ni validación
automática: los jugadores/moderador deciden manualmente quién perdió. Gana quien se queda
sin cartas; si varios lo logran en la misma ronda, empatan.

### 9.1 Archivos y conexión con el hub

```text
ConectandoLetras/
├── index.html   # estructura de setup, mesa, modales y panel lateral
├── style.css    # estética del hub con variables CSS y modo oscuro
├── mazo.js      # composición, mezcla y reparto (funciones puras)
└── script.js    # flujo de partida, UI y persistencia
```

- Lee `arcade_salas`, `arcade_sala_activa` y `arcade_config` al arrancar.
- Requiere sala activa con entre **2 y 7 jugadores**. Si no hay sala, tiene menos de 2 o
  tiene más de 7 jugadores, muestra un aviso claro con enlace al hub; no redirige
  automáticamente.
- Los nombres y datos de jugadores se insertan con `textContent`/`createElement`; no se
  usa `innerHTML` con datos de usuario.

### 9.2 Composición del mazo

Cada mazo grande tiene **120 cartas**. La cantidad de mazos es configurable (1 por
defecto, mínimo 1) y multiplica la composición completa.

**Cartas azules (52): la palabra debe contener la letra.**

A 4 · B 1 · C 2 · D 2 · E 4 · F 1 · G 1 · H 1 · I 2 · J 1 · K 1 · L 3 · M 2 · N 3 ·
Ñ 1 · O 4 · P 2 · Q 1 · R 3 · S 3 · T 3 · U 2 · V 1 · W 1 · X 1 · Y 1 · Z 1

**Cartas rojas (45): la palabra no debe contener la letra.**

A 2 · B 2 · C 2 · D 2 · E 2 · F 2 · G 2 · H 1 · I 2 · J 1 · K 1 · L 2 · M 2 · N 2 ·
Ñ 1 · O 2 · P 2 · Q 1 · R 2 · S 2 · T 2 · U 2 · V 2 · W 1 · X 1 · Y 1 · Z 1

**Cartas especiales (23):**

| Carta | Cantidad | Efecto |
|---|---:|---|
| Cambio | 6 | En esa ronda las rojas pasan a ser obligatorias y las azules, prohibidas |
| Tema obligatorio | 10 | La palabra debe ser del tema; se sortea al revelar la carta entre País, Animal, Comida, Nombre, Película y Famoso |
| Longitud: exactamente 2 sílabas | 2 | Restringe la palabra |
| Longitud: exactamente 3 sílabas | 2 | Restringe la palabra |
| Longitud: 4 o más sílabas | 2 | Restringe la palabra |
| Desafío: deletrear la palabra | 1 | Hay que deletrearla después de decirla |

### 9.3 Configuración persistida

Conectando Letras usa la clave `arcade_conectando_config` con esta forma:

```js
{
  cantidadMazos: 1,
  segundosRevelado: 3,
  letrasActivas: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'Ñ', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'],
  especialesActivos: {
    cambio: true,
    tema: true,
    longitud2: true,
    longitud3: true,
    longitud4mas: true,
    deletrear: true
  }
}
```

- La grilla de letras reproduce el patrón de Basta. Desactivar una letra excluye sus
  cartas azules **y** rojas.
- Cada tipo de especial puede activarse o desactivarse de forma independiente.
- `segundosRevelado` es la cuenta regresiva hasta dar vuelta las cartas (default 3,
  mínimo 1).
- No se edita la cantidad de cartas por letra.
- Si la configuración genera menos cartas que jugadores, el reparto se bloquea con un
  aviso para activar más cartas o sumar mazos.
- Si se cambia la configuración durante una partida, el nuevo mazo se aplica al próximo
  reparto; los segundos se usan desde la próxima ronda.

### 9.4 Aleatoriedad y reparto

`mazo.js` no depende del DOM. Expone funciones puras en `window.ConectandoMazo` para el
navegador y en `module.exports` para verificación con Node:

- `construirMazo(config)`: genera las cartas sin mezclar.
- `mezclar(cartas)`: Fisher–Yates con `crypto.getRandomValues` y muestreo por rechazo
  para evitar sesgo de módulo; no muta el array recibido.
- `repartirAleatorio(cartas, cantidadJugadores)`: mezcla y reparte entre 2 y 7 jugadores.
  Si el total no es divisible, algunos jugadores reciben una carta más.
- `elegirTemaAleatorio()`: sortea el tema de una carta Tema al revelarla.

### 9.5 Flujo de una partida

1. **Setup:** muestra jugadores, configuración y botón **Repartir cartas**.
2. **Reparto:** se construye el mazo total, se mezcla y se reparte al azar entre los
   jugadores de la sala.
3. **Inicio de ronda:** se mezcla el mazo de cada jugador. La mesa muestra los dorsos y
   una cuenta regresiva visible de N segundos.
4. **Revelación:** al llegar a cero se dan vuelta todas las cartas juntas, una carta de
   arriba por jugador. Si sale Tema obligatorio, el tema se sortea en ese momento.
5. **Juego:** no hay turnos ni reloj. Todos dicen palabras que cumplan las cartas de la
   mesa y el grupo decide cuándo cerrar la ronda.
6. **Cierre:** se presiona el botón con el nombre del perdedor. Ese jugador recibe todas
   las cartas reveladas de la ronda en su mazo. Si las cartas no tienen solución, el
   botón **Saltear ronda** (junto a los botones de perdedor, con confirmación previa)
   devuelve cada carta al mazo de su dueño, sin repartirlas ni dar puntos: nadie pierde
   y se arranca la ronda siguiente.
7. Después de cada cierre se revisa si algún jugador quedó sin cartas. Si hay uno, gana;
   si hay varios, empatan. La partida termina inmediatamente.
8. **Puntaje:** cada ganador suma **+100** a `puntajeGlobal` dentro de `arcade_salas` y
   se muestra el modal de fin.

La pausa detiene la cuenta regresiva si todavía no se revelaron cartas; durante la ronda
deshabilita los botones para marcar perdedor. **Terminar partida** pide confirmación,
descarta la partida actual sin sumar puntos y vuelve al setup.

### 9.6 Cancelaciones (no se marcan en pantalla)

Las cancelaciones son parte de la atención de los jugadores y la UI no las resalta:

- la misma letra en azul y roja se cancela;
- dos cartas de tema se cancelan entre sí;
- dos cartas de longitud se cancelan entre sí;
- un número par de cartas Cambio se cancela entre sí.

---

## 10. Juego4 (`src/frontend/Juegos/Juego4/`)

**Placeholder vacío.** `script.js` no tiene contenido. `index.html`/`style.css` existen pero
sin lógica. No está enlazado desde el hub. Confirmado: slot de reserva sin juego asignado.

---

## 11. Juego5 (`src/frontend/Juegos/Juego5/`)

**Prototipo aislado** de Basta (versión simplificada). Confirmado: prototipo independiente.

### Diferencias clave con Basta:
- **NO se integra al hub**: no lee `arcade_salas`, no hay sala activa, no hay jugadores del
  hub, no persiste `puntajeGlobal`. Es totalmente standalone.
- **NO hay sistema de turnos/jugadores/eliminación**: es solo un tablero de letras + reloj.
- Reloj simple: `tiempoMaximo=15`, cuenta regresiva entera, `tocarReloj()` resetea a 15 y
  arranca. Pausa/reanudar básico.
- Clic en una letra solo togglea la clase `usada` (marcado visual, sin lógica de juego).
- `tirarCategoria()` elige al azar de `categoriasBasta` (lista hardcodeada de 12).
- Config modal: tiempo (≥5), letras activas, categorías (agregar/eliminar).
- Render: ruleta de divs `.letra` en círculo (radio 190px, centro 230,230), coordenadas
  absolutas en px (no responsive como Basta).

---

## 12. Sistemas transversales (compartidos por Basta, Letrado y Trivia)

### 12.1 Conexión con el hub
Los 3 juegos arrancan leyendo:
```js
let salasHub = JSON.parse(localStorage.getItem('arcade_salas')) || [];
let idSalaActiva = localStorage.getItem('arcade_sala_activa');
let salaActiva = salasHub.find(s => s.idSala === idSalaActiva);
```
Si no hay sala activa o no tiene jugadores → `window.location.href = '../../index.html'`
(redirige al hub). Por eso **es obligatorio crear y activar una sala antes de jugar**.

### 12.2 Jugadores de partida vs jugadores del hub
Cada juego crea `jugadoresPartida` mapeando `salaActiva.jugadores` añadiendo:
- `puntosMesa: 0` (puntos de la partida actual, no globales)
- `pasapalabras: configJuego.pasapalabras` (Basta/Letrado)

Al finalizar, `puntosMesa` se suma a `puntajeGlobal` del jugador correspondiente en
`salasHub` y se persiste `arcade_salas`.

### 12.3 Modales y mensajería comunes
- **Toast** (`mostrarToast`): notificaciones efímeras.
- **Confirmación** (`mostrarConfirmacion`): modal sí/no con callback.
- **Resultado** (`mostrarResultado`, en Letrado/Trivia): modal con icono/título/mensaje.
- **Reglas** (`mostrarReglas`): modal al cargar (`DOMContentLoaded`), con checkbox
  "No volver a mostrar" → `no_mostrar_reglas_<Juego>` en localStorage.
- **Config del juego** (`abrirConfigJuego`/`guardarConfigJuego`): modal por juego.
- **Cierre por overlay** `[CAMBIO]`: todos los modales con clase `.modal-overlay` se cierran
  al clickear fuera del contenido (si `e.target === overlay`). Implementado en el hub y en
  Basta, Letrado y Trivia vía `DOMContentLoaded` → `querySelectorAll('.modal-overlay')`.

### 12.4 Audio (Web Audio API)
- `audioCtx` creado al cargar (Basta sin try/catch; Letrado con try/catch "blindado").
- `reproducirTick()`: oscilador sine 800Hz, gain `(volumen/100)*0.1`, decay 0.05s.
- Respeta `configGlobal.volumen` (0 → silencio).

### 12.5 Modo oscuro
- Clase `dark-mode` en `<body>`, controlada por variables CSS en `style.css`.
- Basta/Letrado tienen toggle propio en su modal de config; escriben `arcade_modo_oscuro`.
- Trivia solo lee `arcade_modo_oscuro` al cargar (sin toggle propio).
- El hub usa `arcade_config.modoOscuro`.

### 12.6 Reglas de pasapalabras entre rondas (`reglaPasapalabra`)
Aplica a Basta y Letrado:
- `reset`: al iniciar ronda (no la 1), cada jugador vuelve a `configJuego.pasapalabras`.
- `add1`: suma 1 sin superar el máximo configurado.
- `none`: se mantienen los que le quedaron al jugador.

### 12.7 Rotación de orden
`rotarJugadores()` (Basta/Letrado): mueve el primer jugador de `jugadoresPartida` al final,
para que el orden de inicio rote entre rondas.

---

## 13. Backend y Tests (estado placeholder)

### 13.1 Backend (`src/api/`, `src/core/`, `src/games/`)
- `src/api/main.py`: FastAPI **completamente comentado**. No se ejecuta.
- `routers/auth.py`, `routers/salas.py`, `routers/partidas.py`: endpoints CRUD comentados.
- `models/schemas.py`: modelos Pydantic (Sala, Jugador) comentados.
- `models/database.py`, `core/database.py`, `core/auth.py`: placeholders.
- `requirements.txt`: fastapi 0.104.1, uvicorn, pydantic 2.5, pytest, httpx — sin uso real.

### 13.2 Esquema DB propuesto (`docs/esquema_db.md`)
Esquema PostgreSQL **no implementado**: tablas `usuarios`, `salas`, `jugadores`, `partidas`,
`puntajes_partida`, `categorias`. Incluye estrategia de migración desde localStorage.

### 13.3 Tests (`tests/`)
Todos los archivos son placeholders con imports y funciones comentadas. No hay tests reales.

---

## 14. Reglas del agente (`.devinrules`) — resumen

- Responder y comentar en español.
- Frontend en `src/frontend/`; backend futuro en `src/api`, `src/core`, `src/games`.
- **No implementar base de datos aún** — mantener localStorage.
- **No implementar mejoras de game design por ahora** — mantener funcionalidad actual.
- Juego4 y Juego5 son placeholders.
- Usar variables CSS para theming; responsive mobile-first; no agregar dependencias.

---

## 15. Glosario rápido para el agente

| Término | Significado |
|---|---|
| Sala | Grupo de jugadores con nombre/color, persistida en `arcade_salas` |
| Sala activa | Sala seleccionada (`arcade_sala_activa`); obligatoria para jugar |
| `puntajeGlobal` | Puntos acumulados del jugador entre todas las partidas (en la sala) |
| `puntosMesa` | Puntos de la partida actual (Basta/Letrado); al finalizar suma al global |
| Pasapalabra | Acción de saltar turno/letra; cantidad limitada por `configJuego.pasapalabras` |
| Rosco | Tablero circular de letras (Basta, forma `disco`) |
| `jugadoresVivos` | Jugadores no eliminados en la ronda actual (Basta/Letrado) |
| `turnoIndex` | Índice del jugador/equipo con el turno actual |
| Moderador | Operador humano de la UI que valida respuestas manualmente |
| `dbPreguntas` | Banco cargado desde `preguntas.json` (Trivia) |
| `preguntasDisponibles` | Pool de preguntas no usadas aún (Trivia) |

---

## 16. Cómo levantar el producto hoy

No requiere build ni servidor. Servir estáticamente la carpeta `src/frontend/`:
- Abrir `src/frontend/index.html` directamente, o
- `python -m http.server` dentro de `src/frontend/`, o
- Desplegar `src/frontend/` en GitHub Pages.

**Flujo mínimo para Basta/Letrado/Trivia:** crear una sala con ≥1 jugador → marcarla activa (★) → elegir un juego
→ el moderador opera la partida → al finalizar, los puntos se suman al ranking de la sala.
Conectando Letras sigue el mismo flujo pero exige entre 2 y 7 jugadores. Bingo es independiente y no exige sala activa.

---

## 17. Discrepancias y deuda técnica conocida (resumen)

1. **Puntos por acierto inexistentes** en Basta y Letrado (modales mienten vs código). Confirmado as-is.
2. ~~**Modo oscuro duplicado** entre `arcade_config.modoOscuro` (hub) y `arcade_modo_oscuro` (juegos)~~ → **RESUELTO**: el hub escribe ambas claves y todos los juegos priorizan `arcade_config.modoOscuro` con respaldo en `arcade_modo_oscuro`.
3. **Juego5 no integrado** al hub ni al sistema de salas (prototipo aislado).
4. **Juego4 vacío** (placeholder sin contenido).
5. ~~**Funciones duplicadas** en Trivia~~ → **RESUELTO**: consolidadas en una sola definición.
6. ~~**`modoRobo` / `modoRevancha`** en Trivia~~ → **RESUELTO**: eliminados por completo.
7. **Sin backend, sin auth, sin tests** — toda la lógica vive en el frontend.
8. **Persistencia volátil** — atada al localStorage del navegador/dispositivo.

---

## 18. Changelog de cambios aplicados

### Conectando Letras
- **Implementado el juego completo**: nueva carpeta `Juegos/ConectandoLetras/`, tarjeta
  activa en el hub, setup con configuración persistida en `arcade_conectando_config`,
  construcción/mezcla/reparto del mazo en `mazo.js`, cuenta regresiva simultánea,
  marcado manual del perdedor, fin por jugadores sin cartas y +100 a `puntajeGlobal`
  para ganadores o empatados.

### Bingo
- **Implementadas etapas 1 y 2**: nueva carpeta `Juegos/Bingo/`, tarjeta activa en el hub,
  ruleta canvas con Números y Letras, eliminación/modo normal, historial, auto-giro,
  pausa, revelación y fin de partida. Persistencia en `arcade_bingo_config`.
- **Etiquetas hacia el borde**: las etiquetas de la ruleta se alinean radialmente con el
  extremo exterior pegado al aro y calculan su tamaño con el ancho de cuerda disponible.
- **Implementada etapa 3**: packs prearmados Emojis y Animales (50 ítems cada uno) con
  imágenes en `assets/`, fallback textual, cantidad 5–50, selección Al azar / Elegir cuáles,
  persistencia de `modosSeleccion` y `seleccion`, revelación con imagen grande e historial
  con miniaturas.
- **Implementada etapa 4**: IndexedDB `arcade_bingo` con stores `packs` y `medios`,
  plantillas Memes/Canciones/Escenas, creación de packs propios, editor con drag & drop,
  miniaturas, portadas de audio, duplicación de packs propios y base, y validación del
  `packId` persistido.
- **Implementada etapa 5**: reproducción de video/audio en la revelación con autoplay,
  fallback muteado, controles, volumen global, pausa/reanudación, repetición, cierre por
  `ended`/`fin` y recortes `inicio`/`fin` editables y comprobables.
- **Implementada etapa 6**: exportación/importación `.json` de packs con validación MIME,
  estructura y recortes, regeneración de ids, modo oscuro revisado, estados vacíos, foco
  básico en modales, `aria-live` en toasts y Escape para confirmaciones.

### Letrado
- **Bug fix A**: la categoría no aparecía al comenzar la ronda porque `estadoJuegoDOM`
  no se hacía visible antes de setear el texto. Ahora se setea `display='flex'` antes
  de mostrar la categoría (`script.js` ~línea 296).
- **Bug fix B**: tras la eliminación de un jugador, el `fontSize` del display quedaba en
  `2em` (calavera grande) en el siguiente turno. El reset de `fontSize`/`fontWeight` se
  movió fuera del bloque condicional `if (esCambioDeLetra)` para que se ejecute siempre
  (`script.js` ~línea 340).

### Trivia
- **Modo revancha eliminado**: removidas las funciones `iniciarRevancha`, `calificarRevancha`,
  el toggle `modoRevancha` de `configJuego`, los botones del HTML, las reglas CSS
  `.botones-revancha`, y toda referencia al flujo de robo de 50%.
- **Modo robo eliminado**: removidas `alternarModoRoboPlaceholder`, `actualizarBotonRoboUI`,
  el toggle `modoRobo` de `configJuego`, y el botón `btnModoRobo` del HTML.
- **Funciones duplicadas consolidadas**: `abrirConfigJuego` y `guardarConfigJuego` ahora
  existen en una sola definición. `configTemporal` se simplificó a `{ categorias: [] }`.
- **Banco de preguntas reemplazado**: `preguntas.json` pasó de un banco misceláneo a
  **456 preguntas de cultura general** en 10 temáticas (Cultura General, Ciencia, Historia,
  Geografía, Deportes, Arte, Música, Literatura, Cine, Tecnología), con 3 niveles de
  dificultad (facil=180, medio=176, dificil=100).

### General (hub + 3 juegos)
- **Cierre de modales por overlay**: todos los modales con clase `.modal-overlay` ahora
  se cierran al clickear fuera del contenido. Implementado en `src/frontend/script.js`,
  `Basta/script.js`, `Letrado/script.js` y `Trivia/script.js`.

---

*Fin del documento. Estado capturado a partir del código actual del repositorio.*
