// Acceso a packs propios y medios binarios del Bingo en IndexedDB.
// Se expone como objeto global porque el proyecto usa scripts clásicos.
(function () {
    'use strict';

    const NOMBRE_BASE = 'arcade_bingo';
    const VERSION_BASE = 1;
    const STORE_PACKS = 'packs';
    const STORE_MEDIOS = 'medios';

    let promesaBase = null;

    function estaDisponible() {
        return typeof window !== 'undefined' && 'indexedDB' in window;
    }

    function abrirBase() {
        if (!estaDisponible()) {
            return Promise.reject(new Error('IndexedDB no está disponible en este navegador.'));
        }
        if (promesaBase) return promesaBase;

        promesaBase = new Promise((resolve, reject) => {
            const pedido = indexedDB.open(NOMBRE_BASE, VERSION_BASE);

            pedido.onupgradeneeded = function () {
                const db = pedido.result;
                if (!db.objectStoreNames.contains(STORE_PACKS)) {
                    db.createObjectStore(STORE_PACKS, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(STORE_MEDIOS)) {
                    db.createObjectStore(STORE_MEDIOS, { keyPath: 'id' });
                }
            };

            pedido.onsuccess = function () {
                const db = pedido.result;
                db.onversionchange = function () {
                    db.close();
                };
                resolve(db);
            };
            pedido.onerror = function () {
                reject(pedido.error || new Error('No se pudo abrir IndexedDB.'));
            };
            pedido.onblocked = function () {
                reject(new Error('IndexedDB está bloqueada por otra pestaña.'));
            };
        });

        // Si una apertura falla, se permite reintentar en la próxima operación.
        promesaBase.catch(() => {
            promesaBase = null;
        });
        return promesaBase;
    }

    function ejecutarEnStore(nombreStore, modo, operacion) {
        return abrirBase().then((db) => new Promise((resolve, reject) => {
            const transaccion = db.transaction(nombreStore, modo);
            const store = transaccion.objectStore(nombreStore);
            let resultado;

            transaccion.oncomplete = function () {
                resolve(resultado);
            };
            transaccion.onerror = function () {
                reject(transaccion.error || new Error('Error de IndexedDB.'));
            };
            transaccion.onabort = function () {
                reject(transaccion.error || new Error('La operación de IndexedDB fue abortada.'));
            };

            try {
                const pedido = operacion(store);
                if (pedido) {
                    pedido.onsuccess = function () {
                        resultado = pedido.result;
                    };
                    pedido.onerror = function () {
                        // El error también llega por la transacción; aquí solo se evita perderlo.
                    };
                }
            } catch (error) {
                reject(error);
            }
        }));
    }

    function generarId(prefijo) {
        const aleatorio = Math.random().toString(36).slice(2, 10);
        return prefijo + '_' + Date.now().toString(36) + '_' + aleatorio;
    }

    function listarPacks() {
        return ejecutarEnStore(STORE_PACKS, 'readonly', (store) => store.getAll()).then((packs) => {
            return Array.isArray(packs) ? packs : [];
        });
    }

    function obtenerPack(id) {
        return ejecutarEnStore(STORE_PACKS, 'readonly', (store) => store.get(id));
    }

    function guardarPack(pack) {
        return ejecutarEnStore(STORE_PACKS, 'readwrite', (store) => store.put(pack)).then(() => pack.id);
    }

    function idsMediosDePack(pack) {
        const ids = [];
        if (!pack || !Array.isArray(pack.items)) return ids;
        pack.items.forEach((item) => {
            if (item && item.miniatura) ids.push(item.miniatura);
            if (item && item.media) ids.push(item.media);
        });
        return ids.filter((id, indice) => ids.indexOf(id) === indice);
    }

    function borrarPack(id) {
        return obtenerPack(id).then((pack) => {
            const idsMedios = idsMediosDePack(pack);
            return ejecutarEnStore(STORE_PACKS, 'readwrite', (store) => store.delete(id)).then(() => {
                return Promise.all(idsMedios.map((idMedio) => borrarMedio(idMedio).catch(() => null)));
            });
        });
    }

    function guardarMedio(blob) {
        const id = generarId('medio');
        const registro = {
            id: id,
            blob: blob,
            tipo: blob && blob.type ? blob.type : 'application/octet-stream',
            tamano: blob && typeof blob.size === 'number' ? blob.size : 0,
            creado: new Date().toISOString()
        };
        return ejecutarEnStore(STORE_MEDIOS, 'readwrite', (store) => store.put(registro)).then(() => id);
    }

    function obtenerMedio(id) {
        return ejecutarEnStore(STORE_MEDIOS, 'readonly', (store) => store.get(id)).then((registro) => {
            return registro ? registro.blob : null;
        });
    }

    function borrarMedio(id) {
        return ejecutarEnStore(STORE_MEDIOS, 'readwrite', (store) => store.delete(id));
    }

    window.packsDB = {
        estaDisponible: estaDisponible,
        listarPacks: listarPacks,
        obtenerPack: obtenerPack,
        guardarPack: guardarPack,
        borrarPack: borrarPack,
        guardarMedio: guardarMedio,
        obtenerMedio: obtenerMedio,
        borrarMedio: borrarMedio
    };
})();
