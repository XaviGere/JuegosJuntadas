// Flujo completo del Bingo: setup, sorteo, revelación, eliminación, auto-giro y pausa.
(function () {
    'use strict';

    const CLAVE_CONFIG = 'arcade_bingo_config';
    const packs = obtenerPacksBase();

    if (localStorage.getItem('arcade_modo_oscuro') === 'true') {
        document.body.classList.add('dark-mode');
    }

    function configuracionPorDefecto() {
        const cantidades = {};
        const modosSeleccion = {};
        const seleccion = {};

        packs.forEach((pack) => {
            if (pack.cantidadAjustable) cantidades[pack.id] = pack.cantidadDefault;
            if (pack.seleccionable) {
                modosSeleccion[pack.id] = 'azar';
                seleccion[pack.id] = [];
            }
        });

        return {
            packId: 'numeros',
            cantidades: cantidades,
            modosSeleccion: modosSeleccion,
            seleccion: seleccion,
            eliminacion: true,
            auto: false,
            segundosAuto: 10,
            segundosExhibicion: 5
        };
    }

    function limitarEntero(valor, minimo, maximo, defecto) {
        let numero = parseInt(valor, 10);
        if (isNaN(numero)) numero = defecto;
        return Math.max(minimo, Math.min(maximo, numero));
    }

    function sanitizarConfig(datos) {
        const limpia = configuracionPorDefecto();
        if (!datos || typeof datos !== 'object') return limpia;

        if (packs.some((pack) => pack.id === datos.packId)) {
            limpia.packId = datos.packId;
        }

        if (datos.cantidades && typeof datos.cantidades === 'object') {
            packs.forEach((pack) => {
                if (!pack.cantidadAjustable) return;
                const guardada = datos.cantidades[pack.id];
                limpia.cantidades[pack.id] = limitarEntero(
                    guardada,
                    pack.min,
                    pack.max,
                    pack.cantidadDefault
                );
            });
        }

        packs.forEach((pack) => {
            if (!pack.seleccionable) return;

            if (datos.modosSeleccion && typeof datos.modosSeleccion === 'object') {
                limpia.modosSeleccion[pack.id] = datos.modosSeleccion[pack.id] === 'manual' ? 'manual' : 'azar';
            }

            if (!datos.seleccion || typeof datos.seleccion !== 'object' || !Array.isArray(datos.seleccion[pack.id])) return;
            const idsValidos = new Set(pack.generar(pack.max).map((item) => item.id));
            const idsUnicos = [];
            datos.seleccion[pack.id].forEach((id) => {
                if (typeof id !== 'string' || !idsValidos.has(id) || idsUnicos.indexOf(id) !== -1) return;
                idsUnicos.push(id);
            });
            limpia.seleccion[pack.id] = idsUnicos;
        });

        if (typeof datos.eliminacion === 'boolean') limpia.eliminacion = datos.eliminacion;
        if (typeof datos.auto === 'boolean') limpia.auto = datos.auto;
        limpia.segundosAuto = limitarEntero(datos.segundosAuto, 3, 120, 10);
        limpia.segundosExhibicion = limitarEntero(datos.segundosExhibicion, 2, 60, 5);
        return limpia;
    }

    function leerConfig() {
        try {
            const cruda = localStorage.getItem(CLAVE_CONFIG);
            if (!cruda) return configuracionPorDefecto();
            return sanitizarConfig(JSON.parse(cruda));
        } catch (error) {
            console.warn('Configuración de Bingo corrupta; se usan valores por defecto.', error);
            return configuracionPorDefecto();
        }
    }

    function guardarConfig() {
        localStorage.setItem(CLAVE_CONFIG, JSON.stringify(config));
    }

    let config = leerConfig();
    let packSeleccionado = packs.find((pack) => pack.id === config.packId) || packs[0];
    let ruleta = null;
    let itemsRuleta = [];
    let totalInicial = 0;
    let historial = [];
    let estado = 'espera';
    let pausado = false;
    let indiceGanador = -1;
    let itemGanador = null;
    let idPartida = 0;
    let accionConfirmacionPendiente = null;
    let audioCtx = null;

    // Temporizador del auto-giro, con pausa por tiempo restante.
    let autoTimeout = null;
    let autoIntervaloUI = null;
    let autoInicioMs = 0;
    let autoRestanteMs = 0;

    // Temporizador de exhibición, con pausa por tiempo restante.
    let exhibicionTimeout = null;
    let exhibicionInicioMs = 0;
    let exhibicionRestanteMs = 0;

    const dom = {
        badgePartida: document.getElementById('badgePartida'),
        pantallaSetup: document.getElementById('pantallaSetup'),
        pantallaJuego: document.getElementById('pantallaJuego'),
        gridPacks: document.getElementById('gridPacks'),
        filaCantidad: document.getElementById('filaCantidad'),
        textoRangoCantidad: document.getElementById('textoRangoCantidad'),
        inputCantidadRango: document.getElementById('inputCantidadRango'),
        inputCantidadNumero: document.getElementById('inputCantidadNumero'),
        filaModoSeleccion: document.getElementById('filaModoSeleccion'),
        btnModoAzar: document.getElementById('btnModoAzar'),
        btnModoManual: document.getElementById('btnModoManual'),
        panelSeleccionManual: document.getElementById('panelSeleccionManual'),
        btnSeleccionarTodos: document.getElementById('btnSeleccionarTodos'),
        btnSeleccionarNinguno: document.getElementById('btnSeleccionarNinguno'),
        contadorSeleccion: document.getElementById('contadorSeleccion'),
        avisoSeleccion: document.getElementById('avisoSeleccion'),
        gridItemsPack: document.getElementById('gridItemsPack'),
        toggleEliminacion: document.getElementById('toggleEliminacion'),
        toggleAuto: document.getElementById('toggleAuto'),
        inputSegundosAuto: document.getElementById('inputSegundosAuto'),
        inputSegundosExhibicion: document.getElementById('inputSegundosExhibicion'),
        btnIrRuleta: document.getElementById('btnIrRuleta'),
        contadorQuedan: document.getElementById('contadorQuedan'),
        historial: document.getElementById('historial'),
        textoVacioHistorial: document.getElementById('textoVacioHistorial'),
        canvasRuleta: document.getElementById('canvasRuleta'),
        estadoRuleta: document.getElementById('estadoRuleta'),
        btnGirar: document.getElementById('btnGirar'),
        textoRelleno: document.getElementById('textoRelleno'),
        btnModo: document.getElementById('btnModo'),
        textoModo: document.getElementById('textoModo'),
        btnAuto: document.getElementById('btnAuto'),
        textoAutoPanel: document.getElementById('textoAutoPanel'),
        textoSegundosAutoPanel: document.getElementById('textoSegundosAutoPanel'),
        btnPausa: document.getElementById('btnPausa'),
        textoPausa: document.getElementById('textoPausa'),
        btnReiniciar: document.getElementById('btnReiniciar'),
        btnConfig: document.getElementById('btnConfig'),
        modalRevelacion: document.getElementById('modalRevelacion'),
        numeroSalida: document.getElementById('numeroSalida'),
        tituloRevelacion: document.getElementById('tituloRevelacion'),
        mediaGrande: document.getElementById('mediaGrande'),
        textoRevelacion: document.getElementById('textoRevelacion'),
        notaRevelacion: document.getElementById('notaRevelacion'),
        btnListoRevelacion: document.getElementById('btnListoRevelacion'),
        modalConfirmacion: document.getElementById('modalConfirmacion'),
        confirmTitulo: document.getElementById('confirmTitulo'),
        confirmMensaje: document.getElementById('confirmMensaje'),
        btnCancelarConfirmacion: document.getElementById('btnCancelarConfirmacion'),
        btnConfirmarAccion: document.getElementById('btnConfirmarAccion'),
        modalFin: document.getElementById('modalFin'),
        btnReiniciarFin: document.getElementById('btnReiniciarFin'),
        toastContainer: document.getElementById('toastContainer')
    };

    function mostrarModal(elemento) {
        elemento.classList.add('visible');
    }

    function cerrarModal(elemento) {
        elemento.classList.remove('visible');
    }

    function mostrarToast(mensaje, duracion) {
        duracion = duracion || 2500;
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = mensaje;
        dom.toastContainer.appendChild(toast);
        setTimeout(() => toast.classList.add('mostrar'), 10);
        setTimeout(() => {
            toast.classList.remove('mostrar');
            setTimeout(() => toast.remove(), 300);
        }, duracion);
    }

    function mostrarConfirmacion(titulo, mensaje, callback) {
        dom.confirmTitulo.textContent = titulo;
        dom.confirmMensaje.textContent = mensaje;
        accionConfirmacionPendiente = callback;
        mostrarModal(dom.modalConfirmacion);
    }

    function cerrarConfirmacion() {
        accionConfirmacionPendiente = null;
        cerrarModal(dom.modalConfirmacion);
    }

    // Sorteo con rechazo para evitar el sesgo de módulo en enteros de 32 bits.
    function enteroAleatorioSinSesgo(maximo) {
        if (maximo <= 1) return 0;
        const cripto = window.crypto || window.msCrypto;
        if (!cripto || !cripto.getRandomValues) {
            return Math.floor(Math.random() * maximo);
        }

        const rangoUint32 = 0x100000000;
        const limiteAceptado = Math.floor(rangoUint32 / maximo) * maximo;
        const buffer = new Uint32Array(1);
        do {
            cripto.getRandomValues(buffer);
        } while (buffer[0] >= limiteAceptado);
        return buffer[0] % maximo;
    }

    function mezclarSinSesgo(elementos) {
        const mezcla = elementos.slice();
        for (let i = mezcla.length - 1; i > 0; i--) {
            const j = enteroAleatorioSinSesgo(i + 1);
            const temporal = mezcla[i];
            mezcla[i] = mezcla[j];
            mezcla[j] = temporal;
        }
        return mezcla;
    }

    function obtenerVolumen() {
        try {
            const cruda = localStorage.getItem('arcade_config');
            if (!cruda) return 50;
            const datos = JSON.parse(cruda);
            const volumen = Number(datos && datos.volumen);
            if (!isFinite(volumen)) return 50;
            return Math.max(0, Math.min(100, volumen));
        } catch (error) {
            return 50;
        }
    }

    function reproducirTick() {
        const volumen = obtenerVolumen();
        if (volumen <= 0) return;

        try {
            if (!audioCtx) {
                const ClaseAudio = window.AudioContext || window.webkitAudioContext;
                if (!ClaseAudio) return;
                audioCtx = new ClaseAudio();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }

            const ahora = audioCtx.currentTime;
            const oscilador = audioCtx.createOscillator();
            const ganancia = audioCtx.createGain();
            oscilador.type = 'sine';
            oscilador.frequency.setValueAtTime(820, ahora);
            ganancia.gain.setValueAtTime((volumen / 100) * 0.08, ahora);
            ganancia.gain.exponentialRampToValueAtTime(0.0001, ahora + 0.045);
            oscilador.connect(ganancia);
            ganancia.connect(audioCtx.destination);
            oscilador.start(ahora);
            oscilador.stop(ahora + 0.05);
        } catch (error) {
            // El audio es opcional: si el navegador lo bloquea, el juego continúa.
        }
    }

    function obtenerCantidadPack(pack) {
        if (!pack.cantidadAjustable) return pack.cantidadDefault;
        const guardada = config.cantidades[pack.id];
        return limitarEntero(guardada, pack.min, pack.max, pack.cantidadDefault);
    }

    function obtenerCatalogoPack(pack) {
        return pack.seleccionable ? pack.generar(pack.max) : [];
    }

    function obtenerModoSeleccion(pack) {
        if (!pack.seleccionable) return 'azar';
        return config.modosSeleccion && config.modosSeleccion[pack.id] === 'manual' ? 'manual' : 'azar';
    }

    function obtenerIdsSeleccionados(pack) {
        if (!pack.seleccionable || !config.seleccion || !Array.isArray(config.seleccion[pack.id])) return [];
        return config.seleccion[pack.id].filter((id, indice, ids) => typeof id === 'string' && ids.indexOf(id) === indice);
    }

    function guardarIdsSeleccionados(pack, ids) {
        if (!pack.seleccionable) return;
        if (!config.seleccion || typeof config.seleccion !== 'object') config.seleccion = {};
        config.seleccion[pack.id] = ids.filter((id, indice) => typeof id === 'string' && ids.indexOf(id) === indice);
        guardarConfig();
    }

    function construirItemsPartida(pack) {
        if (!pack.seleccionable) return pack.generar(obtenerCantidadPack(pack));

        const catalogo = obtenerCatalogoPack(pack);
        if (obtenerModoSeleccion(pack) === 'manual') {
            const idsMarcados = new Set(obtenerIdsSeleccionados(pack));
            return catalogo.filter((item) => idsMarcados.has(item.id));
        }

        return mezclarSinSesgo(catalogo).slice(0, obtenerCantidadPack(pack));
    }

    function crearMiniaturaConFallback(item, clase) {
        const contenedor = document.createElement('div');
        contenedor.className = clase;
        contenedor.style.backgroundColor = item.color || '#7f8c8d';

        const fallback = document.createElement('span');
        fallback.className = 'fallback-miniatura';
        fallback.textContent = item.etiqueta;
        contenedor.appendChild(fallback);

        if (item.imagen) {
            const imagen = document.createElement('img');
            imagen.src = item.imagen;
            imagen.alt = '';
            imagen.loading = 'lazy';
            imagen.addEventListener('error', () => imagen.remove());
            contenedor.appendChild(imagen);
        }

        return contenedor;
    }

    function crearTarjetaPack(pack) {
        const tarjeta = document.createElement('div');
        tarjeta.className = 'tarjeta-pack' + (pack.id === packSeleccionado.id ? ' activa' : '');
        tarjeta.setAttribute('role', 'button');
        tarjeta.tabIndex = 0;

        const icono = document.createElement('div');
        icono.className = 'ico';
        icono.textContent = pack.icono;
        const titulo = document.createElement('h4');
        titulo.textContent = pack.nombre;
        const descripcion = document.createElement('p');
        descripcion.textContent = pack.descripcion || '';

        tarjeta.appendChild(icono);
        tarjeta.appendChild(titulo);
        tarjeta.appendChild(descripcion);

        function seleccionar() {
            seleccionarPack(pack.id);
        }
        tarjeta.addEventListener('click', seleccionar);
        tarjeta.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                seleccionar();
            }
        });
        return tarjeta;
    }

    function crearTarjetaProximamente(pack) {
        const tarjeta = document.createElement('div');
        tarjeta.className = 'tarjeta-pack deshabilitada';
        tarjeta.setAttribute('aria-disabled', 'true');

        const icono = document.createElement('div');
        icono.className = 'ico';
        icono.textContent = pack.icono;
        const titulo = document.createElement('h4');
        titulo.textContent = pack.nombre;
        const descripcion = document.createElement('p');
        descripcion.textContent = pack.descripcion;

        tarjeta.appendChild(icono);
        tarjeta.appendChild(titulo);
        tarjeta.appendChild(descripcion);
        return tarjeta;
    }

    function renderizarPacks() {
        dom.gridPacks.textContent = '';
        packs.forEach((pack) => dom.gridPacks.appendChild(crearTarjetaPack(pack)));
        obtenerPacksProximamente().forEach((pack) => dom.gridPacks.appendChild(crearTarjetaProximamente(pack)));
    }

    function pintarToggle(elemento, activo) {
        elemento.classList.toggle('off', !activo);
        elemento.setAttribute('aria-pressed', activo ? 'true' : 'false');
    }

    function pintarModoSeleccion(modo) {
        const esAzar = modo !== 'manual';
        dom.btnModoAzar.classList.toggle('activo', esAzar);
        dom.btnModoAzar.setAttribute('aria-pressed', esAzar ? 'true' : 'false');
        dom.btnModoManual.classList.toggle('activo', !esAzar);
        dom.btnModoManual.setAttribute('aria-pressed', esAzar ? 'false' : 'true');
    }

    function actualizarEstadoSeleccionManual() {
        if (!packSeleccionado.seleccionable) {
            dom.btnIrRuleta.disabled = false;
            return;
        }

        const cantidad = obtenerIdsSeleccionados(packSeleccionado).length;
        const esManual = obtenerModoSeleccion(packSeleccionado) === 'manual';
        const insuficiente = esManual && cantidad < packSeleccionado.min;
        dom.contadorSeleccion.textContent = cantidad + ' seleccionados';
        dom.avisoSeleccion.style.display = insuficiente ? 'block' : 'none';
        dom.btnIrRuleta.disabled = insuficiente;
    }

    function alternarItemSeleccionado(pack, idItem, marcado, elemento) {
        let ids = obtenerIdsSeleccionados(pack);
        if (marcado && ids.indexOf(idItem) === -1) {
            ids.push(idItem);
        } else if (!marcado) {
            ids = ids.filter((id) => id !== idItem);
        }
        guardarIdsSeleccionados(pack, ids);
        elemento.classList.toggle('marcado', marcado);
        actualizarEstadoSeleccionManual();
    }

    function renderizarGrillaSeleccion() {
        dom.gridItemsPack.textContent = '';
        if (!packSeleccionado.seleccionable) return;

        const seleccionados = new Set(obtenerIdsSeleccionados(packSeleccionado));
        obtenerCatalogoPack(packSeleccionado).forEach((item) => {
            const marcado = seleccionados.has(item.id);
            const elemento = document.createElement('label');
            elemento.className = 'item-seleccion' + (marcado ? ' marcado' : '');

            const entrada = document.createElement('input');
            entrada.type = 'checkbox';
            entrada.checked = marcado;
            entrada.setAttribute('aria-label', 'Seleccionar ' + item.etiqueta);
            entrada.addEventListener('change', () => alternarItemSeleccionado(packSeleccionado, item.id, entrada.checked, elemento));

            const nombre = document.createElement('span');
            nombre.className = 'nombre-item';
            nombre.textContent = item.etiqueta;

            elemento.appendChild(entrada);
            elemento.appendChild(crearMiniaturaConFallback(item, 'miniatura-item'));
            elemento.appendChild(nombre);
            dom.gridItemsPack.appendChild(elemento);
        });
    }

    function marcarTodosLosItems(marcar) {
        if (!packSeleccionado.seleccionable) return;
        const catalogo = obtenerCatalogoPack(packSeleccionado);
        guardarIdsSeleccionados(packSeleccionado, marcar ? catalogo.map((item) => item.id) : []);
        dom.gridItemsPack.querySelectorAll('.item-seleccion').forEach((elemento) => {
            elemento.classList.toggle('marcado', marcar);
            const entrada = elemento.querySelector('input[type="checkbox"]');
            if (entrada) entrada.checked = marcar;
        });
        actualizarEstadoSeleccionManual();
    }

    function establecerModoSeleccion(modo) {
        if (!packSeleccionado.seleccionable) return;
        if (!config.modosSeleccion || typeof config.modosSeleccion !== 'object') config.modosSeleccion = {};
        config.modosSeleccion[packSeleccionado.id] = modo === 'manual' ? 'manual' : 'azar';
        guardarConfig();
        renderizarControlesSetup();
    }

    function renderizarControlesSetup() {
        renderizarPacks();

        const ajustable = !!packSeleccionado.cantidadAjustable;
        const seleccionable = !!packSeleccionado.seleccionable;
        const modoSeleccion = obtenerModoSeleccion(packSeleccionado);
        const esManual = seleccionable && modoSeleccion === 'manual';

        dom.filaModoSeleccion.style.display = seleccionable ? 'flex' : 'none';
        dom.panelSeleccionManual.style.display = esManual ? 'block' : 'none';
        dom.filaCantidad.style.display = ajustable && !esManual ? 'flex' : 'none';

        if (seleccionable) pintarModoSeleccion(modoSeleccion);
        if (esManual) renderizarGrillaSeleccion();

        if (ajustable && !esManual) {
            const cantidad = obtenerCantidadPack(packSeleccionado);
            dom.textoRangoCantidad.textContent = 'Entre ' + packSeleccionado.min + ' y ' + packSeleccionado.max;
            dom.inputCantidadRango.min = packSeleccionado.min;
            dom.inputCantidadRango.max = packSeleccionado.max;
            dom.inputCantidadNumero.min = packSeleccionado.min;
            dom.inputCantidadNumero.max = packSeleccionado.max;
            dom.inputCantidadRango.value = cantidad;
            dom.inputCantidadNumero.value = cantidad;
        }

        pintarToggle(dom.toggleEliminacion, config.eliminacion);
        pintarToggle(dom.toggleAuto, config.auto);
        dom.inputSegundosAuto.value = config.segundosAuto;
        dom.inputSegundosExhibicion.value = config.segundosExhibicion;
        actualizarEstadoSeleccionManual();
    }

    function seleccionarPack(idPack) {
        const pack = packs.find((candidato) => candidato.id === idPack);
        if (!pack) return;
        packSeleccionado = pack;
        config.packId = pack.id;
        guardarConfig();
        renderizarControlesSetup();
    }

    function sincronizarCantidad(valor) {
        if (!packSeleccionado.cantidadAjustable) return;
        const cantidad = limitarEntero(valor, packSeleccionado.min, packSeleccionado.max, packSeleccionado.cantidadDefault);
        dom.inputCantidadRango.value = cantidad;
        dom.inputCantidadNumero.value = cantidad;
        config.cantidades[packSeleccionado.id] = cantidad;
        guardarConfig();
    }

    function obtenerAutoRestanteActualMs() {
        if (autoTimeout !== null) {
            return Math.max(0, autoRestanteMs - (Date.now() - autoInicioMs));
        }
        return Math.max(0, autoRestanteMs);
    }

    function cancelarCuentaAuto(actualizar) {
        if (autoTimeout !== null) {
            clearTimeout(autoTimeout);
            autoTimeout = null;
        }
        if (autoIntervaloUI !== null) {
            clearInterval(autoIntervaloUI);
            autoIntervaloUI = null;
        }
        autoRestanteMs = 0;
        if (actualizar !== false) actualizarEstadoUI();
    }

    function activarCuentaAuto() {
        if (autoTimeout !== null || autoRestanteMs <= 0) return;
        autoInicioMs = Date.now();
        autoTimeout = setTimeout(() => {
            autoTimeout = null;
            autoRestanteMs = 0;
            if (autoIntervaloUI !== null) {
                clearInterval(autoIntervaloUI);
                autoIntervaloUI = null;
            }
            if (estado === 'espera' && !pausado && config.auto) {
                girarRuleta();
            }
        }, autoRestanteMs);
        autoIntervaloUI = setInterval(actualizarEstadoUI, 200);
    }

    function iniciarCuentaAuto() {
        cancelarCuentaAuto(false);
        if (!config.auto || estado !== 'espera' || itemsRuleta.length === 0) {
            actualizarEstadoUI();
            return;
        }
        autoRestanteMs = config.segundosAuto * 1000;
        if (!pausado) activarCuentaAuto();
        actualizarEstadoUI();
    }

    function pausarCuentaAuto() {
        if (autoTimeout !== null) {
            clearTimeout(autoTimeout);
            autoTimeout = null;
            autoRestanteMs = Math.max(0, autoRestanteMs - (Date.now() - autoInicioMs));
        }
        if (autoIntervaloUI !== null) {
            clearInterval(autoIntervaloUI);
            autoIntervaloUI = null;
        }
    }

    function limpiarTemporizadorExhibicion() {
        if (exhibicionTimeout !== null) {
            clearTimeout(exhibicionTimeout);
            exhibicionTimeout = null;
        }
        exhibicionRestanteMs = 0;
    }

    function activarTemporizadorExhibicion() {
        if (exhibicionTimeout !== null || exhibicionRestanteMs <= 0) return;
        exhibicionInicioMs = Date.now();
        exhibicionTimeout = setTimeout(() => {
            exhibicionTimeout = null;
            exhibicionRestanteMs = 0;
            cerrarRevelacion();
        }, exhibicionRestanteMs);
    }

    function iniciarTemporizadorExhibicion() {
        limpiarTemporizadorExhibicion();
        exhibicionRestanteMs = config.segundosExhibicion * 1000;
        dom.notaRevelacion.textContent = 'Se cerrará automáticamente en ' + config.segundosExhibicion + ' s o al pulsar “Listo, seguir”.';
        if (!pausado) activarTemporizadorExhibicion();
    }

    function pausarTemporizadorExhibicion() {
        if (exhibicionTimeout !== null) {
            clearTimeout(exhibicionTimeout);
            exhibicionTimeout = null;
            exhibicionRestanteMs = Math.max(0, exhibicionRestanteMs - (Date.now() - exhibicionInicioMs));
        }
    }

    function renderizarHistorial() {
        dom.historial.textContent = '';
        dom.textoVacioHistorial.style.display = historial.length ? 'none' : 'block';

        historial.forEach((item) => {
            const fila = document.createElement('div');
            fila.className = 'item-historial';

            const orden = document.createElement('span');
            orden.className = 'orden';
            orden.textContent = '#' + item.orden;

            let mini;
            if (item.imagen) {
                mini = crearMiniaturaConFallback(item, 'mini');
            } else {
                mini = document.createElement('div');
                mini.className = 'mini';
                mini.style.backgroundColor = item.color;
                mini.textContent = item.etiqueta;
            }

            let textoEtiqueta = item.etiqueta;
            if (packSeleccionado.tipo === 'numeros') textoEtiqueta = 'Número ' + item.etiqueta;
            if (packSeleccionado.tipo === 'letras') textoEtiqueta = 'Letra ' + item.etiqueta;

            const etiqueta = document.createElement('span');
            etiqueta.className = 'etiqueta-historial';
            etiqueta.textContent = textoEtiqueta;

            fila.appendChild(orden);
            fila.appendChild(mini);
            fila.appendChild(etiqueta);
            dom.historial.appendChild(fila);
        });
    }

    function actualizarContadorYBadge() {
        dom.contadorQuedan.textContent = String(itemsRuleta.length);
        dom.badgePartida.textContent = packSeleccionado.nombre + ' · ' + itemsRuleta.length + ' / ' + totalInicial;
        dom.textoRelleno.textContent = packSeleccionado.icono + ' ' + packSeleccionado.nombre;
    }

    function actualizarPanelLateral() {
        dom.textoModo.textContent = config.eliminacion ? 'Con eliminación' : 'Normal';
        dom.textoAutoPanel.textContent = config.auto ? 'Activado' : 'Desactivado';
        dom.textoSegundosAutoPanel.textContent = 'cada ' + config.segundosAuto + ' s';
        dom.textoPausa.textContent = pausado ? '▶ Reanudar' : '⏸ Pausar';
        dom.btnPausa.classList.toggle('pausado', pausado);
    }

    function actualizarEstadoUI() {
        dom.estadoRuleta.textContent = '';
        const restanteAutoMs = obtenerAutoRestanteActualMs();
        let textoBase = 'En espera';

        if (estado === 'girando') textoBase = pausado ? 'Girando · pausa al terminar' : 'Girando...';
        if (estado === 'revelando') textoBase = 'Mostrando ítem';
        if (estado === 'fin') textoBase = 'Ruleta vacía';
        if (pausado && estado !== 'fin' && estado !== 'girando') textoBase = 'Pausado';

        dom.estadoRuleta.appendChild(document.createTextNode(textoBase));

        if ((estado === 'espera' || pausado) && restanteAutoMs > 0) {
            const segundos = Math.max(1, Math.ceil(restanteAutoMs / 1000));
            dom.estadoRuleta.appendChild(document.createTextNode(' · '));
            const auto = document.createElement('span');
            auto.className = 'auto';
            auto.textContent = '⏱ Auto-giro en ' + segundos + ' s';
            dom.estadoRuleta.appendChild(auto);
        }

        dom.btnGirar.disabled = !(estado === 'espera' && !pausado && itemsRuleta.length > 0);
        actualizarPanelLateral();
    }

    function actualizarInterfaz() {
        actualizarContadorYBadge();
        renderizarHistorial();
        actualizarEstadoUI();
    }

    function girarRuleta() {
        if (estado !== 'espera' || pausado || itemsRuleta.length === 0) return;

        cancelarCuentaAuto(false);
        estado = 'girando';
        actualizarEstadoUI();

        // El ganador se define antes de animar; la animación solo aterriza en ese índice.
        indiceGanador = enteroAleatorioSinSesgo(itemsRuleta.length);
        const idGiro = idPartida;

        ruleta.girarHacia(indiceGanador, { onTick: reproducirTick }).then((giroCompleto) => {
            if (!giroCompleto || idGiro !== idPartida || estado !== 'girando') return;
            mostrarRevelacion();
        });
    }

    function pintarTextoRevelacion(item) {
        dom.mediaGrande.textContent = '';
        dom.mediaGrande.classList.remove('con-imagen');
        dom.mediaGrande.style.background = item.color;

        const texto = document.createElement('span');
        texto.className = 'etiqueta-gigante';
        texto.id = 'textoRevelacion';
        texto.textContent = item.etiqueta;
        dom.mediaGrande.appendChild(texto);
    }

    function mostrarRevelacion() {
        itemGanador = itemsRuleta[indiceGanador];
        if (!itemGanador) {
            estado = 'espera';
            actualizarInterfaz();
            return;
        }

        estado = 'revelando';
        const orden = historial.length + 1;
        const tieneImagen = itemGanador.tipoMedia === 'imagen' && !!itemGanador.imagen;
        dom.numeroSalida.textContent = 'Salida #' + orden;
        dom.tituloRevelacion.textContent = tieneImagen ? itemGanador.etiqueta : packSeleccionado.icono + ' ' + packSeleccionado.nombre;

        if (tieneImagen) {
            const itemMostrado = itemGanador;
            dom.mediaGrande.textContent = '';
            dom.mediaGrande.classList.add('con-imagen');
            dom.mediaGrande.style.background = '';

            const imagen = document.createElement('img');
            imagen.className = 'imagen-revelada';
            imagen.src = itemMostrado.imagen;
            imagen.alt = itemMostrado.etiqueta;
            imagen.addEventListener('error', () => {
                if (estado === 'revelando' && itemGanador === itemMostrado) pintarTextoRevelacion(itemMostrado);
            });
            dom.mediaGrande.appendChild(imagen);
        } else {
            pintarTextoRevelacion(itemGanador);
        }

        mostrarModal(dom.modalRevelacion);
        iniciarTemporizadorExhibicion();
        actualizarEstadoUI();
    }

    function cerrarRevelacion() {
        if (estado !== 'revelando' || !itemGanador) return;

        limpiarTemporizadorExhibicion();
        cerrarModal(dom.modalRevelacion);

        const orden = historial.length + 1;
        historial.unshift({
            id: itemGanador.id,
            etiqueta: itemGanador.etiqueta,
            color: itemGanador.color,
            imagen: itemGanador.imagen,
            tipoMedia: itemGanador.tipoMedia,
            orden: orden
        });

        if (config.eliminacion) {
            itemsRuleta.splice(indiceGanador, 1);
        }
        ruleta.dibujar(itemsRuleta);

        itemGanador = null;
        indiceGanador = -1;

        if (itemsRuleta.length === 0) {
            estado = 'fin';
            cancelarCuentaAuto(false);
            mostrarModal(dom.modalFin);
        } else {
            estado = 'espera';
            if (config.auto) iniciarCuentaAuto();
        }

        actualizarInterfaz();
    }

    function alternarPausa() {
        if (estado === 'fin') return;
        pausado = !pausado;

        if (pausado) {
            pausarCuentaAuto();
            pausarTemporizadorExhibicion();
        } else {
            if (estado === 'espera' && autoRestanteMs > 0) activarCuentaAuto();
            if (estado === 'revelando' && exhibicionRestanteMs > 0) activarTemporizadorExhibicion();
        }

        actualizarEstadoUI();
        mostrarToast(pausado ? 'Ruleta en pausa' : 'Ruleta reanudada', 1500);
    }

    function alternarModo() {
        config.eliminacion = !config.eliminacion;
        guardarConfig();
        actualizarPanelLateral();
        renderizarControlesSetup();
        mostrarToast(config.eliminacion ? 'Modo con eliminación' : 'Modo normal', 1600);
    }

    function alternarAuto() {
        config.auto = !config.auto;
        guardarConfig();

        if (!config.auto) {
            cancelarCuentaAuto();
        } else if (estado === 'espera') {
            iniciarCuentaAuto();
        }

        actualizarPanelLateral();
        renderizarControlesSetup();
        mostrarToast(config.auto ? 'Giro automático activado' : 'Giro automático desactivado', 1600);
    }

    function armarPartida() {
        packSeleccionado = packs.find((pack) => pack.id === config.packId) || packs[0];
        if (packSeleccionado.seleccionable && obtenerModoSeleccion(packSeleccionado) === 'manual' && obtenerIdsSeleccionados(packSeleccionado).length < packSeleccionado.min) {
            renderizarControlesSetup();
            return;
        }

        idPartida++;
        cancelarCuentaAuto(false);
        limpiarTemporizadorExhibicion();
        cerrarModal(dom.modalRevelacion);
        cerrarModal(dom.modalFin);

        itemsRuleta = construirItemsPartida(packSeleccionado);
        totalInicial = itemsRuleta.length;
        historial = [];
        estado = 'espera';
        pausado = false;
        indiceGanador = -1;
        itemGanador = null;

        dom.pantallaSetup.style.display = 'none';
        dom.pantallaJuego.style.display = 'flex';
        dom.badgePartida.style.display = 'block';
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
            document.activeElement.blur();
        }

        if (!ruleta) ruleta = crearRuleta(dom.canvasRuleta);
        requestAnimationFrame(() => {
            ruleta.redimensionar();
            ruleta.dibujar(itemsRuleta);
        });

        actualizarInterfaz();
    }

    function reiniciarPartida() {
        idPartida++;
        cancelarCuentaAuto(false);
        limpiarTemporizadorExhibicion();
        cerrarModal(dom.modalRevelacion);
        cerrarModal(dom.modalFin);

        itemsRuleta = construirItemsPartida(packSeleccionado);
        totalInicial = itemsRuleta.length;
        historial = [];
        estado = 'espera';
        pausado = false;
        indiceGanador = -1;
        itemGanador = null;

        ruleta.dibujar(itemsRuleta);
        actualizarInterfaz();
        if (config.auto) iniciarCuentaAuto();
        mostrarToast('Ruleta reiniciada', 1800);
    }

    function pedirReinicio() {
        mostrarConfirmacion('Reiniciar ruleta', 'Se restaurarán todos los ítems y se vaciará el historial. ¿Continuar?', reiniciarPartida);
    }

    function volverAlSetup() {
        idPartida++;
        cancelarCuentaAuto(false);
        limpiarTemporizadorExhibicion();
        cerrarModal(dom.modalRevelacion);
        cerrarModal(dom.modalFin);

        estado = 'espera';
        pausado = false;
        dom.pantallaJuego.style.display = 'none';
        dom.pantallaSetup.style.display = 'flex';
        dom.badgePartida.style.display = 'none';
        renderizarControlesSetup();
    }

    function pedirVolverAlSetup() {
        mostrarConfirmacion('Volver a configuración', 'La partida actual se descartará y volverás al setup. ¿Continuar?', volverAlSetup);
    }

    function actualizarSegundosAuto(valor) {
        config.segundosAuto = limitarEntero(valor, 3, 120, 10);
        dom.inputSegundosAuto.value = config.segundosAuto;
        guardarConfig();
        actualizarPanelLateral();
    }

    function actualizarSegundosExhibicion(valor) {
        config.segundosExhibicion = limitarEntero(valor, 2, 60, 5);
        dom.inputSegundosExhibicion.value = config.segundosExhibicion;
        guardarConfig();
    }

    function activarControlLateral(elemento, accion) {
        elemento.addEventListener('click', accion);
        elemento.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                accion();
            }
        });
    }

    function inicializarEventos() {
        dom.inputCantidadRango.addEventListener('input', (evento) => sincronizarCantidad(evento.target.value));
        dom.inputCantidadNumero.addEventListener('input', (evento) => sincronizarCantidad(evento.target.value));
        dom.inputSegundosAuto.addEventListener('change', (evento) => actualizarSegundosAuto(evento.target.value));
        dom.inputSegundosExhibicion.addEventListener('change', (evento) => actualizarSegundosExhibicion(evento.target.value));
        dom.btnModoAzar.addEventListener('click', () => establecerModoSeleccion('azar'));
        dom.btnModoManual.addEventListener('click', () => establecerModoSeleccion('manual'));
        dom.btnSeleccionarTodos.addEventListener('click', () => marcarTodosLosItems(true));
        dom.btnSeleccionarNinguno.addEventListener('click', () => marcarTodosLosItems(false));

        dom.toggleEliminacion.addEventListener('click', () => {
            config.eliminacion = !config.eliminacion;
            guardarConfig();
            renderizarControlesSetup();
            actualizarPanelLateral();
        });

        dom.toggleAuto.addEventListener('click', () => {
            config.auto = !config.auto;
            guardarConfig();
            renderizarControlesSetup();
            actualizarPanelLateral();
        });

        dom.btnIrRuleta.addEventListener('click', () => {
            const esManual = packSeleccionado.seleccionable && obtenerModoSeleccion(packSeleccionado) === 'manual';
            if (!esManual) sincronizarCantidad(dom.inputCantidadNumero.value);
            actualizarSegundosAuto(dom.inputSegundosAuto.value);
            actualizarSegundosExhibicion(dom.inputSegundosExhibicion.value);
            guardarConfig();
            armarPartida();
        });

        dom.btnGirar.addEventListener('click', girarRuleta);
        dom.btnListoRevelacion.addEventListener('click', cerrarRevelacion);
        dom.btnReiniciarFin.addEventListener('click', reiniciarPartida);

        activarControlLateral(dom.btnModo, alternarModo);
        activarControlLateral(dom.btnAuto, alternarAuto);
        activarControlLateral(dom.btnPausa, alternarPausa);
        activarControlLateral(dom.btnReiniciar, pedirReinicio);
        activarControlLateral(dom.btnConfig, pedirVolverAlSetup);

        dom.btnConfirmarAccion.addEventListener('click', () => {
            const accion = accionConfirmacionPendiente;
            cerrarConfirmacion();
            if (accion) accion();
        });
        dom.btnCancelarConfirmacion.addEventListener('click', cerrarConfirmacion);

        dom.modalConfirmacion.addEventListener('click', (evento) => {
            if (evento.target === dom.modalConfirmacion) cerrarConfirmacion();
        });
        dom.modalRevelacion.addEventListener('click', (evento) => {
            if (evento.target === dom.modalRevelacion) cerrarRevelacion();
        });

        document.addEventListener('keydown', (evento) => {
            const esEspacio = evento.key === ' ' || evento.code === 'Space';
            if (!esEspacio && evento.key !== 'Enter') return;
            if (dom.pantallaJuego.style.display === 'none') return;
            if (dom.modalConfirmacion.classList.contains('visible') || dom.modalRevelacion.classList.contains('visible') || dom.modalFin.classList.contains('visible')) return;
            const objetivo = evento.target;
            if (objetivo && objetivo.closest && objetivo.closest('input, textarea, select')) return;
            if (objetivo && objetivo.isContentEditable) return;
            evento.preventDefault();
            girarRuleta();
        });
    }

    inicializarEventos();
    renderizarControlesSetup();
})();
