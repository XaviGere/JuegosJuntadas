# Plan — Conectando Letras (aprobado, pendiente de implementar)

> Reglas definidas por el responsable el 2026-12-19. Al implementarse, lo aprobado se pasa
> a `docs/specs-inicial.md`.

## 1. Idea

Juego de cartas para 2 a 7 jugadores (los de la **sala activa** del hub). Cada jugador
tiene su propio mazo. En cada ronda todos dan vuelta una carta a la vez y las cartas que
quedan sobre la mesa forman las reglas de la palabra que hay que decir. El que se equivoca
o queda último se lleva todas las cartas de la ronda. **Gana el primero que se queda sin
cartas.**

## 2. El mazo

Cada "mazo grande" tiene **120 cartas**. En la configuración se elige **cuántos mazos**
se usan (1 por defecto).

**Cartas azules (52)** — la palabra **debe contener** esa letra:
A 4 · B 1 · C 2 · D 2 · E 4 · F 1 · G 1 · H 1 · I 2 · J 1 · K 1 · L 3 · M 2 · N 3 · Ñ 1 ·
O 4 · P 2 · Q 1 · R 3 · S 3 · T 3 · U 2 · V 1 · W 1 · X 1 · Y 1 · Z 1

**Cartas rojas (45)** — la palabra **no debe contener** esa letra:
A 2 · B 2 · C 2 · D 2 · E 2 · F 2 · G 2 · H 1 · I 2 · J 1 · K 1 · L 2 · M 2 · N 2 · Ñ 1 ·
O 2 · P 2 · Q 1 · R 2 · S 2 · T 2 · U 2 · V 2 · W 1 · X 1 · Y 1 · Z 1

**Cartas especiales (23):**

| Carta | Cantidad | Efecto |
|---|---|---|
| Cambio | 6 | En esta ronda las rojas pasan a ser obligatorias y las azules, prohibidas |
| Tema obligatorio | 10 | La palabra debe ser del tema; el tema sale **al azar** al dar vuelta la carta: País, Animal, Comida, Nombre, Película, Famoso |
| Longitud: exactamente 2 sílabas | 2 | — |
| Longitud: exactamente 3 sílabas | 2 | — |
| Longitud: 4 o más sílabas | 2 | — |
| Desafío: deletrear la palabra después de decirla | 1 | — |

## 3. Configuración

- Cantidad de mazos (1 a N).
- **Letras activas**: grilla para sacar letras, igual que en Basta. Una letra desactivada
  saca sus cartas azules **y** rojas.
- Activar o desactivar cada tipo de carta especial.
- Segundos hasta que se dan vuelta las cartas al empezar la ronda (por defecto **3**).
- *(Por ahora no se edita la cantidad de cada letra.)*
- Se guarda en `localStorage` con la clave `arcade_conectando_config`.

## 4. Flujo de una partida

1. **Reparto:** se arma el mazo grande con los mazos elegidos, se mezcla y se reparte
   **al azar** entre los jugadores. Si no da exacto, algunos reciben una carta más.
2. **Inicio de ronda:** se mezcla el mazo de cada jugador. Hay una cuenta regresiva
   visible de N segundos (3 por defecto) y después **se dan vuelta todas juntas**, una
   carta de arriba de cada jugador.
3. **Juego:** no hay turnos ni reloj. Todos dicen una palabra que cumpla las cartas que
   están en la mesa.
4. **Cancelaciones** (el juego **no las marca**: estar atento es parte del juego):
   - La misma letra en azul y en roja se cancela.
   - Dos temas se cancelan entre sí, y lo mismo pasa con dos cartas de longitud.
   - Un número par de cartas Cambio se cancela entre sí (no cambia nada).
5. **Cierre de ronda:** los jugadores marcan en pantalla **quién perdió** la ronda, ya sea
   porque se equivocó o porque quedó último. **Todas las cartas de la ronda van al mazo
   del perdedor.** Si las cartas no tienen solución, el botón **Saltear ronda** (solo
   disponible con las cartas ya dadas vuelta y sin pausa, con confirmación) devuelve
   cada carta al mazo de quien la dio vuelta: nadie pierde y arranca la ronda siguiente.
6. **Fin:** después de cada ronda se revisa si alguien se quedó sin cartas. Si alguien se
   quedó sin cartas, **termina la partida**. Si dos o más se quedan sin cartas a la vez,
   **empatan**.
7. **Puntaje:** **+100** al ganador (a cada uno si hay empate), en el `puntajeGlobal` de la
   sala activa (`arcade_salas`), igual que los otros juegos.

## 5. Pantallas (mismo estilo que Trivia y Bingo)

- **Setup:** jugadores de la sala activa (de 2 a 7; si no hay sala o no hay suficientes
  jugadores, aviso con enlace al hub), configuración, botón "Repartir".
- **Mesa:**
  - **Izquierda:** jugadores, con color, cartas que le quedan a cada uno y si tiene la
    carta dada vuelta.
  - **Centro:** las cartas de la ronda en grande. Azules y rojas con la letra, y las
    especiales con ícono y texto.
  - **Abajo:** botones con el nombre de cada jugador para marcar al perdedor.
  - **Derecha (`panel-lateral`):** Ronda N, Pausa, Reglas, Configuración y Terminar
    partida.
- **Modal de fin:** muestra al ganador o a los que empataron, y los puntos sumados.

## 6. Archivos

```text
src/frontend/Juegos/ConectandoLetras/
├── index.html
├── style.css
├── mazo.js       Composición del mazo, mezclado (crypto.getRandomValues + Fisher–Yates), reparto
└── script.js     Flujo de juego, UI, persistencia
```

Y en el hub, una tarjeta nueva para **Conectando Letras**.
