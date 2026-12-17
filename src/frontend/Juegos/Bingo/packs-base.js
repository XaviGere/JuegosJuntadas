// Packs prearmados del Bingo. Se exponen como funciones globales porque el proyecto usa scripts clásicos.
(function () {
    'use strict';

    const PALETA_COLORES = ['#3498db', '#e74c3c', '#f1c40f', '#9b59b6', '#2ecc71', '#e67e22', '#1abc9c', '#e84393'];

    function crearItem(id, etiqueta, indice) {
        return {
            id: id,
            etiqueta: etiqueta,
            color: PALETA_COLORES[indice % PALETA_COLORES.length]
        };
    }

    function generarNumeros(cantidad) {
        const total = Math.max(1, parseInt(cantidad, 10) || 90);
        const items = [];
        for (let i = 1; i <= total; i++) {
            items.push(crearItem('numero-' + i, String(i), i - 1));
        }
        return items;
    }

    function generarLetras() {
        const items = [];
        for (let codigo = 65; codigo <= 90; codigo++) {
            const letra = String.fromCharCode(codigo);
            items.push(crearItem('letra-' + letra, letra, codigo - 65));
        }
        return items;
    }

    // Devuelve copias nuevas en cada llamada para evitar mutaciones accidentales del pack base.
    function obtenerPacksBase() {
        return [
            {
                id: 'numeros',
                nombre: 'Números',
                icono: '🔢',
                tipo: 'numeros',
                min: 10,
                max: 99,
                cantidadDefault: 90,
                cantidadAjustable: true,
                generar: generarNumeros
            },
            {
                id: 'letras',
                nombre: 'Letras',
                icono: '🔤',
                tipo: 'letras',
                min: 26,
                max: 26,
                cantidadDefault: 26,
                cantidadAjustable: false,
                generar: generarLetras
            }
        ];
    }

    // Tarjetas informativas de packs que todavía no están implementados.
    function obtenerPacksProximamente() {
        return [
            { id: 'emojis', nombre: 'Emojis', icono: '😀', descripcion: 'Próximamente' },
            { id: 'animales', nombre: 'Animales', icono: '🐶', descripcion: 'Próximamente' },
            { id: 'memes', nombre: 'Memes', icono: '😂', descripcion: 'Próximamente' },
            { id: 'canciones', nombre: 'Canciones', icono: '🎵', descripcion: 'Próximamente' }
        ];
    }

    window.obtenerPacksBase = obtenerPacksBase;
    window.obtenerPacksProximamente = obtenerPacksProximamente;
})();
