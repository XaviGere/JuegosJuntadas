// Packs prearmados del Bingo. Se exponen como funciones globales porque el proyecto usa scripts clásicos.
(function () {
    'use strict';

    const PALETA_COLORES = ['#3498db', '#e74c3c', '#f1c40f', '#9b59b6', '#2ecc71', '#e67e22', '#1abc9c', '#e84393'];

    const DATOS_ANIMALES = [
        ['perro', 'Perro'], ['gato', 'Gato'], ['leon', 'León'], ['tigre', 'Tigre'],
        ['elefante', 'Elefante'], ['jirafa', 'Jirafa'], ['cebra', 'Cebra'], ['mono', 'Mono'],
        ['oso', 'Oso'], ['panda', 'Panda'], ['koala', 'Koala'], ['canguro', 'Canguro'],
        ['pinguino', 'Pingüino'], ['delfin', 'Delfín'], ['ballena', 'Ballena'], ['tiburon', 'Tiburón'],
        ['pulpo', 'Pulpo'], ['tortuga', 'Tortuga'], ['cocodrilo', 'Cocodrilo'], ['serpiente', 'Serpiente'],
        ['rana', 'Rana'], ['aguila', 'Águila'], ['buho', 'Búho'], ['loro', 'Loro'],
        ['flamenco', 'Flamenco'], ['pavo-real', 'Pavo real'], ['gallina', 'Gallina'], ['vaca', 'Vaca'],
        ['cerdo', 'Cerdo'], ['oveja', 'Oveja'], ['caballo', 'Caballo'], ['burro', 'Burro'],
        ['conejo', 'Conejo'], ['ardilla', 'Ardilla'], ['zorro', 'Zorro'], ['lobo', 'Lobo'],
        ['ciervo', 'Ciervo'], ['hipopotamo', 'Hipopótamo'], ['rinoceronte', 'Rinoceronte'], ['camello', 'Camello'],
        ['llama', 'Llama'], ['foca', 'Foca'], ['nutria', 'Nutria'], ['erizo', 'Erizo'],
        ['murcielago', 'Murciélago'], ['mariposa', 'Mariposa'], ['abeja', 'Abeja'], ['mariquita', 'Mariquita'],
        ['caracol', 'Caracol'], ['cangrejo', 'Cangrejo']
    ];

    const DATOS_EMOJIS = [
        ['1f600', 'Sonrisa'], ['1f602', 'Llorar de risa'], ['1f923', 'Revolcarse de risa'], ['1f60d', 'Enamorado'],
        ['1f60e', 'Lentes de sol'], ['1f914', 'Pensando'], ['1f644', 'Ojos en blanco'], ['1f62d', 'Llanto'],
        ['1f621', 'Furioso'], ['1f631', 'Grito de miedo'], ['1f634', 'Durmiendo'], ['1f92f', 'Cabeza explotando'],
        ['1f973', 'Fiesta'], ['1f976', 'Congelado'], ['1f975', 'Acalorado'], ['1f922', 'Náuseas'],
        ['1f911', 'Billete en la boca'], ['1f920', 'Vaquero'], ['1f921', 'Payaso'], ['1f47b', 'Fantasma'],
        ['1f480', 'Calavera'], ['1f47d', 'Alien'], ['1f916', 'Robot'], ['1f4a9', 'Caca'],
        ['1f648', 'Mono no ver'], ['1f525', 'Fuego'], ['2b50', 'Estrella'], ['1f308', 'Arcoíris'],
        ['26a1', 'Rayo'], ['2764', 'Corazón'], ['1f494', 'Corazón roto'], ['1f44d', 'Pulgar arriba'],
        ['1f44f', 'Aplausos'], ['1f64f', 'Manos juntas'], ['1f4aa', 'Bíceps'], ['1f440', 'Ojos'],
        ['1f451', 'Corona'], ['1f48e', 'Diamante'], ['1f680', 'Cohete'], ['1f355', 'Pizza'],
        ['1f354', 'Hamburguesa'], ['1f369', 'Dona'], ['1f34c', 'Banana'], ['1f951', 'Palta'],
        ['1f382', 'Torta'], ['1f389', 'Cotillón'], ['1f3b8', 'Guitarra'], ['26bd', 'Pelota de fútbol'],
        ['1f3c6', 'Trofeo'], ['1f4af', 'Cien']
    ];

    function crearItem(id, etiqueta, indice, extras) {
        const item = {
            id: id,
            etiqueta: etiqueta,
            color: PALETA_COLORES[indice % PALETA_COLORES.length]
        };
        if (extras) Object.assign(item, extras);
        return item;
    }

    function crearCatalogoMedia(datos, prefijoId, carpeta, extension) {
        return datos.map((entrada, indice) => crearItem(
            prefijoId + '-' + entrada[0],
            entrada[1],
            indice,
            {
                imagen: 'assets/' + carpeta + '/' + entrada[0] + '.' + extension,
                tipoMedia: 'imagen'
            }
        ));
    }

    const CATALOGO_ANIMALES = crearCatalogoMedia(DATOS_ANIMALES, 'animal', 'animales', 'jpg');
    const CATALOGO_EMOJIS = crearCatalogoMedia(DATOS_EMOJIS, 'emoji', 'emojis', 'png');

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

    function generarDesdeCatalogo(catalogo, cantidad) {
        let total = parseInt(cantidad, 10);
        if (isNaN(total)) total = catalogo.length;
        total = Math.max(1, Math.min(catalogo.length, total));
        return catalogo.slice(0, total).map((item) => Object.assign({}, item));
    }

    function generarAnimales(cantidad) {
        return generarDesdeCatalogo(CATALOGO_ANIMALES, cantidad);
    }

    function generarEmojis(cantidad) {
        return generarDesdeCatalogo(CATALOGO_EMOJIS, cantidad);
    }

    // Devuelve copias nuevas en cada llamada para evitar mutaciones accidentales del pack base.
    function obtenerPacksBase() {
        return [
            {
                id: 'numeros',
                nombre: 'Números',
                icono: '🔢',
                tipo: 'numeros',
                descripcion: '1 – N',
                min: 10,
                max: 99,
                cantidadDefault: 90,
                cantidadAjustable: true,
                seleccionable: false,
                generar: generarNumeros
            },
            {
                id: 'letras',
                nombre: 'Letras',
                icono: '🔤',
                tipo: 'letras',
                descripcion: 'A – Z',
                min: 26,
                max: 26,
                cantidadDefault: 26,
                cantidadAjustable: false,
                seleccionable: false,
                generar: generarLetras
            },
            {
                id: 'emojis',
                nombre: 'Emojis',
                icono: '😀',
                tipo: 'medios',
                descripcion: '50 emojis',
                min: 5,
                max: 50,
                cantidadDefault: 50,
                cantidadAjustable: true,
                seleccionable: true,
                generar: generarEmojis
            },
            {
                id: 'animales',
                nombre: 'Animales',
                icono: '🐶',
                tipo: 'medios',
                descripcion: '50 animales',
                min: 5,
                max: 50,
                cantidadDefault: 50,
                cantidadAjustable: true,
                seleccionable: true,
                generar: generarAnimales
            }
        ];
    }

    // Plantillas vacías para crear packs propios con archivos del usuario.
    function obtenerPlantillasPacks() {
        return [
            { id: 'memes', nombre: 'Memes', icono: '😂', descripcion: 'Fotos, videos y audios' },
            { id: 'canciones', nombre: 'Canciones', icono: '🎵', descripcion: 'Audios con portada opcional' },
            { id: 'escenas', nombre: 'Escenas', icono: '🎬', descripcion: 'Videos y momentos' },
            { id: 'nuevo', nombre: 'Crear pack', icono: '＋', descripcion: 'Cualquier mezcla de medios' }
        ];
    }

    window.obtenerPacksBase = obtenerPacksBase;
    window.obtenerPlantillasPacks = obtenerPlantillasPacks;
})();
