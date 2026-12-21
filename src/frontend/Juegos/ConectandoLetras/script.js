// --- UTILIDADES DE PERSISTENCIA Y DOM ---
function leerJSONLocalStorage(clave, valorPorDefecto) {
    try {
        const crudo = localStorage.getItem(clave);
        return crudo ? JSON.parse(crudo) : valorPorDefecto;
    } catch (error) {
        return valorPorDefecto;
    }
}

function obtenerElemento(id) {
    return document.getElementById(id);
}

function limpiarContenedor(contenedor) {
    while (contenedor.firstChild) contenedor.removeChild(contenedor.firstChild);
}

// --- ESTADO GLOBAL Y CONEXIÓN CON EL HUB ---
let salasHub = leerJSONLocalStorage('arcade_salas', []);
let idSalaActiva = localStorage.getItem('arcade_sala_activa');
let salaActiva = salasHub.find(sala => sala.idSala === idSalaActiva) || null;

let configGlobal = leerJSONLocalStorage('arcade_config', {
    modoOscuro: false,
    volumen: 50,
    idioma: 'es'
});

const jugadoresSala = salaActiva && Array.isArray(salaActiva.jugadores) ? salaActiva.jugadores : [];
const cantidadJugadoresSala = jugadoresSala.length;
const salaEsValida = Boolean(salaActiva) && cantidadJugadoresSala >= 2 && cantidadJugadoresSala <= 7;

if (salaActiva) {
    obtenerElemento('tituloSalaJuego').textContent = `Conectando Letras - ${salaActiva.nombre}`;
}

// --- MODO OSCURO GLOBAL ---
let modoOscuro = typeof configGlobal.modoOscuro === 'boolean'
    ? configGlobal.modoOscuro
    : localStorage.getItem('arcade_modo_oscuro') === 'true';

function aplicarModoOscuroVisual() {
    document.body.classList.toggle('dark-mode', modoOscuro);
    const check = obtenerElemento('checkModoOscuro');
    if (check) check.checked = modoOscuro;
}

function alternarModoOscuro() {
    modoOscuro = obtenerElemento('checkModoOscuro').checked;
    configGlobal.modoOscuro = modoOscuro;
    localStorage.setItem('arcade_config', JSON.stringify(configGlobal));
    // Se mantiene sincronizada la clave histórica usada por los otros juegos.
    localStorage.setItem('arcade_modo_oscuro', String(modoOscuro));
    aplicarModoOscuroVisual();
}

// --- SISTEMA DE AUDIO ---
let audioCtx = null;

function reproducirTick(frecuencia = 800) {
    const volumen = Number(configGlobal.volumen) || 0;
    if (volumen <= 0) return;

    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frecuencia, audioCtx.currentTime);
    const volumenReal = (volumen / 100) * 0.1;
    gainNode.gain.setValueAtTime(volumenReal, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);

    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + 0.06);
}

