// Lógica pura del mazo de Conectando Letras.
// Se expone en window para el juego y en module.exports para verificarla con Node.
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    root.ConectandoMazo = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const LETRAS_POSIBLES = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');

    const DISTRIBUCION_AZULES = Object.freeze({
        A: 4, B: 1, C: 2, D: 2, E: 4, F: 1, G: 1, H: 1, I: 2, J: 1, K: 1,
        L: 3, M: 2, N: 3, 'Ñ': 1, O: 4, P: 2, Q: 1, R: 3, S: 3, T: 3,
        U: 2, V: 1, W: 1, X: 1, Y: 1, Z: 1
    });

    const DISTRIBUCION_ROJAS = Object.freeze({
        A: 2, B: 2, C: 2, D: 2, E: 2, F: 2, G: 2, H: 1, I: 2, J: 1, K: 1,
        L: 2, M: 2, N: 2, 'Ñ': 1, O: 2, P: 2, Q: 1, R: 2, S: 2, T: 2,
        U: 2, V: 2, W: 1, X: 1, Y: 1, Z: 1
    });

    const TIPOS_ESPECIALES = Object.freeze({
        cambio: Object.freeze({ cantidad: 6, texto: 'Cambio' }),
        tema: Object.freeze({ cantidad: 10, texto: 'Tema obligatorio' }),
        longitud2: Object.freeze({ cantidad: 2, texto: 'Exactamente 2 sílabas' }),
        longitud3: Object.freeze({ cantidad: 2, texto: 'Exactamente 3 sílabas' }),
        longitud4mas: Object.freeze({ cantidad: 2, texto: '4 o más sílabas' }),
        deletrear: Object.freeze({ cantidad: 1, texto: 'Deletrear la palabra' })
    });

    const TEMAS_OBLIGATORIOS = Object.freeze(['País', 'Animal', 'Comida', 'Nombre', 'Película', 'Famoso']);

    function obtenerConfiguracionMazoPorDefecto() {
        const especialesActivos = {};
        Object.keys(TIPOS_ESPECIALES).forEach(tipo => { especialesActivos[tipo] = true; });

        return {
            cantidadMazos: 1,
            segundosRevelado: 3,
            letrasActivas: [...LETRAS_POSIBLES],
            especialesActivos
        };
    }

    function normalizarConfiguracionMazo(configuracion) {
        const base = obtenerConfiguracionMazoPorDefecto();
        const entrada = configuracion && typeof configuracion === 'object' ? configuracion : {};
        const cantidadMazos = Number.parseInt(entrada.cantidadMazos, 10);
        const segundosRevelado = Number.parseInt(entrada.segundosRevelado, 10);
        const letrasActivas = Array.isArray(entrada.letrasActivas)
            ? LETRAS_POSIBLES.filter(letra => entrada.letrasActivas.includes(letra))
            : [...base.letrasActivas];
        const especialesActivos = {};

        Object.keys(TIPOS_ESPECIALES).forEach(tipo => {
            const valor = entrada.especialesActivos && entrada.especialesActivos[tipo];
            especialesActivos[tipo] = typeof valor === 'boolean' ? valor : base.especialesActivos[tipo];
        });

        return {
            cantidadMazos: Number.isInteger(cantidadMazos) && cantidadMazos >= 1 ? cantidadMazos : base.cantidadMazos,
            segundosRevelado: Number.isInteger(segundosRevelado) && segundosRevelado >= 1 ? segundosRevelado : base.segundosRevelado,
            letrasActivas,
            especialesActivos
        };
    }

    function agregarCartasDeLetra(cartas, tipo, letra, cantidad, numeroMazo, contador) {
        for (let copia = 1; copia <= cantidad; copia++) {
            cartas.push({
                id: `m${numeroMazo}-${contador.valor++}`,
                tipo,
                letra,
                mazo: numeroMazo
            });
        }
    }

    function construirMazo(configuracion) {
        const config = normalizarConfiguracionMazo(configuracion);
        const cartas = [];
        const contador = { valor: 1 };

        for (let numeroMazo = 1; numeroMazo <= config.cantidadMazos; numeroMazo++) {
            LETRAS_POSIBLES.forEach(letra => {
                if (!config.letrasActivas.includes(letra)) return;
                agregarCartasDeLetra(cartas, 'azul', letra, DISTRIBUCION_AZULES[letra], numeroMazo, contador);
                agregarCartasDeLetra(cartas, 'roja', letra, DISTRIBUCION_ROJAS[letra], numeroMazo, contador);
            });

            Object.keys(TIPOS_ESPECIALES).forEach(tipoEspecial => {
                if (!config.especialesActivos[tipoEspecial]) return;
                for (let copia = 1; copia <= TIPOS_ESPECIALES[tipoEspecial].cantidad; copia++) {
                    cartas.push({
                        id: `m${numeroMazo}-${contador.valor++}`,
                        tipo: 'especial',
                        especial: tipoEspecial,
                        mazo: numeroMazo
                    });
                }
            });
        }

        return cartas;
    }

    function obtenerCrypto(cryptoExterno) {
        const cryptoDisponible = cryptoExterno || globalThis.crypto;
        if (!cryptoDisponible || typeof cryptoDisponible.getRandomValues !== 'function') {
            throw new Error('crypto.getRandomValues no está disponible');
        }
        return cryptoDisponible;
    }

    // Muestreo por rechazo: evita el sesgo de módulo cuando 2^32 no es divisible por el rango.
    function enteroAleatorioSinSesgo(maximoExclusivo, cryptoExterno) {
        if (!Number.isInteger(maximoExclusivo) || maximoExclusivo < 1 || maximoExclusivo > 0x100000000) {
            throw new Error('El máximo aleatorio debe ser un entero entre 1 y 2^32');
        }
        if (maximoExclusivo === 1) return 0;

        const cryptoDisponible = obtenerCrypto(cryptoExterno);
        const limiteSinSesgo = Math.floor(0x100000000 / maximoExclusivo) * maximoExclusivo;
        const buffer = new Uint32Array(1);
        let valor;

        do {
            cryptoDisponible.getRandomValues(buffer);
            valor = buffer[0];
        } while (valor >= limiteSinSesgo);

        return valor % maximoExclusivo;
    }

    function mezclar(cartas, cryptoExterno) {
        if (!Array.isArray(cartas)) throw new Error('Las cartas a mezclar deben ser un array');
        const mezcladas = [...cartas];

        for (let indice = mezcladas.length - 1; indice > 0; indice--) {
            const destino = enteroAleatorioSinSesgo(indice + 1, cryptoExterno);
            const temporal = mezcladas[indice];
            mezcladas[indice] = mezcladas[destino];
            mezcladas[destino] = temporal;
        }

        return mezcladas;
    }

    function repartirAleatorio(cartas, cantidadJugadores, cryptoExterno) {
        if (!Array.isArray(cartas)) throw new Error('Las cartas a repartir deben ser un array');
        if (!Number.isInteger(cantidadJugadores) || cantidadJugadores < 2 || cantidadJugadores > 6) {
            throw new Error('El reparto admite entre 2 y 6 jugadores');
        }

        const mezcladas = mezclar(cartas, cryptoExterno);
        const mazos = Array.from({ length: cantidadJugadores }, () => []);
        mezcladas.forEach((carta, indice) => {
            mazos[indice % cantidadJugadores].push(carta);
        });
        return mazos;
    }

    function elegirTemaAleatorio(cryptoExterno) {
        return TEMAS_OBLIGATORIOS[enteroAleatorioSinSesgo(TEMAS_OBLIGATORIOS.length, cryptoExterno)];
    }

    return Object.freeze({
        LETRAS_POSIBLES,
        DISTRIBUCION_AZULES,
        DISTRIBUCION_ROJAS,
        TIPOS_ESPECIALES,
        TEMAS_OBLIGATORIOS,
        obtenerConfiguracionMazoPorDefecto,
        normalizarConfiguracionMazo,
        construirMazo,
        enteroAleatorioSinSesgo,
        mezclar,
        repartirAleatorio,
        elegirTemaAleatorio
    });
}));
