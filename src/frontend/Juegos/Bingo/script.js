// Flujo completo del Bingo: setup, packs propios, sorteo, revelación, eliminación, auto-giro y pausa.
(function () {
    'use strict';

    const CLAVE_CONFIG = 'arcade_bingo_config';
    const LIMITE_ARCHIVO_BYTES = 200 * 1024 * 1024;
    const LIMITE_IMPORTACION_BYTES = 300 * 1024 * 1024;
    const FORMATO_PACK_EXPORTADO = 'arcade-bingo-pack';
    const VERSION_PACK_EXPORTADO = 1;
    const PALETA_COLORES = ['#3498db', '#e74c3c', '#f1c40f', '#9b59b6', '#2ecc71', '#e67e22', '#1abc9c', '#e84393'];
    const packsBase = obtenerPacksBase();
    const plantillasPacks = obtenerPlantillasPacks();
    let packsPropios = [];

    // Fuente de verdad: arcade_config.modoOscuro; arcade_modo_oscuro como compatibilidad.
    let configArcade = null;
    try {
        configArcade = JSON.parse(localStorage.getItem('arcade_config'));
    } catch (error) {
        configArcade = null;
    }
    const modoOscuro = configArcade && typeof configArcade.modoOscuro === 'boolean'
        ? configArcade.modoOscuro
        : localStorage.getItem('arcade_modo_oscuro') === 'true';
    if (modoOscuro) {
        document.body.classList.add('dark-mode');
    }

    function configuracionPorDefecto() {
        return {
            packId: 'numeros',
            cantidades: { numeros: 90, emojis: 50, animales: 50 },
            modosSeleccion: { emojis: 'azar', animales: 'azar' },
            seleccion: { emojis: [], animales: [] },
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

        // Los packs propios todavía no están cargados al leer localStorage; se validan después.
        if (typeof datos.packId === 'string' && datos.packId) limpia.packId = datos.packId;

        if (datos.cantidades && typeof datos.cantidades === 'object') {
            Object.keys(datos.cantidades).forEach((idPack) => {
                limpia.cantidades[idPack] = limitarEntero(datos.cantidades[idPack], 1, 999, 50);
            });
        }

        if (datos.modosSeleccion && typeof datos.modosSeleccion === 'object') {
            Object.keys(datos.modosSeleccion).forEach((idPack) => {
                limpia.modosSeleccion[idPack] = datos.modosSeleccion[idPack] === 'manual' ? 'manual' : 'azar';
            });
        }

        if (datos.seleccion && typeof datos.seleccion === 'object') {
            Object.keys(datos.seleccion).forEach((idPack) => {
                if (!Array.isArray(datos.seleccion[idPack])) return;
                const idsUnicos = [];
                datos.seleccion[idPack].forEach((id) => {
                    if (typeof id === 'string' && idsUnicos.indexOf(id) === -1) idsUnicos.push(id);
                });
                limpia.seleccion[idPack] = idsUnicos;
            });
        }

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
    let packSeleccionado = packsBase[0];
    let ruleta = null;
    let itemsRuleta = [];
    let totalInicial = 0;
    let historial = [];
    let estado = 'espera';
    let pausado = false;
    let indiceGanador = -1;
    let itemGanador = null;
    let idPartida = 0;
    let armandoPartida = false;
    let accionConfirmacionPendiente = null;
    let audioCtx = null;
    let packEditando = null;
    let itemEsperandoPortada = null;
    let avisoIDBMostrado = false;
    let medioRevelacionActual = null;
    let medioPausadoPorJuego = false;
    let tokenMedioRevelacion = 0;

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
        pantallaEditor: document.getElementById('pantallaEditor'),
        gridPacks: document.getElementById('gridPacks'),
        btnImportarPack: document.getElementById('btnImportarPack'),
        inputImportarPack: document.getElementById('inputImportarPack'),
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
        notaRevelacion: document.getElementById('notaRevelacion'),
        btnRepetirRevelacion: document.getElementById('btnRepetirRevelacion'),
        btnListoRevelacion: document.getElementById('btnListoRevelacion'),
        modalConfirmacion: document.getElementById('modalConfirmacion'),
        confirmTitulo: document.getElementById('confirmTitulo'),
        confirmMensaje: document.getElementById('confirmMensaje'),
        btnCancelarConfirmacion: document.getElementById('btnCancelarConfirmacion'),
        btnConfirmarAccion: document.getElementById('btnConfirmarAccion'),
        modalFin: document.getElementById('modalFin'),
        btnReiniciarFin: document.getElementById('btnReiniciarFin'),
        toastContainer: document.getElementById('toastContainer'),
        btnVolverEditor: document.getElementById('btnVolverEditor'),
        inputNombrePack: document.getElementById('inputNombrePack'),
        inputIconoPack: document.getElementById('inputIconoPack'),
        zonaArrastre: document.getElementById('zonaArrastre'),
        btnElegirArchivos: document.getElementById('btnElegirArchivos'),
        inputArchivosEditor: document.getElementById('inputArchivosEditor'),
        inputPortadaAudio: document.getElementById('inputPortadaAudio'),
        textoEditorVacio: document.getElementById('textoEditorVacio'),
        listaItemsEditor: document.getElementById('listaItemsEditor')
    };

    const focosPreviosModales = new WeakMap();

    function mostrarModal(elemento) {
        if (elemento.classList.contains('visible')) return;
        focosPreviosModales.set(elemento, document.activeElement);
        elemento.classList.add('visible');
        const objetivo = elemento.querySelector('.btn-guardar') || elemento.querySelector('button, [tabindex]');
        if (objetivo) {
            setTimeout(() => {
                if (elemento.classList.contains('visible')) objetivo.focus();
            }, 0);
        }
    }

    function cerrarModal(elemento) {
        const estabaVisible = elemento.classList.contains('visible');
        elemento.classList.remove('visible');
        const previo = focosPreviosModales.get(elemento);
        focosPreviosModales.delete(elemento);
        let destino = previo;
        if ((!destino || destino === document.body) && elemento === dom.modalRevelacion) destino = dom.btnGirar;
        if (estabaVisible && destino && typeof destino.focus === 'function') {
            setTimeout(() => {
                if (document.contains(destino) && !destino.disabled) destino.focus();
            }, 0);
        }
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

    function manejarErrorIndexedDB(error, mensajeBase) {
        console.warn(mensajeBase || 'Error de IndexedDB.', error);
        let mensaje = mensajeBase || 'No se pudo acceder a los packs propios.';
        if (error && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
            mensaje = 'No hay espacio suficiente en el navegador para guardar ese archivo.';
        } else if (!packsDB.estaDisponible()) {
            mensaje = 'Este navegador no permite IndexedDB; los packs base siguen funcionando.';
        }
        mostrarToast(mensaje, 4200);
    }

    function avisarIDBNoDisponible() {
        if (avisoIDBMostrado) return;
        avisoIDBMostrado = true;
        mostrarToast('Los packs propios no están disponibles en este navegador; los packs base siguen funcionando.', 4500);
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

    function generarId(prefijo) {
        return prefijo + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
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

    // ObjectURL agrupados por pantalla para revocarlos sin romper imágenes todavía visibles.
    const urlsPorGrupo = Object.create(null);

    function obtenerUrlMedio(idMedio, grupo) {
        if (!idMedio) return Promise.resolve(null);
        if (!urlsPorGrupo[grupo]) urlsPorGrupo[grupo] = Object.create(null);
        const cache = urlsPorGrupo[grupo];
        if (cache[idMedio] && cache[idMedio].url) return Promise.resolve(cache[idMedio].url);
        if (cache[idMedio] && cache[idMedio].promesa) return cache[idMedio].promesa;

        const entrada = {
            url: null,
            promesa: null
        };
        entrada.promesa = packsDB.obtenerMedio(idMedio).then((blob) => {
            if (!blob) return null;
            entrada.url = URL.createObjectURL(blob);
            return entrada.url;
        });
        cache[idMedio] = entrada;
        return entrada.promesa;
    }

    function liberarUrlsGrupo(grupo) {
        const cache = urlsPorGrupo[grupo];
        if (!cache) return;
        Object.keys(cache).forEach((id) => {
            if (cache[id] && cache[id].url) URL.revokeObjectURL(cache[id].url);
        });
        delete urlsPorGrupo[grupo];
    }

    function convertirItemPropio(item, indice) {
        const titulo = item && item.titulo ? String(item.titulo) : 'Sin título';
        return {
            id: item.id,
            etiqueta: titulo,
            titulo: titulo,
            color: PALETA_COLORES[indice % PALETA_COLORES.length],
            tipoMedia: item.tipoMedia || 'imagen',
            mediaId: item.media || null,
            miniaturaId: item.miniatura || null,
            inicio: typeof item.inicio === 'number' ? item.inicio : 0,
            fin: typeof item.fin === 'number' ? item.fin : null,
            esPropio: true
        };
    }

    function convertirItemsPropio(pack) {
        if (!pack || !Array.isArray(pack.items)) return [];
        return pack.items.map((item, indice) => convertirItemPropio(item, indice));
    }

    function actualizarLimitesPackPropio(pack) {
        const total = pack && Array.isArray(pack.items) ? pack.items.length : 0;
        pack.descripcion = total + (total === 1 ? ' ítem propio' : ' ítems propios');
        pack.min = 2;
        pack.max = Math.max(2, total);
        pack.cantidadDefault = Math.max(2, total);
    }

    function adaptarPackPropio(datos) {
        const adaptado = Object.assign({}, datos, {
            tipo: 'medios',
            cantidadAjustable: true,
            seleccionable: true,
            esPropio: true
        });
        actualizarLimitesPackPropio(adaptado);
        adaptado.generar = function (cantidad) {
            const items = convertirItemsPropio(adaptado);
            const limite = limitarEntero(cantidad, 1, Math.max(1, items.length), items.length);
            return items.slice(0, limite);
        };
        return adaptado;
    }

    function serializarPack(pack) {
        return {
            id: pack.id,
            nombre: pack.nombre,
            icono: pack.icono,
            tipo: 'medios',
            plantilla: pack.plantilla || null,
            items: (pack.items || []).map((item) => ({
                id: item.id,
                titulo: item.titulo,
                miniatura: item.miniatura,
                media: item.media,
                tipoMedia: item.tipoMedia,
                inicio: typeof item.inicio === 'number' ? item.inicio : 0,
                fin: typeof item.fin === 'number' ? item.fin : null
            })),
            creado: pack.creado,
            actualizado: pack.actualizado
        };
    }

    function todosLosPacks() {
        return packsBase.concat(packsPropios);
    }

    function buscarPack(idPack) {
        return todosLosPacks().find((pack) => pack.id === idPack) || null;
    }

    function asegurarConfigPack(pack) {
        if (pack.cantidadAjustable) {
            const actual = config.cantidades[pack.id];
            config.cantidades[pack.id] = limitarEntero(actual, pack.min, pack.max, pack.cantidadDefault);
        }
        if (pack.seleccionable) {
            if (!config.modosSeleccion || typeof config.modosSeleccion !== 'object') config.modosSeleccion = {};
            if (!config.seleccion || typeof config.seleccion !== 'object') config.seleccion = {};
            if (config.modosSeleccion[pack.id] !== 'manual') config.modosSeleccion[pack.id] = 'azar';
            if (!Array.isArray(config.seleccion[pack.id])) config.seleccion[pack.id] = [];
        }
    }

    function validarConfigConPacks() {
        packsPropios.forEach(actualizarLimitesPackPropio);
        todosLosPacks().forEach(asegurarConfigPack);
        const pack = buscarPack(config.packId);
        if (!pack) {
            config.packId = 'numeros';
            guardarConfig();
        }

        // Limpia ids guardados que ya no pertenecen a su pack.
        todosLosPacks().forEach((packActual) => {
            if (!packActual.seleccionable || !Array.isArray(config.seleccion[packActual.id])) return;
            const validos = new Set(obtenerCatalogoPack(packActual).map((item) => item.id));
            config.seleccion[packActual.id] = config.seleccion[packActual.id].filter((id, indice, ids) => validos.has(id) && ids.indexOf(id) === indice);
        });
    }

    function obtenerCantidadPack(pack) {
        if (!pack.cantidadAjustable) return pack.cantidadDefault;
        const guardada = config.cantidades[pack.id];
        return limitarEntero(guardada, pack.min, pack.max, pack.cantidadDefault);
    }

    function obtenerCatalogoPack(pack) {
        if (pack.esPropio) return convertirItemsPropio(pack);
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

    function hidratarItemsPropios(items, grupo) {
        return Promise.all(items.map((item) => {
            const copia = Object.assign({}, item);
            if (!copia.miniaturaId) return Promise.resolve(copia);
            return obtenerUrlMedio(copia.miniaturaId, grupo).then((url) => {
                if (url) copia.imagen = url;
                return copia;
            }).catch(() => copia);
        }));
    }

    function construirItemsPartida(pack) {
        const prepararCatalogo = pack.esPropio
            ? hidratarItemsPropios(obtenerCatalogoPack(pack), 'juego')
            : Promise.resolve(obtenerCatalogoPack(pack));

        return prepararCatalogo.then((catalogo) => {
            if (!pack.seleccionable) return pack.generar(obtenerCantidadPack(pack));

            if (obtenerModoSeleccion(pack) === 'manual') {
                const idsMarcados = new Set(obtenerIdsSeleccionados(pack));
                return catalogo.filter((item) => idsMarcados.has(item.id));
            }

            return mezclarSinSesgo(catalogo).slice(0, obtenerCantidadPack(pack));
        });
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

    function crearBotonAccion(texto, etiquetaAria, accion) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = texto;
        boton.setAttribute('aria-label', etiquetaAria);
        boton.addEventListener('click', (evento) => {
            evento.stopPropagation();
            accion();
        });
        return boton;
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
        descripcion.textContent = pack.esPropio ? String((pack.items || []).length) + ' ítems' : (pack.descripcion || '');
        if (pack.esPropio) descripcion.className = 'conteo-propio';

        tarjeta.appendChild(icono);
        tarjeta.appendChild(titulo);
        tarjeta.appendChild(descripcion);

        const acciones = document.createElement('div');
        acciones.className = 'acciones-pack-mini';
        if (pack.esPropio) {
            acciones.appendChild(crearBotonAccion('Editar', 'Editar pack ' + pack.nombre, () => abrirEditorPack(pack)));
            acciones.appendChild(crearBotonAccion('Duplicar', 'Duplicar pack ' + pack.nombre, () => duplicarPackPropio(pack)));
            acciones.appendChild(crearBotonAccion('Exportar', 'Exportar pack ' + pack.nombre, () => exportarPackPropio(pack)));
            acciones.appendChild(crearBotonAccion('Borrar', 'Borrar pack ' + pack.nombre, () => pedirBorrarPack(pack)));
        } else {
            acciones.appendChild(crearBotonAccion('Duplicar', 'Duplicar pack ' + pack.nombre, () => duplicarPackBase(pack)));
        }
        tarjeta.appendChild(acciones);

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

    function crearTarjetaPlantilla(plantilla) {
        const tarjeta = document.createElement('div');
        tarjeta.className = 'tarjeta-pack tarjeta-plantilla';
        tarjeta.setAttribute('role', 'button');
        tarjeta.tabIndex = 0;

        const icono = document.createElement('div');
        icono.className = 'ico';
        icono.textContent = plantilla.icono;
        const titulo = document.createElement('h4');
        titulo.textContent = plantilla.nombre;
        const descripcion = document.createElement('p');
        descripcion.textContent = plantilla.descripcion;

        tarjeta.appendChild(icono);
        tarjeta.appendChild(titulo);
        tarjeta.appendChild(descripcion);

        function crear() {
            crearPackDesdePlantilla(plantilla);
        }
        tarjeta.addEventListener('click', crear);
        tarjeta.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                crear();
            }
        });
        return tarjeta;
    }

    function renderizarPacks() {
        dom.gridPacks.textContent = '';
        packsBase.forEach((pack) => dom.gridPacks.appendChild(crearTarjetaPack(pack)));
        plantillasPacks.forEach((plantilla) => dom.gridPacks.appendChild(crearTarjetaPlantilla(plantilla)));
        packsPropios.forEach((pack) => dom.gridPacks.appendChild(crearTarjetaPack(pack)));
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

    function packTieneSuficientesItems(pack) {
        if (pack.esPropio) return (pack.items || []).length >= 2;
        return true;
    }

    function actualizarEstadoSeleccionManual() {
        if (!packSeleccionado.seleccionable) {
            dom.btnIrRuleta.disabled = false;
            return;
        }

        const cantidad = obtenerIdsSeleccionados(packSeleccionado).length;
        const esManual = obtenerModoSeleccion(packSeleccionado) === 'manual';
        const insuficienteManual = esManual && cantidad < packSeleccionado.min;
        const insuficientePack = !packTieneSuficientesItems(packSeleccionado);
        dom.contadorSeleccion.textContent = cantidad + ' seleccionados';
        dom.avisoSeleccion.textContent = insuficientePack
            ? 'Agregá al menos 2 ítems al pack para poder empezar.'
            : 'Elegí al menos ' + packSeleccionado.min + ' ítems para poder empezar.';
        dom.avisoSeleccion.style.display = (insuficienteManual || (insuficientePack && esManual)) ? 'block' : 'none';
        dom.btnIrRuleta.disabled = insuficienteManual || insuficientePack;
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

    let tokenGrillaSeleccion = 0;

    function pintarGrillaSeleccion(items) {
        const seleccionados = new Set(obtenerIdsSeleccionados(packSeleccionado));
        items.forEach((item) => {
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

    function renderizarGrillaSeleccion() {
        tokenGrillaSeleccion++;
        const token = tokenGrillaSeleccion;
        dom.gridItemsPack.textContent = '';
        liberarUrlsGrupo('setup');
        if (!packSeleccionado.seleccionable) return;

        const catalogo = obtenerCatalogoPack(packSeleccionado);
        if (!packSeleccionado.esPropio) {
            pintarGrillaSeleccion(catalogo);
            return;
        }

        hidratarItemsPropios(catalogo, 'setup').then((items) => {
            if (token !== tokenGrillaSeleccion) return;
            pintarGrillaSeleccion(items);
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
        packsPropios.forEach(actualizarLimitesPackPropio);
        renderizarPacks();

        const ajustable = !!packSeleccionado.cantidadAjustable;
        const seleccionable = !!packSeleccionado.seleccionable;
        const modoSeleccion = obtenerModoSeleccion(packSeleccionado);
        const esManual = seleccionable && modoSeleccion === 'manual';
        const suficientes = packTieneSuficientesItems(packSeleccionado);

        dom.filaModoSeleccion.style.display = seleccionable && suficientes ? 'flex' : 'none';
        dom.panelSeleccionManual.style.display = esManual && suficientes ? 'block' : 'none';
        dom.filaCantidad.style.display = ajustable && !esManual && suficientes ? 'flex' : 'none';

        if (seleccionable) pintarModoSeleccion(modoSeleccion);
        if (esManual && suficientes) renderizarGrillaSeleccion();

        if (ajustable && !esManual && suficientes) {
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
        const pack = buscarPack(idPack);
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

    // ---------- Miniaturas de medios ----------

    function canvasABlob(canvas, tipo, calidad) {
        return new Promise((resolve, reject) => {
            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('No se pudo generar la imagen.'));
            }, tipo || 'image/jpeg', calidad || 0.84);
        });
    }

    function dibujarCoverEnCanvas(fuente, anchoFuente, altoFuente, tamano) {
        const canvas = document.createElement('canvas');
        canvas.width = tamano;
        canvas.height = tamano;
        const ctx = canvas.getContext('2d');
        const escala = Math.max(tamano / anchoFuente, tamano / altoFuente);
        const ancho = anchoFuente * escala;
        const alto = altoFuente * escala;
        ctx.drawImage(fuente, (tamano - ancho) / 2, (tamano - alto) / 2, ancho, alto);
        return canvas;
    }

    function cargarImagenBlob(blob) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const imagen = new Image();
            imagen.onload = function () {
                URL.revokeObjectURL(url);
                resolve(imagen);
            };
            imagen.onerror = function () {
                URL.revokeObjectURL(url);
                reject(new Error('No se pudo leer la imagen.'));
            };
            imagen.src = url;
        });
    }

    function reducirImagenBlob(blob, tamano) {
        tamano = tamano || 160;
        return cargarImagenBlob(blob).then((imagen) => {
            const canvas = dibujarCoverEnCanvas(imagen, imagen.naturalWidth, imagen.naturalHeight, tamano);
            return canvasABlob(canvas, 'image/jpeg', 0.84);
        });
    }

    function extraerFrameVideoBlob(blob, tamano) {
        tamano = tamano || 160;
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'auto';

            let terminado = false;
            function limpiar() {
                URL.revokeObjectURL(url);
                video.removeAttribute('src');
                try { video.load(); } catch (error) { /* noop */ }
            }
            function fallar() {
                if (terminado) return;
                terminado = true;
                limpiar();
                reject(new Error('No se pudo leer el video.'));
            }

            video.addEventListener('error', fallar);
            video.addEventListener('loadedmetadata', () => {
                const duracion = isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
                video.currentTime = duracion < 1 ? duracion * 0.1 : 1;
            });
            video.addEventListener('seeked', () => {
                if (terminado) return;
                try {
                    const ancho = video.videoWidth || 160;
                    const alto = video.videoHeight || 160;
                    const canvas = dibujarCoverEnCanvas(video, ancho, alto, tamano);
                    canvasABlob(canvas, 'image/jpeg', 0.84).then((miniatura) => {
                        terminado = true;
                        limpiar();
                        resolve(miniatura);
                    }).catch(fallar);
                } catch (error) {
                    fallar();
                }
            });
            video.src = url;
        });
    }

    function obtenerDuracionMedioBlob(blob, tipoMedia) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(blob);
            const medio = document.createElement(tipoMedia === 'video' ? 'video' : 'audio');
            medio.preload = 'metadata';
            let terminado = false;

            function limpiar() {
                URL.revokeObjectURL(url);
                medio.removeAttribute('src');
                try { medio.load(); } catch (error) { /* noop */ }
            }
            function fallar() {
                if (terminado) return;
                terminado = true;
                limpiar();
                reject(new Error('No se pudo leer la duración del medio.'));
            }

            medio.addEventListener('error', fallar);
            medio.addEventListener('loadedmetadata', () => {
                if (terminado) return;
                terminado = true;
                const duracion = isFinite(medio.duration) ? medio.duration : 0;
                limpiar();
                resolve(duracion);
            });
            medio.src = url;
        });
    }

    function generarMiniaturaAudioBlob(tamano) {
        tamano = tamano || 160;
        const canvas = document.createElement('canvas');
        canvas.width = tamano;
        canvas.height = tamano;
        const ctx = canvas.getContext('2d');
        const gradiente = ctx.createLinearGradient(0, 0, tamano, tamano);
        gradiente.addColorStop(0, '#9b59b6');
        gradiente.addColorStop(1, '#3498db');
        ctx.fillStyle = gradiente;
        ctx.fillRect(0, 0, tamano, tamano);
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.font = '900 ' + Math.round(tamano * 0.48) + 'px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎵', tamano / 2, tamano / 2 + tamano * 0.03);
        return canvasABlob(canvas, 'image/jpeg', 0.86);
    }

    function generarImagenTextoBlob(item, tamano) {
        tamano = tamano || 480;
        const canvas = document.createElement('canvas');
        canvas.width = tamano;
        canvas.height = tamano;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = item.color || '#3498db';
        ctx.fillRect(0, 0, tamano, tamano);
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.font = '900 ' + Math.round(tamano * 0.42) + 'px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,.25)';
        ctx.shadowBlur = tamano * 0.02;
        ctx.fillText(String(item.etiqueta), tamano / 2, tamano / 2);
        return canvasABlob(canvas, 'image/png', 0.92);
    }

    function generarMiniaturaParaArchivo(blob, tipoMedia) {
        if (tipoMedia === 'imagen') return reducirImagenBlob(blob, 160);
        if (tipoMedia === 'video') return extraerFrameVideoBlob(blob, 160);
        return generarMiniaturaAudioBlob(160);
    }

    // ---------- Editor y persistencia de packs propios ----------

    function obtenerTipoMediaArchivo(archivo) {
        if (!archivo || !archivo.type) return null;
        if (archivo.type.indexOf('image/') === 0) return 'imagen';
        if (archivo.type.indexOf('video/') === 0) return 'video';
        if (archivo.type.indexOf('audio/') === 0) return 'audio';
        return null;
    }

    function nombreSinExtension(nombre) {
        const limpio = String(nombre || 'Ítem').split('\\').pop().split('/').pop();
        const indice = limpio.lastIndexOf('.');
        return indice > 0 ? limpio.slice(0, indice) : limpio;
    }

    function guardarPackPropio(pack) {
        actualizarLimitesPackPropio(pack);
        pack.actualizado = new Date().toISOString();
        return packsDB.guardarPack(serializarPack(pack)).catch((error) => {
            manejarErrorIndexedDB(error, 'No se pudo guardar el pack.');
            throw error;
        });
    }

    function guardarPackEditando() {
        if (!packEditando) return Promise.resolve();
        return guardarPackPropio(packEditando).catch(() => null);
    }

    function crearPackDesdePlantilla(plantilla) {
        if (!packsDB.estaDisponible()) {
            avisarIDBNoDisponible();
            return;
        }

        const ahora = new Date().toISOString();
        const datos = {
            id: generarId('pack'),
            nombre: plantilla.id === 'nuevo' ? 'Pack propio' : plantilla.nombre,
            icono: plantilla.icono,
            tipo: 'medios',
            plantilla: plantilla.id === 'nuevo' ? null : plantilla.id,
            items: [],
            creado: ahora,
            actualizado: ahora
        };

        packsDB.guardarPack(datos).then(() => {
            const adaptado = adaptarPackPropio(datos);
            packsPropios.push(adaptado);
            validarConfigConPacks();
            renderizarControlesSetup();
            abrirEditorPack(adaptado);
            mostrarToast('Pack creado. Agregá archivos para armarlo.', 2600);
        }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo crear el pack.'));
    }

    function abrirEditorPack(pack) {
        if (!pack || !pack.esPropio) return;
        packEditando = pack;
        dom.inputNombrePack.value = pack.nombre || 'Pack propio';
        dom.inputIconoPack.value = pack.icono || '😀';
        dom.pantallaSetup.style.display = 'none';
        dom.pantallaEditor.style.display = 'flex';
        renderizarEditor();
        setTimeout(() => dom.inputNombrePack.focus(), 0);
    }

    function cerrarEditor() {
        guardarPackEditando();
        liberarUrlsGrupo('editor');
        packEditando = null;
        itemEsperandoPortada = null;
        dom.pantallaEditor.style.display = 'none';
        dom.pantallaSetup.style.display = 'flex';
        validarConfigConPacks();
        renderizarControlesSetup();
    }

    function leerSegundosRecorte(valor, permitirVacio) {
        const texto = String(valor == null ? '' : valor).trim().replace(',', '.');
        if (permitirVacio && texto === '') return null;
        const numero = parseFloat(texto);
        return isFinite(numero) ? numero : NaN;
    }

    function pintarValoresRecorte(item, entradaInicio, entradaFin) {
        entradaInicio.value = String(typeof item.inicio === 'number' ? item.inicio : 0);
        entradaFin.value = typeof item.fin === 'number' ? String(item.fin) : '';
    }

    function validarRecorteConDuracion(inicio, fin, duracion) {
        if (!isFinite(inicio) || inicio < 0) return false;
        if (!isFinite(duracion) || duracion <= 0 || inicio >= duracion) return false;
        if (fin === null) return true;
        if (!isFinite(fin)) return false;
        return inicio < fin && fin <= duracion + 0.05;
    }

    const duracionesMediosCache = Object.create(null);
    const duracionesMediosPendientes = Object.create(null);

    function obtenerDuracionMedioItem(item) {
        const clave = String(item.media) + '|' + item.tipoMedia;
        if (isFinite(duracionesMediosCache[clave])) return Promise.resolve(duracionesMediosCache[clave]);
        if (duracionesMediosPendientes[clave]) return duracionesMediosPendientes[clave];

        const promesa = packsDB.obtenerMedio(item.media).then((blob) => {
            if (!blob) throw new Error('Medio no encontrado.');
            return obtenerDuracionMedioBlob(blob, item.tipoMedia);
        }).then((duracion) => {
            duracionesMediosCache[clave] = duracion;
            delete duracionesMediosPendientes[clave];
            return duracion;
        }).catch((error) => {
            delete duracionesMediosPendientes[clave];
            throw error;
        });
        duracionesMediosPendientes[clave] = promesa;
        return promesa;
    }

    function guardarRecorteItem(item, entradaInicio, entradaFin) {
        const inicio = leerSegundosRecorte(entradaInicio.value, false);
        const fin = leerSegundosRecorte(entradaFin.value, true);
        obtenerDuracionMedioItem(item).then((duracion) => {
            if (!validarRecorteConDuracion(inicio, fin, duracion)) {
                pintarValoresRecorte(item, entradaInicio, entradaFin);
                mostrarToast('El recorte debe cumplir: inicio < fin ≤ duración.', 3600);
                return;
            }
            item.inicio = Math.max(0, inicio);
            item.fin = fin === null ? null : fin;
            pintarValoresRecorte(item, entradaInicio, entradaFin);
            guardarPackEditando();
            mostrarToast('Recorte guardado.', 1500);
        }).catch(() => {
            pintarValoresRecorte(item, entradaInicio, entradaFin);
            mostrarToast('No se pudo validar la duración del medio.', 3200);
        });
    }

    function probarRecorteItem(item, fila) {
        const anterior = fila.querySelector('.prueba-recorte');
        if (anterior) anterior.remove();

        obtenerUrlMedio(item.media, 'editor').then((url) => {
            if (!url || !fila.isConnected) return;
            const contenedor = document.createElement('div');
            contenedor.className = 'prueba-recorte';
            const medio = document.createElement(item.tipoMedia === 'video' ? 'video' : 'audio');
            medio.controls = true;
            medio.volume = obtenerVolumen() / 100;
            medio.src = url;
            contenedor.appendChild(medio);
            fila.appendChild(contenedor);

            const inicio = typeof item.inicio === 'number' ? item.inicio : 0;
            const fin = typeof item.fin === 'number' ? item.fin : null;
            medio.addEventListener('loadedmetadata', () => {
                medio.currentTime = Math.min(inicio, Math.max(0, (medio.duration || inicio) - 0.05));
                medio.play().catch(() => null);
            });
            medio.addEventListener('timeupdate', () => {
                if (fin !== null && medio.currentTime >= fin) {
                    medio.pause();
                }
            });
        }).catch(() => mostrarToast('No se pudo preparar la prueba de recorte.', 2800));
    }

    function crearControlesRecorte(item, indice, fila) {
        const contenedor = document.createElement('div');
        contenedor.className = 'recorte-item';

        const etiquetaInicio = document.createElement('label');
        etiquetaInicio.textContent = 'Desde (s)';
        const entradaInicio = document.createElement('input');
        entradaInicio.type = 'number';
        entradaInicio.min = '0';
        entradaInicio.step = '0.1';
        entradaInicio.setAttribute('aria-label', 'Inicio del recorte del ítem ' + (indice + 1));
        etiquetaInicio.appendChild(entradaInicio);

        const etiquetaFin = document.createElement('label');
        etiquetaFin.textContent = 'Hasta (s)';
        const entradaFin = document.createElement('input');
        entradaFin.type = 'number';
        entradaFin.min = '0';
        entradaFin.step = '0.1';
        entradaFin.placeholder = 'final';
        entradaFin.setAttribute('aria-label', 'Fin del recorte del ítem ' + (indice + 1));
        etiquetaFin.appendChild(entradaFin);
        pintarValoresRecorte(item, entradaInicio, entradaFin);

        entradaInicio.addEventListener('change', () => guardarRecorteItem(item, entradaInicio, entradaFin));
        entradaFin.addEventListener('change', () => guardarRecorteItem(item, entradaInicio, entradaFin));

        const probar = document.createElement('button');
        probar.type = 'button';
        probar.textContent = '▶ Probar recorte';
        probar.setAttribute('aria-label', 'Probar recorte del ítem ' + (indice + 1));
        probar.addEventListener('click', () => probarRecorteItem(item, fila));

        contenedor.appendChild(etiquetaInicio);
        contenedor.appendChild(etiquetaFin);
        contenedor.appendChild(probar);
        return contenedor;
    }

    function renderizarEditor() {
        if (!packEditando) return;
        liberarUrlsGrupo('editor');
        dom.listaItemsEditor.textContent = '';
        const items = packEditando.items || [];
        dom.textoEditorVacio.style.display = items.length ? 'none' : 'block';

        items.forEach((item, indice) => {
            const fila = document.createElement('div');
            fila.className = 'item-editor';

            const miniatura = document.createElement('div');
            miniatura.className = 'miniatura-editor';
            miniatura.style.backgroundColor = PALETA_COLORES[indice % PALETA_COLORES.length];
            miniatura.textContent = item.tipoMedia === 'audio' ? '🎵' : item.tipoMedia === 'video' ? '🎬' : '🖼';
            obtenerUrlMedio(item.miniatura, 'editor').then((url) => {
                if (!url || !fila.isConnected) return;
                const imagen = document.createElement('img');
                imagen.alt = '';
                imagen.src = url;
                miniatura.textContent = '';
                miniatura.appendChild(imagen);
            }).catch(() => null);

            const entradaTitulo = document.createElement('input');
            entradaTitulo.type = 'text';
            entradaTitulo.className = 'titulo-item';
            entradaTitulo.value = item.titulo || '';
            entradaTitulo.maxLength = 90;
            entradaTitulo.setAttribute('aria-label', 'Título del ítem ' + (indice + 1));
            entradaTitulo.addEventListener('change', () => {
                item.titulo = entradaTitulo.value.trim() || 'Sin título';
                entradaTitulo.value = item.titulo;
                guardarPackEditando();
            });

            const tipo = document.createElement('span');
            tipo.className = 'tipo-item';
            tipo.textContent = item.tipoMedia === 'audio' ? '🎵 Audio' : item.tipoMedia === 'video' ? '🎬 Video' : '🖼 Imagen';

            const acciones = document.createElement('div');
            acciones.className = 'acciones-item';

            const subir = crearBotonAccion('↑', 'Mover arriba el ítem ' + (indice + 1), () => moverItemEditor(indice, -1));
            subir.disabled = indice === 0;
            const bajar = crearBotonAccion('↓', 'Mover abajo el ítem ' + (indice + 1), () => moverItemEditor(indice, 1));
            bajar.disabled = indice === items.length - 1;
            const borrar = crearBotonAccion('🗑', 'Borrar el ítem ' + (indice + 1), () => borrarItemEditor(indice));

            acciones.appendChild(subir);
            acciones.appendChild(bajar);
            if (item.tipoMedia === 'audio') {
                acciones.appendChild(crearBotonAccion('🖼 Portada', 'Elegir portada para ' + (item.titulo || 'audio'), () => {
                    itemEsperandoPortada = item.id;
                    dom.inputPortadaAudio.value = '';
                    dom.inputPortadaAudio.click();
                }));
            }
            acciones.appendChild(borrar);

            fila.appendChild(miniatura);
            fila.appendChild(entradaTitulo);
            fila.appendChild(tipo);
            fila.appendChild(acciones);
            if (item.tipoMedia === 'audio' || item.tipoMedia === 'video') {
                fila.appendChild(crearControlesRecorte(item, indice, fila));
            }
            dom.listaItemsEditor.appendChild(fila);
        });
    }

    function moverItemEditor(indice, delta) {
        if (!packEditando) return;
        const items = packEditando.items;
        const destino = indice + delta;
        if (destino < 0 || destino >= items.length) return;
        const item = items.splice(indice, 1)[0];
        items.splice(destino, 0, item);
        guardarPackEditando();
        renderizarEditor();
    }

    function borrarItemEditor(indice) {
        if (!packEditando) return;
        const item = packEditando.items.splice(indice, 1)[0];
        if (!item) return;
        const borrados = [];
        if (item.miniatura) borrados.push(packsDB.borrarMedio(item.miniatura).catch(() => null));
        if (item.media) borrados.push(packsDB.borrarMedio(item.media).catch(() => null));
        Promise.all(borrados).then(() => {
            guardarPackEditando();
            renderizarEditor();
        });
    }

    function agregarArchivosEditor(listaArchivos) {
        if (!packEditando || !listaArchivos || !listaArchivos.length) return;
        const totalAntes = (packEditando.items || []).length;
        const archivos = Array.prototype.slice.call(listaArchivos);
        let agregados = 0;
        let rechazados = 0;

        const cadena = archivos.reduce((promesa, archivo) => promesa.then(() => {
            const tipoMedia = obtenerTipoMediaArchivo(archivo);
            if (!tipoMedia || !archivo.size || archivo.size > LIMITE_ARCHIVO_BYTES) {
                rechazados++;
                return null;
            }

            let idMedia = null;
            let idMiniatura = null;
            return packsDB.guardarMedio(archivo).then((id) => {
                idMedia = id;
                return generarMiniaturaParaArchivo(archivo, tipoMedia).catch(() => generarMiniaturaAudioBlob(160));
            }).then((miniaturaBlob) => {
                return packsDB.guardarMedio(miniaturaBlob);
            }).then((idMini) => {
                idMiniatura = idMini;
                packEditando.items.push({
                    id: generarId('it'),
                    titulo: nombreSinExtension(archivo.name),
                    miniatura: idMiniatura,
                    media: idMedia,
                    tipoMedia: tipoMedia,
                    inicio: 0,
                    fin: null
                });
                agregados++;
            }).catch((error) => {
                const limpieza = [];
                if (idMedia) limpieza.push(packsDB.borrarMedio(idMedia).catch(() => null));
                if (idMiniatura) limpieza.push(packsDB.borrarMedio(idMiniatura).catch(() => null));
                return Promise.all(limpieza).then(() => {
                    manejarErrorIndexedDB(error, 'No se pudo guardar uno de los archivos.');
                });
            });
        }), Promise.resolve());

        cadena.then(() => {
            if (agregados) {
                guardarPackEditando();
                // Un pack recién creado no tenía una cantidad elegible; por defecto se juega completo.
                if (totalAntes === 0) {
                    actualizarLimitesPackPropio(packEditando);
                    config.cantidades[packEditando.id] = (packEditando.items || []).length;
                    guardarConfig();
                }
                renderizarEditor();
                mostrarToast(agregados + (agregados === 1 ? ' archivo agregado.' : ' archivos agregados.'), 2600);
            }
            if (rechazados) {
                mostrarToast(rechazados + ' archivo(s) se omitieron por tipo o tamaño.', 3600);
            }
        });
    }

    function cambiarPortadaAudio(archivo) {
        if (!packEditando || !itemEsperandoPortada || !archivo) return;
        const item = packEditando.items.find((candidato) => candidato.id === itemEsperandoPortada);
        itemEsperandoPortada = null;
        if (!item) return;
        if (!archivo.type || archivo.type.indexOf('image/') !== 0 || !archivo.size || archivo.size > LIMITE_ARCHIVO_BYTES) {
            mostrarToast('La portada debe ser una imagen de hasta 200 MB.', 3200);
            return;
        }

        const miniaturaVieja = item.miniatura;
        reducirImagenBlob(archivo, 160).then((miniaturaBlob) => {
            return packsDB.guardarMedio(miniaturaBlob);
        }).then((nuevoId) => {
            item.miniatura = nuevoId;
            return guardarPackEditando().then(() => {
                if (miniaturaVieja) packsDB.borrarMedio(miniaturaVieja).catch(() => null);
                renderizarEditor();
                mostrarToast('Portada actualizada.', 1800);
            });
        }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo guardar la portada.'));
    }

    function duplicarPackPropio(pack) {
        const ahora = new Date().toISOString();
        const copia = serializarPack(pack);
        copia.id = generarId('pack');
        copia.nombre = (pack.nombre || 'Pack propio') + ' (copia)';
        copia.creado = ahora;
        copia.actualizado = ahora;

        const itemsOriginales = pack.items || [];
        copia.items = [];
        const cadena = itemsOriginales.reduce((promesa, item) => promesa.then(() => {
            return Promise.all([
                item.media ? packsDB.obtenerMedio(item.media) : Promise.resolve(null),
                item.miniatura ? packsDB.obtenerMedio(item.miniatura) : Promise.resolve(null)
            ]).then((blobs) => {
                const mediaBlob = blobs[0];
                const miniaturaBlob = blobs[1];
                if (!mediaBlob || !miniaturaBlob) return null;
                return Promise.all([packsDB.guardarMedio(mediaBlob), packsDB.guardarMedio(miniaturaBlob)]).then((ids) => {
                    copia.items.push({
                        id: generarId('it'),
                        titulo: item.titulo,
                        miniatura: ids[1],
                        media: ids[0],
                        tipoMedia: item.tipoMedia,
                        inicio: typeof item.inicio === 'number' ? item.inicio : 0,
                        fin: typeof item.fin === 'number' ? item.fin : null
                    });
                });
            });
        }), Promise.resolve());

        cadena.then(() => {
            return packsDB.guardarPack(copia);
        }).then(() => {
            const adaptado = adaptarPackPropio(copia);
            packsPropios.push(adaptado);
            validarConfigConPacks();
            renderizarControlesSetup();
            mostrarToast('Pack duplicado.', 2200);
        }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo duplicar el pack.'));
    }

    function duplicarPackBase(pack) {
        if (!packsDB.estaDisponible()) {
            avisarIDBNoDisponible();
            return;
        }
        mostrarToast('Duplicando ' + pack.nombre + '…', 1800);
        const ahora = new Date().toISOString();
        const copia = {
            id: generarId('pack'),
            nombre: pack.nombre + ' propio',
            icono: pack.icono,
            tipo: 'medios',
            plantilla: null,
            items: [],
            creado: ahora,
            actualizado: ahora
        };

        const catalogo = pack.generar(pack.max);
        const cadena = catalogo.reduce((promesa, item) => promesa.then(() => {
            const obtenerOriginal = item.imagen
                ? fetch(item.imagen).then((respuesta) => {
                    if (!respuesta.ok) throw new Error('No se pudo leer ' + item.imagen);
                    return respuesta.blob();
                })
                : generarImagenTextoBlob(item, 480);

            return obtenerOriginal.then((blobOriginal) => {
                return Promise.all([
                    packsDB.guardarMedio(blobOriginal),
                    reducirImagenBlob(blobOriginal, 160).then((miniatura) => packsDB.guardarMedio(miniatura))
                ]).then((ids) => {
                    copia.items.push({
                        id: generarId('it'),
                        titulo: item.etiqueta,
                        miniatura: ids[1],
                        media: ids[0],
                        tipoMedia: 'imagen',
                        inicio: 0,
                        fin: null
                    });
                });
            });
        }), Promise.resolve());

        cadena.then(() => packsDB.guardarPack(copia)).then(() => {
            const adaptado = adaptarPackPropio(copia);
            packsPropios.push(adaptado);
            validarConfigConPacks();
            renderizarControlesSetup();
            mostrarToast('Pack base duplicado como propio.', 2600);
        }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo duplicar el pack base.'));
    }

    function blobABase64(blob) {
        return new Promise((resolve, reject) => {
            const lector = new FileReader();
            lector.onload = function () {
                const resultado = typeof lector.result === 'string' ? lector.result : '';
                const coma = resultado.indexOf(',');
                if (coma === -1) {
                    reject(new Error('No se pudo codificar un medio.'));
                    return;
                }
                resolve(resultado.slice(coma + 1));
            };
            lector.onerror = function () {
                reject(new Error('No se pudo leer un medio para exportarlo.'));
            };
            lector.readAsDataURL(blob);
        });
    }

    function base64ABlob(dataBase64, tipo) {
        const limpio = String(dataBase64 || '').replace(/\s/g, '');
        const maximoBase64 = Math.ceil(LIMITE_ARCHIVO_BYTES / 3) * 4 + 4;
        if (!limpio || limpio.length % 4 !== 0 || limpio.length > maximoBase64 || !/^[A-Za-z0-9+/]*={0,2}$/.test(limpio)) {
            throw new Error('Un medio del archivo no tiene un base64 válido.');
        }

        let binario;
        try {
            binario = atob(limpio);
        } catch (error) {
            throw new Error('Un medio del archivo no tiene un base64 válido.');
        }
        const bytes = new Uint8Array(binario.length);
        for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
        return new Blob([bytes], { type: tipo });
    }

    function obtenerIdsMediosPack(pack) {
        const ids = [];
        (pack.items || []).forEach((item) => {
            if (item.media && ids.indexOf(item.media) === -1) ids.push(item.media);
            if (item.miniatura && ids.indexOf(item.miniatura) === -1) ids.push(item.miniatura);
        });
        return ids;
    }

    function nombreArchivoExportacion(pack) {
        const base = String(pack.nombre || 'pack').trim()
            .replace(/[\\/:*?"<>|]/g, '-')
            .replace(/\s+/g, '-')
            .slice(0, 60) || 'pack';
        return base + '.bingo-pack.json';
    }

    function exportarPackPropio(pack) {
        if (!pack || !pack.esPropio) return;
        mostrarToast('Preparando exportación…', 1600);
        const datosPack = serializarPack(pack);
        const ids = obtenerIdsMediosPack(datosPack);

        const entradas = [];
        ids.reduce((promesa, id) => promesa.then(() => {
            return packsDB.obtenerMedio(id).then((blob) => {
                if (!blob) throw new Error('Falta un medio guardado del pack.');
                return blobABase64(blob).then((dataBase64) => {
                    entradas.push({
                        id: id,
                        tipo: blob.type || 'application/octet-stream',
                        dataBase64: dataBase64
                    });
                });
            });
        }), Promise.resolve()).then(() => {
            const medios = Object.create(null);
            entradas.forEach((entrada) => {
                medios[entrada.id] = {
                    tipo: entrada.tipo,
                    dataBase64: entrada.dataBase64
                };
            });

            const contenido = JSON.stringify({
                formato: FORMATO_PACK_EXPORTADO,
                version: VERSION_PACK_EXPORTADO,
                pack: datosPack,
                medios: medios
            }, null, 2);
            const blob = new Blob([contenido], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const enlace = document.createElement('a');
            enlace.href = url;
            enlace.download = nombreArchivoExportacion(pack);
            document.body.appendChild(enlace);
            enlace.click();
            enlace.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            mostrarToast('Pack exportado como JSON.', 2600);
        }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo exportar el pack.'));
    }

    function validarTextoImportado(valor, maximo, campo) {
        if (typeof valor !== 'string' || !valor.trim()) throw new Error('El archivo importado no tiene ' + campo + ' válido.');
        if (valor.length > maximo) throw new Error('El campo ' + campo + ' supera el máximo permitido.');
        return valor.trim();
    }

    function obtenerRegistroMedioImportado(medios, id) {
        if (typeof id !== 'string' || !id) throw new Error('Un ítem referencia un medio inválido.');
        if (!Object.prototype.hasOwnProperty.call(medios, id)) throw new Error('Un ítem referencia un medio que no existe en el archivo.');
        const registro = medios[id];
        if (!registro || typeof registro !== 'object') throw new Error('Un medio del archivo tiene formato inválido.');
        if (typeof registro.tipo !== 'string' || !obtenerTipoMediaArchivo({ type: registro.tipo })) {
            throw new Error('Un medio del archivo tiene un tipo MIME no permitido.');
        }
        if (typeof registro.dataBase64 !== 'string') throw new Error('Un medio del archivo no tiene datos base64.');
        return registro;
    }

    function validarNumeroImportado(valor, defecto, campo) {
        if (valor === undefined || valor === null) return defecto;
        if (typeof valor !== 'number' || !isFinite(valor) || valor < 0) throw new Error('El campo ' + campo + ' de un ítem no es válido.');
        return valor;
    }

    function validarYDecodificarPackImportado(datos) {
        if (!datos || typeof datos !== 'object' || Array.isArray(datos)) throw new Error('El archivo no tiene la estructura esperada.');
        if (datos.formato !== FORMATO_PACK_EXPORTADO) throw new Error('El archivo no es un pack de Bingo.');
        if (datos.version !== VERSION_PACK_EXPORTADO) throw new Error('La versión del pack no es compatible.');
        if (!datos.pack || typeof datos.pack !== 'object' || Array.isArray(datos.pack)) throw new Error('El pack del archivo tiene formato inválido.');
        if (datos.pack.tipo !== 'medios') throw new Error('Solo se pueden importar packs de medios.');
        if (!Array.isArray(datos.pack.items)) throw new Error('El pack no tiene una lista de ítems válida.');
        if (!datos.medios || typeof datos.medios !== 'object' || Array.isArray(datos.medios)) throw new Error('El archivo no tiene medios válidos.');

        const plantilla = datos.pack.plantilla === null || datos.pack.plantilla === undefined ? null : datos.pack.plantilla;
        if (plantilla !== null && ['memes', 'canciones', 'escenas'].indexOf(plantilla) === -1) {
            throw new Error('La plantilla del pack importado no es válida.');
        }

        const validado = {
            nombre: validarTextoImportado(datos.pack.nombre, 60, 'nombre'),
            icono: validarTextoImportado(datos.pack.icono, 4, 'ícono'),
            plantilla: plantilla,
            items: [],
            blobs: Object.create(null)
        };
        const idsRequeridos = [];
        const mediosUsados = [];
        const miniaturasUsadas = [];

        datos.pack.items.forEach((itemCrudo) => {
            if (!itemCrudo || typeof itemCrudo !== 'object' || Array.isArray(itemCrudo)) throw new Error('Un ítem del pack tiene formato inválido.');
            const tipoMedia = itemCrudo.tipoMedia;
            if (['imagen', 'video', 'audio'].indexOf(tipoMedia) === -1) throw new Error('Un ítem tiene un tipo de medio desconocido.');

            const registroMedia = obtenerRegistroMedioImportado(datos.medios, itemCrudo.media);
            const registroMiniatura = obtenerRegistroMedioImportado(datos.medios, itemCrudo.miniatura);
            if (obtenerTipoMediaArchivo({ type: registroMedia.tipo }) !== tipoMedia) {
                throw new Error('El tipo MIME de un medio no coincide con su ítem.');
            }
            if (obtenerTipoMediaArchivo({ type: registroMiniatura.tipo }) !== 'imagen') {
                throw new Error('La miniatura de un ítem no es una imagen.');
            }

            const inicio = validarNumeroImportado(itemCrudo.inicio, 0, 'inicio');
            const fin = itemCrudo.fin === null || itemCrudo.fin === undefined ? null : validarNumeroImportado(itemCrudo.fin, null, 'fin');
            if (fin !== null && fin <= inicio) throw new Error('Un recorte tiene fin menor o igual al inicio.');
            if (mediosUsados.indexOf(itemCrudo.media) !== -1 || miniaturasUsadas.indexOf(itemCrudo.miniatura) !== -1) {
                throw new Error('El archivo reutiliza medios entre ítems; exportá cada ítem con sus propios archivos.');
            }
            mediosUsados.push(itemCrudo.media);
            miniaturasUsadas.push(itemCrudo.miniatura);

            validado.items.push({
                titulo: validarTextoImportado(itemCrudo.titulo, 90, 'título'),
                miniatura: itemCrudo.miniatura,
                media: itemCrudo.media,
                tipoMedia: tipoMedia,
                inicio: inicio,
                fin: fin
            });
            if (idsRequeridos.indexOf(itemCrudo.media) === -1) idsRequeridos.push(itemCrudo.media);
            if (idsRequeridos.indexOf(itemCrudo.miniatura) === -1) idsRequeridos.push(itemCrudo.miniatura);
        });

        return idsRequeridos.reduce((promesa, id) => promesa.then(() => {
            const registro = obtenerRegistroMedioImportado(datos.medios, id);
            const blob = base64ABlob(registro.dataBase64, registro.tipo);
            if (!blob.size) throw new Error('Un medio del archivo está vacío.');
            if (blob.size > LIMITE_ARCHIVO_BYTES) throw new Error('Un medio supera el máximo de 200 MB.');
            validado.blobs[id] = blob;
        }), Promise.resolve()).then(() => validado);
    }

    function guardarPackImportado(validado) {
        const idsRequeridos = [];
        validado.items.forEach((item) => {
            if (idsRequeridos.indexOf(item.media) === -1) idsRequeridos.push(item.media);
            if (idsRequeridos.indexOf(item.miniatura) === -1) idsRequeridos.push(item.miniatura);
        });

        const mapaIds = Object.create(null);
        const idsGuardados = [];
        const cadena = idsRequeridos.reduce((promesa, idViejo) => promesa.then(() => {
            return packsDB.guardarMedio(validado.blobs[idViejo]).then((idNuevo) => {
                mapaIds[idViejo] = idNuevo;
                idsGuardados.push(idNuevo);
            });
        }), Promise.resolve());

        return cadena.then(() => {
            const ahora = new Date().toISOString();
            const pack = {
                id: generarId('pack'),
                nombre: validado.nombre,
                icono: validado.icono,
                tipo: 'medios',
                plantilla: validado.plantilla,
                items: validado.items.map((item) => ({
                    id: generarId('it'),
                    titulo: item.titulo,
                    miniatura: mapaIds[item.miniatura],
                    media: mapaIds[item.media],
                    tipoMedia: item.tipoMedia,
                    inicio: item.inicio,
                    fin: item.fin
                })),
                creado: ahora,
                actualizado: ahora
            };
            return packsDB.guardarPack(pack).then(() => pack);
        }).catch((error) => {
            return Promise.all(idsGuardados.map((id) => packsDB.borrarMedio(id).catch(() => null))).catch(() => null).then(() => {
                throw error;
            });
        });
    }

    function importarPackArchivo(archivo) {
        if (!archivo) return;
        if (!packsDB.estaDisponible()) {
            avisarIDBNoDisponible();
            return;
        }
        if (!archivo.size) {
            mostrarToast('El archivo de importación está vacío.', 3400);
            return;
        }
        if (archivo.size > LIMITE_IMPORTACION_BYTES) {
            mostrarToast('El archivo de importación supera el máximo de 300 MB.', 4200);
            return;
        }

        mostrarToast('Importando pack…', 1800);
        archivo.text().then((texto) => {
            let datos;
            try {
                datos = JSON.parse(texto);
            } catch (error) {
                throw new Error('El archivo no es un JSON válido.');
            }
            return validarYDecodificarPackImportado(datos);
        }).then((validado) => {
            return guardarPackImportado(validado);
        }).then((pack) => {
            packsPropios.push(adaptarPackPropio(pack));
            validarConfigConPacks();
            renderizarControlesSetup();
            mostrarToast('Pack importado: ' + pack.nombre, 3200);
        }).catch((error) => {
            if (error && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
                manejarErrorIndexedDB(error, 'No hay espacio suficiente para importar el pack.');
                return;
            }
            mostrarToast('No se pudo importar el pack: ' + (error && error.message ? error.message : 'formato inválido.'), 5000);
        });
    }

    function pedirBorrarPack(pack) {
        mostrarConfirmacion('Borrar pack', 'Se borrará “' + pack.nombre + '” y todos sus archivos guardados. ¿Continuar?', () => {
            packsDB.borrarPack(pack.id).then(() => {
                packsPropios = packsPropios.filter((candidato) => candidato.id !== pack.id);
                if (config.packId === pack.id) config.packId = 'numeros';
                if (packSeleccionado.id === pack.id) packSeleccionado = packsBase[0];
                guardarConfig();
                validarConfigConPacks();
                renderizarControlesSetup();
                mostrarToast('Pack borrado.', 2200);
            }).catch((error) => manejarErrorIndexedDB(error, 'No se pudo borrar el pack.'));
        });
    }

    function cargarPacksPropios() {
        if (!packsDB.estaDisponible()) {
            avisarIDBNoDisponible();
            validarConfigConPacks();
            packSeleccionado = buscarPack(config.packId) || packsBase[0];
            renderizarControlesSetup();
            return;
        }

        packsDB.listarPacks().then((datos) => {
            packsPropios = datos
                .filter((pack) => pack && typeof pack.id === 'string' && Array.isArray(pack.items))
                .map(adaptarPackPropio)
                .sort((a, b) => String(a.actualizado || '').localeCompare(String(b.actualizado || '')));
            validarConfigConPacks();
            packSeleccionado = buscarPack(config.packId) || packsBase[0];
            renderizarControlesSetup();
        }).catch((error) => {
            manejarErrorIndexedDB(error, 'No se pudieron cargar los packs propios.');
            validarConfigConPacks();
            packSeleccionado = buscarPack(config.packId) || packsBase[0];
            renderizarControlesSetup();
        });
    }

    // ---------- Juego: auto-giro, revelación, eliminación y pausa ----------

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

    function pintarImagenRevelacion(item) {
        dom.mediaGrande.textContent = '';
        dom.mediaGrande.classList.add('con-imagen');
        dom.mediaGrande.style.background = '';

        const imagen = document.createElement('img');
        imagen.className = 'imagen-revelada';
        imagen.alt = item.etiqueta;
        imagen.src = item.imagen;
        imagen.addEventListener('error', () => {
            if (estado === 'revelando' && itemGanador === item) pintarTextoRevelacion(item);
        });
        dom.mediaGrande.appendChild(imagen);

        // En packs propios la ruleta usa la miniatura; la revelación cambia al archivo original.
        if (item.esPropio && item.mediaId) {
            obtenerUrlMedio(item.mediaId, 'revelacion').then((url) => {
                if (url && estado === 'revelando' && itemGanador === item) imagen.src = url;
            }).catch(() => null);
        }
    }

    function esMedioReproducible(item) {
        return !!(item && item.esPropio && item.mediaId && (item.tipoMedia === 'video' || item.tipoMedia === 'audio'));
    }

    function calcularRecorteReproduccion(item, duracion) {
        let inicio = typeof item.inicio === 'number' && isFinite(item.inicio) ? Math.max(0, item.inicio) : 0;
        if (isFinite(duracion) && duracion > 0) inicio = Math.min(inicio, Math.max(0, duracion - 0.05));
        let fin = typeof item.fin === 'number' && isFinite(item.fin) ? item.fin : null;
        if (fin !== null && (fin <= inicio || (isFinite(duracion) && fin > duracion + 0.05))) fin = null;
        if (fin !== null && isFinite(duracion)) fin = Math.min(fin, duracion);
        return { inicio: inicio, fin: fin };
    }

    function detenerMedioRevelacion() {
        tokenMedioRevelacion++;
        medioPausadoPorJuego = false;
        if (!medioRevelacionActual) return;
        medioRevelacionActual.pause();
        medioRevelacionActual.removeAttribute('src');
        medioRevelacionActual.load();
        medioRevelacionActual = null;
    }

    function intentarReproducirMedio(medio, botonSonido) {
        medio.volume = obtenerVolumen() / 100;
        let reproduccion;
        try {
            reproduccion = medio.play();
        } catch (error) {
            reproduccion = null;
        }

        if (!reproduccion || typeof reproduccion.catch !== 'function') return;
        reproduccion.catch(() => {
            medio.muted = true;
            botonSonido.style.display = 'block';
            medio.play().catch(() => null);
        });
    }

    function prepararMedioRevelacion(item) {
        dom.mediaGrande.textContent = '';
        dom.mediaGrande.classList.add('con-imagen');
        dom.mediaGrande.style.background = '';

        const cargando = document.createElement('span');
        cargando.className = 'cargando-media';
        cargando.textContent = 'Cargando medio…';
        dom.mediaGrande.appendChild(cargando);

        const token = tokenMedioRevelacion;
        obtenerUrlMedio(item.mediaId, 'revelacion').then((url) => {
            if (!url || token !== tokenMedioRevelacion || estado !== 'revelando' || itemGanador !== item) return;
            dom.mediaGrande.textContent = '';

            const medio = document.createElement(item.tipoMedia === 'video' ? 'video' : 'audio');
            medio.controls = true;
            medio.preload = 'auto';
            medio.volume = obtenerVolumen() / 100;
            if (item.tipoMedia === 'video') {
                medio.className = 'video-revelado';
                medio.playsInline = true;
                dom.mediaGrande.appendChild(medio);
            } else {
                medio.className = 'audio-revelado';
                const contenedorAudio = document.createElement('div');
                contenedorAudio.className = 'media-audio-grande';
                if (item.imagen) {
                    const portada = document.createElement('img');
                    portada.className = 'portada-audio-grande';
                    portada.alt = 'Portada de ' + item.etiqueta;
                    portada.src = item.imagen;
                    contenedorAudio.appendChild(portada);
                }
                contenedorAudio.appendChild(medio);
                dom.mediaGrande.appendChild(contenedorAudio);
            }

            const botonSonido = document.createElement('button');
            botonSonido.type = 'button';
            botonSonido.className = 'btn-activar-sonido';
            botonSonido.textContent = '🔊 Activar sonido';
            botonSonido.style.display = 'none';
            botonSonido.addEventListener('click', () => {
                medio.muted = false;
                medio.volume = obtenerVolumen() / 100;
                botonSonido.style.display = 'none';
                medio.play().catch(() => null);
            });
            dom.mediaGrande.appendChild(botonSonido);

            medioRevelacionActual = medio;
            medio.addEventListener('loadedmetadata', () => {
                if (token !== tokenMedioRevelacion || medioRevelacionActual !== medio) return;
                const recorte = calcularRecorteReproduccion(item, medio.duration);
                medio.currentTime = recorte.inicio;
                if (!pausado) intentarReproducirMedio(medio, botonSonido);
            });
            medio.addEventListener('timeupdate', () => {
                if (token !== tokenMedioRevelacion || medioRevelacionActual !== medio) return;
                const recorte = calcularRecorteReproduccion(item, medio.duration);
                if (recorte.fin !== null && medio.currentTime >= recorte.fin) {
                    cerrarRevelacion();
                }
            });
            medio.addEventListener('ended', () => {
                if (token === tokenMedioRevelacion && medioRevelacionActual === medio) cerrarRevelacion();
            });
            medio.addEventListener('error', () => {
                if (token === tokenMedioRevelacion && estado === 'revelando' && itemGanador === item) {
                    pintarTextoRevelacion(item);
                    iniciarTemporizadorExhibicion();
                }
            });
            medio.src = url;
        }).catch(() => {
            if (token === tokenMedioRevelacion && estado === 'revelando' && itemGanador === item) {
                pintarTextoRevelacion(item);
                iniciarTemporizadorExhibicion();
            }
        });
    }

    function repetirMedioRevelacion() {
        if (!medioRevelacionActual || !itemGanador) return;
        const recorte = calcularRecorteReproduccion(itemGanador, medioRevelacionActual.duration);
        medioRevelacionActual.currentTime = recorte.inicio;
        medioRevelacionActual.play().catch(() => null);
    }

    function mostrarRevelacion() {
        itemGanador = itemsRuleta[indiceGanador];
        if (!itemGanador) {
            estado = 'espera';
            actualizarInterfaz();
            return;
        }

        detenerMedioRevelacion();
        liberarUrlsGrupo('revelacion');
        estado = 'revelando';
        const orden = historial.length + 1;
        const esMedio = esMedioReproducible(itemGanador);
        const tieneImagen = !esMedio && itemGanador.tipoMedia === 'imagen' && !!itemGanador.imagen;
        dom.numeroSalida.textContent = 'Salida #' + orden;
        dom.tituloRevelacion.textContent = (tieneImagen || esMedio) ? itemGanador.etiqueta : packSeleccionado.icono + ' ' + packSeleccionado.nombre;
        dom.btnRepetirRevelacion.style.display = esMedio ? 'inline-block' : 'none';

        if (esMedio) {
            prepararMedioRevelacion(itemGanador);
            dom.notaRevelacion.textContent = 'La revelación terminará sola al finalizar el medio o al llegar al fin del recorte.';
        } else if (tieneImagen) {
            pintarImagenRevelacion(itemGanador);
        } else {
            pintarTextoRevelacion(itemGanador);
        }

        mostrarModal(dom.modalRevelacion);
        if (!esMedio) iniciarTemporizadorExhibicion();
        actualizarEstadoUI();
    }

    function cerrarRevelacion() {
        if (estado !== 'revelando' || !itemGanador) return;

        limpiarTemporizadorExhibicion();
        detenerMedioRevelacion();
        cerrarModal(dom.modalRevelacion);
        liberarUrlsGrupo('revelacion');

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
            if (estado === 'revelando' && medioRevelacionActual && !medioRevelacionActual.paused) {
                medioRevelacionActual.pause();
                medioPausadoPorJuego = true;
            }
        } else {
            if (estado === 'espera' && autoRestanteMs > 0) activarCuentaAuto();
            if (estado === 'revelando' && exhibicionRestanteMs > 0) activarTemporizadorExhibicion();
            if (estado === 'revelando' && medioRevelacionActual && medioPausadoPorJuego) {
                medioRevelacionActual.play().catch(() => null);
                medioPausadoPorJuego = false;
            }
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
        packSeleccionado = buscarPack(config.packId) || packsBase[0];
        if (!packTieneSuficientesItems(packSeleccionado)) {
            mostrarToast('Este pack necesita al menos 2 ítems para jugar.', 3200);
            renderizarControlesSetup();
            return;
        }
        if (packSeleccionado.seleccionable && obtenerModoSeleccion(packSeleccionado) === 'manual' && obtenerIdsSeleccionados(packSeleccionado).length < packSeleccionado.min) {
            renderizarControlesSetup();
            return;
        }
        if (armandoPartida) return;
        armandoPartida = true;
        dom.btnIrRuleta.disabled = true;
        liberarUrlsGrupo('juego');

        construirItemsPartida(packSeleccionado).then((items) => {
            if (items.length < 1) throw new Error('El pack no tiene ítems seleccionados.');
            idPartida++;
            cancelarCuentaAuto(false);
            limpiarTemporizadorExhibicion();
            detenerMedioRevelacion();
            cerrarModal(dom.modalRevelacion);
            cerrarModal(dom.modalFin);
            liberarUrlsGrupo('setup');
            liberarUrlsGrupo('revelacion');

            itemsRuleta = items;
            totalInicial = itemsRuleta.length;
            historial = [];
            estado = 'espera';
            pausado = false;
            indiceGanador = -1;
            itemGanador = null;

            dom.pantallaSetup.style.display = 'none';
            dom.pantallaEditor.style.display = 'none';
            dom.pantallaJuego.style.display = 'flex';
            dom.badgePartida.style.display = 'block';
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
                document.activeElement.blur();
            }

            if (!ruleta) ruleta = crearRuleta(dom.canvasRuleta);
            ruleta.redimensionar();
            ruleta.dibujar(itemsRuleta);

            actualizarInterfaz();
        }).catch((error) => {
            console.warn('No se pudo armar la partida.', error);
            mostrarToast('No se pudo preparar la ruleta con ese pack.', 3200);
            renderizarControlesSetup();
        }).then(() => {
            armandoPartida = false;
            if (dom.pantallaSetup.style.display !== 'none') actualizarEstadoSeleccionManual();
        });
    }

    function reiniciarPartida() {
        const idAlSolicitar = idPartida;
        liberarUrlsGrupo('juego');
        construirItemsPartida(packSeleccionado).then((items) => {
            if (idAlSolicitar !== idPartida) return;
            idPartida++;
            cancelarCuentaAuto(false);
            limpiarTemporizadorExhibicion();
            detenerMedioRevelacion();
            cerrarModal(dom.modalRevelacion);
            cerrarModal(dom.modalFin);
            liberarUrlsGrupo('revelacion');

            itemsRuleta = items;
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
        }).catch(() => {
            mostrarToast('No se pudo reiniciar la ruleta.', 2600);
        });
    }

    function pedirReinicio() {
        mostrarConfirmacion('Reiniciar ruleta', 'Se restaurarán todos los ítems y se vaciará el historial. ¿Continuar?', reiniciarPartida);
    }

    function volverAlSetup() {
        idPartida++;
        cancelarCuentaAuto(false);
        limpiarTemporizadorExhibicion();
        detenerMedioRevelacion();
        cerrarModal(dom.modalRevelacion);
        cerrarModal(dom.modalFin);
        liberarUrlsGrupo('revelacion');
        liberarUrlsGrupo('juego');

        estado = 'espera';
        pausado = false;
        dom.pantallaJuego.style.display = 'none';
        dom.pantallaSetup.style.display = 'flex';
        dom.badgePartida.style.display = 'none';
        validarConfigConPacks();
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
        dom.btnImportarPack.addEventListener('click', () => dom.inputImportarPack.click());
        dom.inputImportarPack.addEventListener('change', () => {
            importarPackArchivo(dom.inputImportarPack.files[0]);
            dom.inputImportarPack.value = '';
        });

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
        dom.btnRepetirRevelacion.addEventListener('click', repetirMedioRevelacion);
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

        dom.inputNombrePack.addEventListener('change', () => {
            if (!packEditando) return;
            packEditando.nombre = dom.inputNombrePack.value.trim() || 'Pack propio';
            dom.inputNombrePack.value = packEditando.nombre;
            guardarPackEditando();
        });
        dom.inputIconoPack.addEventListener('change', () => {
            if (!packEditando) return;
            packEditando.icono = dom.inputIconoPack.value.trim() || '😀';
            dom.inputIconoPack.value = packEditando.icono;
            guardarPackEditando();
        });
        dom.btnVolverEditor.addEventListener('click', cerrarEditor);
        dom.btnElegirArchivos.addEventListener('click', (evento) => {
            evento.stopPropagation();
            dom.inputArchivosEditor.click();
        });
        dom.inputArchivosEditor.addEventListener('change', () => {
            agregarArchivosEditor(dom.inputArchivosEditor.files);
            dom.inputArchivosEditor.value = '';
        });
        dom.inputPortadaAudio.addEventListener('change', () => {
            cambiarPortadaAudio(dom.inputPortadaAudio.files[0]);
            dom.inputPortadaAudio.value = '';
        });
        dom.zonaArrastre.addEventListener('click', () => dom.inputArchivosEditor.click());
        dom.zonaArrastre.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                dom.inputArchivosEditor.click();
            }
        });
        ['dragenter', 'dragover'].forEach((tipo) => {
            dom.zonaArrastre.addEventListener(tipo, (evento) => {
                evento.preventDefault();
                dom.zonaArrastre.classList.add('arrastrando');
            });
        });
        ['dragleave', 'drop'].forEach((tipo) => {
            dom.zonaArrastre.addEventListener(tipo, (evento) => {
                evento.preventDefault();
                dom.zonaArrastre.classList.remove('arrastrando');
            });
        });
        dom.zonaArrastre.addEventListener('drop', (evento) => {
            if (evento.dataTransfer && evento.dataTransfer.files) agregarArchivosEditor(evento.dataTransfer.files);
        });

        document.addEventListener('keydown', (evento) => {
            if (evento.key === 'Escape') {
                if (dom.modalConfirmacion.classList.contains('visible')) {
                    evento.preventDefault();
                    cerrarConfirmacion();
                }
                return;
            }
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

    validarConfigConPacks();
    packSeleccionado = buscarPack(config.packId) || packsBase[0];
    inicializarEventos();
    renderizarControlesSetup();
    cargarPacksPropios();
})();