// --- SISTEMA DE MENSAJERÍA ---
function mostrarToast(mensaje, duracion = 3500) {
    const container = obtenerElemento('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = mensaje;
    container.appendChild(toast);
    setTimeout(() => toast.classList.add('mostrar'), 10);
    setTimeout(() => {
        toast.classList.remove('mostrar');
        setTimeout(() => toast.remove(), 300);
    }, duracion);
}

let accionConfirmacionPendiente = null;

function mostrarConfirmacion(mensaje, callback) {
    obtenerElemento('confirmMensaje').textContent = mensaje;
    accionConfirmacionPendiente = callback;
    obtenerElemento('modalConfirm').style.display = 'flex';
}

function cerrarConfirmacion() {
    obtenerElemento('modalConfirm').style.display = 'none';
    accionConfirmacionPendiente = null;
}

// --- SISTEMA DE REGLAS ---
const reglasConectando = `
    <h3>🎯 Objetivo</h3>
    <p>Quedarse sin cartas. Cuando uno o más jugadores se quedan sin cartas al cerrar una ronda, ganan y suman <strong>100 puntos</strong> cada uno.</p>

    <h3>🃏 La ronda</h3>
    <ul>
        <li>Al inicio de cada ronda se mezcla el mazo de cada jugador.</li>
        <li>Después de la cuenta regresiva, todos dan vuelta su carta de arriba <strong>al mismo tiempo</strong>.</li>
        <li>No hay turnos ni reloj: todos intentan decir una palabra que cumpla con las cartas de la mesa.</li>
        <li>Las cartas azules obligan a contener una letra y las rojas la prohíben.</li>
        <li>Las cartas especiales agregan cambios, temas, longitudes o deletreo.</li>
    </ul>

    <h3>🚫 Cancelaciones</h3>
    <ul>
        <li>La misma letra en azul y roja se cancela.</li>
        <li>Dos temas se cancelan entre sí; dos cartas de longitud también.</li>
        <li>Un número par de cartas Cambio no cambia nada.</li>
        <li><strong>El juego no avisa las cancelaciones:</strong> estar atento es parte del desafío.</li>
    </ul>

    <h3>❌ Cierre de ronda</h3>
    <ul>
        <li>Los jugadores marcan manualmente quién perdió por equivocarse o quedar último.</li>
        <li>El perdedor se lleva todas las cartas de la ronda a su mazo.</li>
        <li>Si las cartas no tienen solución, se puede <strong>saltear la ronda</strong>: cada jugador recupera su carta y arranca la siguiente. Nadie pierde.</li>
    </ul>
`;

function mostrarReglas() {
    const claveNoMostrar = 'no_mostrar_reglas_ConectandoLetras';
    if (localStorage.getItem(claveNoMostrar) === 'true') return;

    obtenerElemento('tituloReglas').textContent = '📜 Reglas - Conectando Letras';
    // El contenido es una plantilla estática del propio juego, no datos ingresados por usuarios.
    obtenerElemento('contenidoReglas').innerHTML = reglasConectando;
    obtenerElemento('checkNoMostrarReglas').checked = false;
    obtenerElemento('modalReglas').style.display = 'flex';
}

function cerrarReglas() {
    const checkNoMostrar = obtenerElemento('checkNoMostrarReglas');
    localStorage.setItem('no_mostrar_reglas_ConectandoLetras', String(checkNoMostrar.checked));
    obtenerElemento('modalReglas').style.display = 'none';
}

// --- CONFIGURACIÓN DE LA PARTIDA ---
const CLAVE_CONFIG_CONECTANDO = 'arcade_conectando_config';

function clonarConfiguracion(configuracion) {
    return {
        cantidadMazos: configuracion.cantidadMazos,
        segundosRevelado: configuracion.segundosRevelado,
        letrasActivas: [...configuracion.letrasActivas],
        especialesActivos: { ...configuracion.especialesActivos }
    };
}

function cargarConfiguracion() {
    const guardada = leerJSONLocalStorage(CLAVE_CONFIG_CONECTANDO, null);
    return window.ConectandoMazo.normalizarConfiguracionMazo(guardada || window.ConectandoMazo.obtenerConfiguracionMazoPorDefecto());
}

function persistirConfiguracion() {
    localStorage.setItem(CLAVE_CONFIG_CONECTANDO, JSON.stringify(configJuego));
}

let configJuego = cargarConfiguracion();
let borradorSetup = clonarConfiguracion(configJuego);
let borradorConfigModal = clonarConfiguracion(configJuego);

// --- ESTADO DE LA PARTIDA ---
let jugadoresPartida = [];
let estado = {
    fase: 'setup',
    ronda: 1,
    cartasRonda: [],
    segundosRestantes: 0,
    intervaloCuenta: null,
    pausado: false,
    puntajeSumado: false
};

const DESCRIPCIONES_ESPECIALES = {
    cambio: 'Cambio (invierte rojas y azules)',
    tema: 'Tema obligatorio al azar',
    longitud2: 'Exactamente 2 sílabas',
    longitud3: 'Exactamente 3 sílabas',
    longitud4mas: '4 o más sílabas',
    deletrear: 'Deletrear la palabra'
};

// --- EDITOR COMPARTIDO DE CONFIGURACIÓN ---
function crearSeccionFormulario(contenedor, textoTitulo) {
    const seccion = document.createElement('div');
    seccion.className = 'seccion-form';
    const titulo = document.createElement('label');
    const negrita = document.createElement('b');
    negrita.textContent = textoTitulo;
    titulo.appendChild(negrita);
    seccion.appendChild(titulo);
    contenedor.appendChild(seccion);
    return seccion;
}

function renderizarEditorConfiguracion(contenedor, borrador, alCambiar) {
    limpiarContenedor(contenedor);

    const filaNumericos = document.createElement('div');
    filaNumericos.className = 'seccion-form-fila';
    contenedor.appendChild(filaNumericos);

    const seccionMazos = crearSeccionFormulario(filaNumericos, 'Cantidad de mazos:');
    const inputMazos = document.createElement('input');
    inputMazos.type = 'number';
    inputMazos.min = '1';
    inputMazos.step = '1';
    inputMazos.value = borrador.cantidadMazos;
    inputMazos.addEventListener('input', () => {
        borrador.cantidadMazos = Number.parseInt(inputMazos.value, 10);
        if (alCambiar) alCambiar();
    });
    seccionMazos.appendChild(inputMazos);

    const seccionSegundos = crearSeccionFormulario(filaNumericos, 'Segundos para dar vuelta:');
    const inputSegundos = document.createElement('input');
    inputSegundos.type = 'number';
    inputSegundos.min = '1';
    inputSegundos.step = '1';
    inputSegundos.value = borrador.segundosRevelado;
    inputSegundos.addEventListener('input', () => {
        borrador.segundosRevelado = Number.parseInt(inputSegundos.value, 10);
        if (alCambiar) alCambiar();
    });
    seccionSegundos.appendChild(inputSegundos);

    const divisor = document.createElement('hr');
    divisor.className = 'divisor';
    contenedor.appendChild(divisor);

    const seccionLetras = crearSeccionFormulario(contenedor, 'Letras en juego:');
    const ayudaLetras = document.createElement('small');
    ayudaLetras.textContent = 'Tocá una letra para activarla o sacarla. Si se saca, no aparece ni en azul ni en roja.';
    seccionLetras.appendChild(ayudaLetras);

    const gridLetras = document.createElement('div');
    gridLetras.className = 'selector-letras-grid';
    window.ConectandoMazo.LETRAS_POSIBLES.forEach(letra => {
        const opcion = document.createElement('div');
        opcion.className = 'letra-opcion';
        opcion.textContent = letra;
        opcion.setAttribute('role', 'button');
        opcion.setAttribute('tabindex', '0');
        if (borrador.letrasActivas.includes(letra)) opcion.classList.add('activa');

        const alternarLetra = () => {
            if (borrador.letrasActivas.includes(letra)) {
                borrador.letrasActivas = borrador.letrasActivas.filter(letraActiva => letraActiva !== letra);
                opcion.classList.remove('activa');
            } else {
                borrador.letrasActivas.push(letra);
                borrador.letrasActivas.sort((a, b) => {
                    return window.ConectandoMazo.LETRAS_POSIBLES.indexOf(a) - window.ConectandoMazo.LETRAS_POSIBLES.indexOf(b);
                });
                opcion.classList.add('activa');
            }
            if (alCambiar) alCambiar();
        };

        opcion.addEventListener('click', alternarLetra);
        opcion.addEventListener('keydown', evento => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                alternarLetra();
            }
        });
        gridLetras.appendChild(opcion);
    });
    seccionLetras.appendChild(gridLetras);

    const divisorEspeciales = document.createElement('hr');
    divisorEspeciales.className = 'divisor';
    contenedor.appendChild(divisorEspeciales);

    const seccionEspeciales = crearSeccionFormulario(contenedor, 'Cartas especiales:');
    const gridEspeciales = document.createElement('div');
    gridEspeciales.className = 'especiales-grid';

    Object.keys(window.ConectandoMazo.TIPOS_ESPECIALES).forEach(tipo => {
        const fila = document.createElement('div');
        fila.className = 'especial-opcion';

        const texto = document.createElement('span');
        texto.textContent = DESCRIPCIONES_ESPECIALES[tipo];
        fila.appendChild(texto);

        const etiquetaSwitch = document.createElement('label');
        etiquetaSwitch.className = 'switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = Boolean(borrador.especialesActivos[tipo]);
        input.addEventListener('change', () => {
            borrador.especialesActivos[tipo] = input.checked;
            if (alCambiar) alCambiar();
        });
        const slider = document.createElement('span');
        slider.className = 'slider round';
        etiquetaSwitch.appendChild(input);
        etiquetaSwitch.appendChild(slider);
        fila.appendChild(etiquetaSwitch);

        gridEspeciales.appendChild(fila);
    });

    seccionEspeciales.appendChild(gridEspeciales);
}

