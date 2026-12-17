// Esqueleto inicial del Bingo: setup básico y ruleta navegable. El flujo completo se implementa en la etapa siguiente.
(function () {
    'use strict';

    if (localStorage.getItem('arcade_modo_oscuro') === 'true') {
        document.body.classList.add('dark-mode');
    }

    const packs = obtenerPacksBase();
    let packSeleccionado = packs[0];
    let ruleta = null;

    function mostrarToast(mensaje, duracion) {
        duracion = duracion || 2500;
        const container = document.getElementById('toastContainer');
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
        descripcion.textContent = pack.tipo === 'numeros' ? '1 – N' : 'A – Z';

        tarjeta.appendChild(icono);
        tarjeta.appendChild(titulo);
        tarjeta.appendChild(descripcion);
        tarjeta.addEventListener('click', () => seleccionarPack(pack));
        tarjeta.addEventListener('keydown', (evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
                evento.preventDefault();
                seleccionarPack(pack);
            }
        });
        return tarjeta;
    }

    function crearTarjetaProximamente(pack) {
        const tarjeta = document.createElement('div');
        tarjeta.className = 'tarjeta-pack deshabilitada';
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
        const grid = document.getElementById('gridPacks');
        grid.textContent = '';
        packs.forEach((pack) => grid.appendChild(crearTarjetaPack(pack)));
        obtenerPacksProximamente().forEach((pack) => grid.appendChild(crearTarjetaProximamente(pack)));
    }

    function seleccionarPack(pack) {
        packSeleccionado = pack;
        renderizarPacks();
        document.getElementById('filaCantidad').style.display = pack.cantidadAjustable ? 'flex' : 'none';
    }

    function sincronizarCantidad(origen) {
        const rango = document.getElementById('inputCantidadRango');
        const numero = document.getElementById('inputCantidadNumero');
        const min = packSeleccionado.min || 10;
        const max = packSeleccionado.max || 99;
        let valor = parseInt(origen.value, 10);
        if (isNaN(valor)) valor = packSeleccionado.cantidadDefault;
        valor = Math.max(min, Math.min(max, valor));
        rango.value = valor;
        numero.value = valor;
    }

    function iniciarVistaRuleta() {
        const cantidad = parseInt(document.getElementById('inputCantidadNumero').value, 10) || packSeleccionado.cantidadDefault;
        const items = packSeleccionado.generar(cantidad);

        document.getElementById('pantallaSetup').style.display = 'none';
        document.getElementById('pantallaJuego').style.display = 'flex';
        document.getElementById('badgePartida').style.display = 'block';
        document.getElementById('badgePartida').textContent = packSeleccionado.nombre + ' · ' + items.length + ' / ' + items.length;
        document.getElementById('textoRelleno').textContent = packSeleccionado.icono + ' ' + packSeleccionado.nombre;
        document.getElementById('contadorQuedan').textContent = items.length;

        if (!ruleta) {
            ruleta = crearRuleta(document.getElementById('canvasRuleta'));
        }
        ruleta.redimensionar();
        ruleta.dibujar(items);

        document.getElementById('btnGirar').onclick = () => {
            if (!items.length) return;
            document.getElementById('btnGirar').disabled = true;
            document.getElementById('estadoRuleta').textContent = 'Girando...';
            const indice = Math.floor(Math.random() * items.length);
            ruleta.girarHacia(indice).then(() => {
                document.getElementById('estadoRuleta').textContent = 'Salió ' + items[indice].etiqueta;
                document.getElementById('btnGirar').disabled = false;
                mostrarToast('Salió ' + items[indice].etiqueta);
            });
        };
    }

    document.addEventListener('DOMContentLoaded', () => {
        renderizarPacks();
        seleccionarPack(packSeleccionado);
        document.getElementById('inputCantidadRango').addEventListener('input', (evento) => sincronizarCantidad(evento.target));
        document.getElementById('inputCantidadNumero').addEventListener('input', (evento) => sincronizarCantidad(evento.target));
        document.getElementById('btnIrRuleta').addEventListener('click', iniciarVistaRuleta);
    });
})();