function normalizarBorrador(borrador) {
    return window.ConectandoMazo.normalizarConfiguracionMazo(borrador);
}

function actualizarResumenMazo() {
    const configuracionNormalizada = normalizarBorrador(borradorSetup);
    const totalCartas = window.ConectandoMazo.construirMazo(configuracionNormalizada).length;
    const resumen = obtenerElemento('resumenMazo');
    resumen.textContent = `${totalCartas} cartas en total para repartir entre ${cantidadJugadoresSala} jugadores.`;

    if (totalCartas < cantidadJugadoresSala) {
        resumen.textContent += ' No alcanza: activá más cartas o sumá mazos.';
    }
}

// --- RENDERIZADO DEL SETUP ---
function renderizarSetup() {
    const lista = obtenerElemento('listaJugadoresSetup');
    limpiarContenedor(lista);

    jugadoresSala.forEach(jugador => {
        const fila = document.createElement('div');
        fila.className = 'jugador-setup';

        const color = document.createElement('span');
        color.className = 'color-dot';
        color.style.backgroundColor = jugador.color;
        fila.appendChild(color);

        const nombre = document.createElement('span');
        nombre.className = 'jugador-setup-nombre';
        nombre.textContent = jugador.nombre;
        fila.appendChild(nombre);

        const puntaje = document.createElement('span');
        puntaje.className = 'jugador-setup-global';
        puntaje.textContent = `${jugador.puntajeGlobal || 0} pts`;
        fila.appendChild(puntaje);

        lista.appendChild(fila);
    });

    renderizarEditorConfiguracion(obtenerElemento('editorConfigSetup'), borradorSetup, actualizarResumenMazo);
    actualizarResumenMazo();
}

function mostrarPantalla(nombre) {
    obtenerElemento('pantallaAviso').hidden = nombre !== 'aviso';
    obtenerElemento('pantallaSetup').hidden = nombre !== 'setup';
    obtenerElemento('mesaJuego').hidden = nombre !== 'mesa';
    obtenerElemento('panelJugadores').hidden = nombre !== 'mesa';
    obtenerElemento('panelLateral').hidden = nombre !== 'mesa';
}

function mostrarAvisoSala() {
    const mensaje = obtenerElemento('mensajeAviso');
    if (!salaActiva) {
        mensaje.textContent = 'No hay una sala activa. Creá o seleccioná una sala en el hub para poder jugar.';
    } else if (cantidadJugadoresSala < 2) {
        mensaje.textContent = `La sala "${salaActiva.nombre}" tiene ${cantidadJugadoresSala} jugador${cantidadJugadoresSala === 1 ? '' : 'es'}. Conectando Letras necesita entre 2 y 7 jugadores.`;
    } else {
        mensaje.textContent = `La sala "${salaActiva.nombre}" tiene ${cantidadJugadoresSala} jugadores. Conectando Letras admite como máximo 7 jugadores por partida.`;
    }
    mostrarPantalla('aviso');
}

// --- RENDERIZADO DE LA MESA ---
function renderizarJugadores() {
    const contenedor = obtenerElemento('listaJugadoresJuego');
    limpiarContenedor(contenedor);

    jugadoresPartida.forEach(jugador => {
        const div = document.createElement('div');
        div.className = 'etiqueta-jugador';
        if (jugador.mazo.length === 0) div.classList.add('sin-cartas');
        div.style.backgroundColor = jugador.color;

        const infoDesktop = document.createElement('div');
        infoDesktop.className = 'info-desktop';

        const datosIzquierda = document.createElement('div');
        const nombre = document.createElement('div');
        nombre.className = 'jugador-nombre';
        nombre.textContent = jugador.nombre;
        const cartas = document.createElement('div');
        cartas.className = 'jugador-cartas';
        cartas.textContent = `🃏 Cartas: ${jugador.mazo.length}`;
        datosIzquierda.appendChild(nombre);
        datosIzquierda.appendChild(cartas);

        const datosDerecha = document.createElement('div');
        datosDerecha.className = 'jugador-stats';
        const estadoCarta = document.createElement('div');
        estadoCarta.className = 'jugador-estado-carta';
        estadoCarta.textContent = jugador.cartaActual ? 'Carta dada vuelta' : 'Sin carta dada vuelta';
        const global = document.createElement('div');
        global.className = 'jugador-global';
        const jugadorHub = jugadoresSala.find(j => j.id === jugador.id);
        global.textContent = `Global: ${jugadorHub ? jugadorHub.puntajeGlobal || 0 : 0} pts`;
        datosDerecha.appendChild(estadoCarta);
        datosDerecha.appendChild(global);

        infoDesktop.appendChild(datosIzquierda);
        infoDesktop.appendChild(datosDerecha);
        div.appendChild(infoDesktop);

        const infoMobile = document.createElement('div');
        infoMobile.className = 'info-mobile';
        const inicial = document.createElement('div');
        inicial.className = 'jugador-inicial';
        inicial.textContent = jugador.nombre.charAt(0).toUpperCase();
        const badge = document.createElement('div');
        badge.className = 'badge-cartas';
        badge.textContent = jugador.mazo.length;
        infoMobile.appendChild(inicial);
        infoMobile.appendChild(badge);
        div.appendChild(infoMobile);

        contenedor.appendChild(div);
    });
}

function crearEtiquetaJugadorCarta(jugador) {
    const etiqueta = document.createElement('div');
    etiqueta.className = 'carta-jugador';
    etiqueta.textContent = jugador.nombre;
    return etiqueta;
}

function crearCartaDorso(jugador) {
    const carta = document.createElement('div');
    carta.className = 'carta-grande dorso';
    carta.style.borderColor = jugador.color;

    const interrogante = document.createElement('div');
    interrogante.className = 'carta-interrogante';
    interrogante.textContent = '?';

    const texto = document.createElement('div');
    texto.className = 'carta-detalle';
    texto.textContent = 'Carta de arriba';

    carta.appendChild(crearEtiquetaJugadorCarta(jugador));
    carta.appendChild(interrogante);
    carta.appendChild(texto);
    return carta;
}

function obtenerDatosVisualesCarta(carta) {
    if (carta.tipo === 'azul') {
        return { etiqueta: 'Debe contener', principal: carta.letra, detalle: 'Carta azul', icono: '' };
    }
    if (carta.tipo === 'roja') {
        return { etiqueta: 'No debe contener', principal: carta.letra, detalle: 'Carta roja', icono: '' };
    }

    if (carta.especial === 'cambio') {
        return { etiqueta: 'Especial', principal: '', detalle: 'Las rojas pasan a ser obligatorias y las azules, prohibidas', icono: '🔄', texto: 'Cambio' };
    }
    if (carta.especial === 'tema') {
        return { etiqueta: 'Tema obligatorio', principal: '', detalle: `Tema: ${carta.tema}`, icono: '🎯', texto: carta.tema };
    }
    if (carta.especial === 'longitud2') {
        return { etiqueta: 'Longitud', principal: '', detalle: 'La palabra debe tener exactamente 2 sílabas', icono: '📏', texto: '2 sílabas' };
    }
    if (carta.especial === 'longitud3') {
        return { etiqueta: 'Longitud', principal: '', detalle: 'La palabra debe tener exactamente 3 sílabas', icono: '📏', texto: '3 sílabas' };
    }
    if (carta.especial === 'longitud4mas') {
        return { etiqueta: 'Longitud', principal: '', detalle: 'La palabra debe tener 4 o más sílabas', icono: '📏', texto: '4+ sílabas' };
    }
    return { etiqueta: 'Desafío', principal: '', detalle: 'Después de decir la palabra, hay que deletrearla', icono: '🔤', texto: 'Deletrear' };
}

function crearCartaVisible(jugador, carta) {
    const datos = obtenerDatosVisualesCarta(carta);
    const elemento = document.createElement('div');
    elemento.className = `carta-grande ${carta.tipo}`;
    elemento.style.borderColor = jugador.color;

    const cabecera = crearEtiquetaJugadorCarta(jugador);
    const etiqueta = document.createElement('div');
    etiqueta.className = 'carta-etiqueta';
    etiqueta.textContent = datos.etiqueta;

    const contenidoCentral = document.createElement('div');
    if (datos.icono) {
        const icono = document.createElement('div');
        icono.className = 'carta-icono';
        icono.textContent = datos.icono;
        contenidoCentral.appendChild(icono);
    }
    if (datos.principal) {
        const letra = document.createElement('div');
        letra.className = 'carta-letra';
        letra.textContent = datos.principal;
        contenidoCentral.appendChild(letra);
    }
    if (datos.texto) {
        const texto = document.createElement('div');
        texto.className = 'carta-texto';
        texto.textContent = datos.texto;
        contenidoCentral.appendChild(texto);
    }

    const detalle = document.createElement('div');
    detalle.className = 'carta-detalle';
    detalle.textContent = datos.detalle;

    elemento.appendChild(cabecera);
    elemento.appendChild(etiqueta);
    elemento.appendChild(contenidoCentral);
    elemento.appendChild(detalle);
    return elemento;
}

function renderizarCartasRonda() {
    const contenedor = obtenerElemento('cartasRonda');
    limpiarContenedor(contenedor);

    if (estado.fase === 'cuenta') {
        jugadoresPartida.forEach(jugador => contenedor.appendChild(crearCartaDorso(jugador)));
        return;
    }

    if (estado.fase === 'jugando') {
        estado.cartasRonda.forEach(cartaEnMesa => {
            const jugador = jugadoresPartida.find(j => j.id === cartaEnMesa.jugadorId);
            if (jugador) contenedor.appendChild(crearCartaVisible(jugador, cartaEnMesa.carta));
        });
    }
}

function crearBotonSaltear() {
    const boton = document.createElement('button');
    boton.id = 'btnSaltearRonda';
    boton.className = 'btn-perdedor btn-saltear';
    boton.textContent = '⏭ Saltear ronda';
    boton.disabled = estado.fase !== 'jugando' || estado.pausado;
    boton.addEventListener('click', solicitarSaltearRonda);
    return boton;
}

function renderizarBotonesPerdedor() {
    const contenedor = obtenerElemento('botonesPerdedor');
    const instruccion = obtenerElemento('instruccionPerdedor');
    limpiarContenedor(contenedor);
    instruccion.classList.remove('aviso-pausa');

    const botonSaltear = crearBotonSaltear();

    if (estado.fase !== 'jugando') {
        instruccion.textContent = estado.fase === 'cuenta'
            ? 'Esperá a que se den vuelta todas las cartas.'
            : 'La partida no está en una ronda activa.';
        contenedor.appendChild(botonSaltear);
        return;
    }

    if (estado.pausado) {
        instruccion.textContent = 'Juego pausado. Reanudá para marcar al perdedor.';
        instruccion.classList.add('aviso-pausa');
    } else {
        instruccion.textContent = 'Cuando termine la ronda, marcá quién perdió.';
    }

    jugadoresPartida.forEach(jugador => {
        const boton = document.createElement('button');
        boton.className = 'btn-perdedor';
        boton.style.backgroundColor = jugador.color;
        boton.textContent = jugador.nombre;
        boton.disabled = estado.pausado;
        boton.addEventListener('click', () => marcarPerdedor(jugador.id));
        contenedor.appendChild(boton);
    });
    contenedor.appendChild(botonSaltear);
}

function renderizarControles() {
    const enRondaActiva = estado.fase === 'cuenta' || estado.fase === 'jugando';
    const btnPausa = obtenerElemento('btnPausa');
    const btnTerminar = obtenerElemento('btnTerminar');

    obtenerElemento('rondaLateral').textContent = enRondaActiva || estado.fase === 'terminada' ? `Ronda ${estado.ronda}` : 'Sin partida';
    obtenerElemento('rondaDisplay').textContent = enRondaActiva || estado.fase === 'terminada' ? `Ronda ${estado.ronda}` : 'Configuración';

    btnPausa.classList.toggle('deshabilitado', !enRondaActiva);
    btnPausa.classList.toggle('pausado', estado.pausado);
    btnPausa.querySelector('div').textContent = estado.pausado ? 'Reanudar' : 'Pausa';
    btnTerminar.classList.toggle('deshabilitado', !(enRondaActiva || estado.fase === 'terminada'));
}

function renderizarMesa() {
    const cuenta = obtenerElemento('cuentaRegresiva');
    const mensaje = obtenerElemento('mensajeMesa');
    cuenta.classList.toggle('pausada', estado.pausado && estado.fase === 'cuenta');
    cuenta.classList.toggle('en-juego', estado.fase !== 'cuenta');

    if (estado.fase === 'cuenta') {
        cuenta.textContent = estado.segundosRestantes;
        mensaje.textContent = estado.pausado
            ? 'Cuenta regresiva pausada.'
            : 'Las cartas se dan vuelta todas juntas cuando llegue a cero.';
    } else if (estado.fase === 'jugando') {
        cuenta.textContent = '¡YA!';
        mensaje.textContent = 'Todos juegan a la vez. Sin turnos ni reloj.';
    } else if (estado.fase === 'terminada') {
        cuenta.textContent = '🏁';
        mensaje.textContent = 'La partida terminó.';
    } else {
        cuenta.textContent = configJuego.segundosRevelado;
        mensaje.textContent = 'Preparando ronda...';
    }

    renderizarCartasRonda();
    renderizarBotonesPerdedor();
}

function renderizarTodo() {
    renderizarJugadores();
    renderizarMesa();
    renderizarControles();
}

// --- FLUJO DE PARTIDA ---
function limpiarIntervaloCuenta() {
    if (estado.intervaloCuenta) {
        clearInterval(estado.intervaloCuenta);
        estado.intervaloCuenta = null;
    }
}

function iniciarRonda() {
    limpiarIntervaloCuenta();

    // La mezcla se hace por jugador al inicio de cada ronda, como indica la especificación.
    jugadoresPartida.forEach(jugador => {
        jugador.mazo = window.ConectandoMazo.mezclar(jugador.mazo);
        jugador.cartaActual = null;
    });

    estado.fase = 'cuenta';
    estado.cartasRonda = [];
    estado.pausado = false;
    estado.segundosRestantes = configJuego.segundosRevelado;

    estado.intervaloCuenta = setInterval(() => {
        if (estado.pausado || estado.fase !== 'cuenta') return;

        estado.segundosRestantes--;
        if (estado.segundosRestantes > 0) {
            reproducirTick(760);
            renderizarMesa();
            return;
        }

        revelarCartas();
    }, 1000);

    renderizarTodo();
}

function revelarCartas() {
    limpiarIntervaloCuenta();
    estado.cartasRonda = [];

    jugadoresPartida.forEach(jugador => {
        const cartaOriginal = jugador.mazo.shift();
        if (!cartaOriginal) {
            jugador.cartaActual = null;
            return;
        }

        // Se copia la carta para poder descartar el tema anterior cuando vuelva al mazo.
        const carta = { ...cartaOriginal };
        delete carta.tema;
        if (carta.tipo === 'especial' && carta.especial === 'tema') {
            carta.tema = window.ConectandoMazo.elegirTemaAleatorio();
        }

        jugador.cartaActual = carta;
        estado.cartasRonda.push({ jugadorId: jugador.id, carta });
    });

    estado.fase = 'jugando';
    reproducirTick(980);
    renderizarTodo();
}

function repartirPartida() {
    if (!salaEsValida) return;

    const configuracionNueva = normalizarBorrador(borradorSetup);
    const cartas = window.ConectandoMazo.construirMazo(configuracionNueva);

    if (cartas.length < cantidadJugadoresSala) {
        mostrarToast('No alcanzan las cartas para que cada jugador reciba al menos una. Activá más cartas o sumá mazos.', 4500);
        return;
    }

    configJuego = configuracionNueva;
    persistirConfiguracion();
    borradorSetup = clonarConfiguracion(configJuego);

    const repartos = window.ConectandoMazo.repartirAleatorio(cartas, cantidadJugadoresSala);
    jugadoresPartida = jugadoresSala.map((jugador, indice) => ({
        ...jugador,
        mazo: repartos[indice],
        cartaActual: null
    }));

    estado.ronda = 1;
    estado.puntajeSumado = false;
    mostrarPantalla('mesa');
    mostrarToast('Cartas repartidas. ¡Arranca la ronda 1!');
    iniciarRonda();
}

function obtenerCartasParaMazo() {
    return estado.cartasRonda.map(cartaEnMesa => {
        const carta = { ...cartaEnMesa.carta };
        delete carta.tema;
        return carta;
    });
}

function marcarPerdedor(idJugador) {
    if (estado.fase !== 'jugando' || estado.pausado) return;

    const perdedor = jugadoresPartida.find(jugador => jugador.id === idJugador);
    if (!perdedor) return;

    const cartasRecibidas = obtenerCartasParaMazo();
    perdedor.mazo.push(...cartasRecibidas);
    estado.cartasRonda = [];
    jugadoresPartida.forEach(jugador => { jugador.cartaActual = null; });

    mostrarToast(`${perdedor.nombre} se lleva ${cartasRecibidas.length} cartas de la ronda.`, 2600);

    const ganadores = jugadoresPartida.filter(jugador => jugador.mazo.length === 0);
    if (ganadores.length > 0) {
        finalizarPartida(ganadores);
        return;
    }

    estado.ronda++;
    iniciarRonda();
}

function solicitarSaltearRonda() {
    if (estado.fase !== 'jugando' || estado.pausado) return;

    mostrarConfirmacion('¿Saltear la ronda? Cada jugador recupera su carta y arranca la siguiente. Nadie pierde.', () => {
        if (estado.fase !== 'jugando' || estado.pausado) return;
        saltearRonda();
    });
}

function saltearRonda() {
    // Cada carta vuelve al mazo de quien la dio vuelta, sin el tema sorteado.
    const cartasPorJugador = new Map();
    estado.cartasRonda.forEach(cartaEnMesa => {
        const carta = { ...cartaEnMesa.carta };
        delete carta.tema;
        if (!cartasPorJugador.has(cartaEnMesa.jugadorId)) {
            cartasPorJugador.set(cartaEnMesa.jugadorId, []);
        }
        cartasPorJugador.get(cartaEnMesa.jugadorId).push(carta);
    });

    jugadoresPartida.forEach(jugador => {
        const cartasPropias = cartasPorJugador.get(jugador.id);
        if (cartasPropias) jugador.mazo.push(...cartasPropias);
        jugador.cartaActual = null;
    });

    estado.cartasRonda = [];
    mostrarToast('Ronda salteada: cada uno recupera su carta.', 3000);

    // Saltear no puede terminar la partida: nadie queda sin cartas por esto.
    estado.ronda++;
    iniciarRonda();
}

function actualizarPuntajeGlobal(ganadores) {
    const salasPersistidas = leerJSONLocalStorage('arcade_salas', salasHub);
    const indiceSala = salasPersistidas.findIndex(sala => sala.idSala === idSalaActiva);
    if (indiceSala === -1) return salasPersistidas;

    ganadores.forEach(ganador => {
        const jugadorHub = salasPersistidas[indiceSala].jugadores.find(jugador => jugador.id === ganador.id);
        if (jugadorHub) jugadorHub.puntajeGlobal = (jugadorHub.puntajeGlobal || 0) + 100;
    });

    localStorage.setItem('arcade_salas', JSON.stringify(salasPersistidas));
    return salasPersistidas;
}

function renderizarModalFin(ganadores) {
    const detalle = obtenerElemento('detalleGanadores');
    limpiarContenedor(detalle);

    ganadores.forEach(ganador => {
        const item = document.createElement('div');
        item.className = 'ganador-item';
        item.style.backgroundColor = ganador.color;
        item.textContent = ganador.nombre;
        detalle.appendChild(item);
    });

    obtenerElemento('detallePuntos').textContent = ganadores.length === 1
        ? 'Ganó la partida y sumó +100 puntos al puntaje global.'
        : 'Empataron la partida y cada uno sumó +100 puntos al puntaje global.';

    obtenerElemento('modalFin').style.display = 'flex';
}

function finalizarPartida(ganadores) {
    limpiarIntervaloCuenta();
    estado.fase = 'terminada';
    estado.pausado = false;

    if (!estado.puntajeSumado) {
        salasHub = actualizarPuntajeGlobal(ganadores);
        salaActiva = salasHub.find(sala => sala.idSala === idSalaActiva) || salaActiva;
        estado.puntajeSumado = true;
    }

    renderizarTodo();
    renderizarModalFin(ganadores);
}

function alternarPausa() {
    if (estado.fase !== 'cuenta' && estado.fase !== 'jugando') return;
    estado.pausado = !estado.pausado;
    mostrarToast(estado.pausado ? 'Juego pausado.' : 'Juego reanudado.', 1600);
    renderizarTodo();
}

function terminarPartida() {
    if (estado.fase !== 'cuenta' && estado.fase !== 'jugando' && estado.fase !== 'terminada') return;

    mostrarConfirmacion('¿Seguro que querés terminar la partida actual? No se sumarán puntos y volverás a la configuración.', () => {
        limpiarIntervaloCuenta();
        jugadoresPartida = [];
        estado.fase = 'setup';
        estado.ronda = 1;
        estado.cartasRonda = [];
        estado.pausado = false;
        estado.puntajeSumado = false;
        borradorSetup = clonarConfiguracion(configJuego);
        obtenerElemento('modalFin').style.display = 'none';
        mostrarPantalla('setup');
        renderizarSetup();
        renderizarTodo();
        mostrarToast('Partida terminada sin sumar puntos.');
    });
}

// --- CONFIGURACIÓN MODAL ---
function abrirConfigJuego() {
    borradorConfigModal = clonarConfiguracion(configJuego);
    renderizarEditorConfiguracion(obtenerElemento('editorConfigModal'), borradorConfigModal, null);
    obtenerElemento('checkModoOscuro').checked = modoOscuro;
    obtenerElemento('modalConfigJuego').style.display = 'flex';
}

function guardarConfigJuego() {
    configJuego = normalizarBorrador(borradorConfigModal);
    persistirConfiguracion();
    obtenerElemento('modalConfigJuego').style.display = 'none';

    if (estado.fase === 'setup') {
        borradorSetup = clonarConfiguracion(configJuego);
        renderizarSetup();
        mostrarToast('Configuración guardada.');
    } else {
        mostrarToast('Configuración guardada. El mazo nuevo se aplicará en el próximo reparto.', 4200);
    }
}

// --- EVENTOS ---
function configurarEventos() {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', evento => {
            if (evento.target === overlay) overlay.style.display = 'none';
        });
    });

    obtenerElemento('btnCancelarConfirmacion').addEventListener('click', cerrarConfirmacion);
    obtenerElemento('btnConfirmarAccion').addEventListener('click', () => {
        if (accionConfirmacionPendiente) accionConfirmacionPendiente();
        cerrarConfirmacion();
    });

    obtenerElemento('checkNoMostrarReglas').addEventListener('change', evento => {
        localStorage.setItem('no_mostrar_reglas_ConectandoLetras', String(evento.target.checked));
    });
    obtenerElemento('btnCerrarReglas').addEventListener('click', cerrarReglas);
    obtenerElemento('btnReglas').addEventListener('click', () => {
        obtenerElemento('modalReglas').style.display = 'flex';
    });

    obtenerElemento('btnConfig').addEventListener('click', abrirConfigJuego);
    obtenerElemento('btnGuardarConfig').addEventListener('click', guardarConfigJuego);
    obtenerElemento('btnCerrarConfig').addEventListener('click', () => {
        obtenerElemento('modalConfigJuego').style.display = 'none';
    });
    obtenerElemento('checkModoOscuro').addEventListener('change', alternarModoOscuro);

    obtenerElemento('btnRepartir').addEventListener('click', repartirPartida);
    obtenerElemento('btnPausa').addEventListener('click', alternarPausa);
    obtenerElemento('btnTerminar').addEventListener('click', terminarPartida);

    ['btnPausa', 'btnReglas', 'btnConfig', 'btnTerminar'].forEach(id => {
        obtenerElemento(id).addEventListener('keydown', evento => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                obtenerElemento(id).click();
            }
        });
    });
}

// --- ARRANQUE ---
aplicarModoOscuroVisual();
configurarEventos();

if (!salaEsValida) {
    mostrarAvisoSala();
} else {
    mostrarPantalla('setup');
    renderizarSetup();
    renderizarTodo();
    mostrarReglas();
}
