// Dibujo y animación de la ruleta. No contiene reglas de juego.
(function () {
    'use strict';

    function crearRuleta(canvas) {
        const ctx = canvas.getContext('2d');
        const DOS_PI = Math.PI * 2;
        let items = [];
        let rotacion = 0;
        let anchoCss = 0;
        let altoCss = 0;
        let frameAnimacion = null;
        let cancelarAnimacionActual = null;

        function colorCss(variable, fallback) {
            const valor = getComputedStyle(document.body).getPropertyValue(variable).trim();
            return valor || fallback;
        }

        function dibujarRuletaVacia(cx, cy, radio) {
            ctx.beginPath();
            ctx.arc(cx, cy, radio, 0, DOS_PI);
            ctx.fillStyle = '#95a5a6';
            ctx.fill();
            ctx.lineWidth = Math.max(8, radio * 0.045);
            ctx.strokeStyle = '#2c3e50';
            ctx.stroke();

            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.font = 'bold ' + Math.max(16, radio * 0.09) + 'px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Vacía', cx, cy - radio * 0.35);
        }

        function dibujarActual() {
            if (!anchoCss || !altoCss) return;

            const cx = anchoCss / 2;
            const cy = altoCss / 2;
            const radio = Math.max(40, Math.min(anchoCss, altoCss) / 2 - 14);

            ctx.clearRect(0, 0, anchoCss, altoCss);

            if (items.length === 0) {
                dibujarRuletaVacia(cx, cy, radio);
            } else {
                const paso = DOS_PI / items.length;
                const anchoBorde = Math.max(1.5, radio * 0.009);

                items.forEach((item, indice) => {
                    const inicio = -Math.PI / 2 + rotacion + indice * paso;
                    const fin = inicio + paso;

                    ctx.beginPath();
                    ctx.moveTo(cx, cy);
                    ctx.arc(cx, cy, radio, inicio, fin);
                    ctx.closePath();
                    ctx.fillStyle = item.color || '#3498db';
                    ctx.fill();
                    ctx.lineWidth = anchoBorde;
                    ctx.strokeStyle = '#ffffff';
                    ctx.stroke();

                    // Etiqueta radial: termina pegada al aro, donde el segmento es más ancho.
                    const anguloMedio = inicio + paso / 2;
                    const anchoAro = Math.max(8, radio * 0.045);
                    const radioInteriorAro = radio - anchoAro;
                    const margenExterior = Math.max(3, radio * 0.012);
                    const radioTexto = radioInteriorAro - margenExterior;
                    const x = cx + Math.cos(anguloMedio) * radioTexto;
                    const y = cy + Math.sin(anguloMedio) * radioTexto;
                    const anchoCuerda = 2 * radioTexto * Math.sin(paso / 2);
                    let tamañoFuente = Math.max(7, Math.min(30, radio * 0.115, anchoCuerda * 0.9));
                    const etiqueta = String(item.etiqueta || '');

                    ctx.save();
                    ctx.translate(x, y);
                    ctx.rotate(anguloMedio);
                    ctx.textAlign = 'right';
                    ctx.textBaseline = 'middle';
                    ctx.font = '900 ' + tamañoFuente + 'px "Segoe UI", sans-serif';

                    // Reduce si la etiqueta supera el largo radial útil hasta el centro.
                    const largoRadialDisponible = Math.max(24, radioTexto - radio * 0.24);
                    while (ctx.measureText(etiqueta).width > largoRadialDisponible && tamañoFuente > 6.5) {
                        tamañoFuente -= 0.5;
                        ctx.font = '900 ' + tamañoFuente + 'px "Segoe UI", sans-serif';
                    }

                    ctx.lineWidth = Math.max(2, tamañoFuente / 5);
                    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
                    ctx.fillStyle = '#ffffff';
                    ctx.strokeText(etiqueta, 0, 0);
                    ctx.fillText(etiqueta, 0, 0);
                    ctx.restore();
                });

                // Aro exterior oscuro.
                ctx.beginPath();
                ctx.arc(cx, cy, radio - Math.max(8, radio * 0.045) / 2, 0, DOS_PI);
                ctx.lineWidth = Math.max(8, radio * 0.045);
                ctx.strokeStyle = '#2c3e50';
                ctx.stroke();
            }

            // Círculo central de respaldo; el emoji visible está superpuesto en HTML.
            ctx.beginPath();
            ctx.arc(cx, cy, radio * 0.19, 0, DOS_PI);
            ctx.fillStyle = colorCss('--card-bg', '#ffffff');
            ctx.fill();
            ctx.lineWidth = Math.max(4, radio * 0.025);
            ctx.strokeStyle = '#2c3e50';
            ctx.stroke();
        }

        function redimensionar() {
            const rect = canvas.getBoundingClientRect();
            const ancho = rect.width || 470;
            const alto = rect.height || ancho;
            const dpr = window.devicePixelRatio || 1;

            anchoCss = ancho;
            altoCss = alto;
            canvas.width = Math.round(ancho * dpr);
            canvas.height = Math.round(alto * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            dibujarActual();
        }

        function dibujar(nuevosItems) {
            // Redibujar con otro conjunto cancela un giro viejo para que no pise la nueva vista.
            if (cancelarAnimacionActual) cancelarAnimacionActual();
            items = Array.isArray(nuevosItems) ? nuevosItems.slice() : [];
            dibujarActual();
        }

        function easeOutCubic(t) {
            return 1 - Math.pow(1 - t, 3);
        }

        function indiceBajoPuntero() {
            if (!items.length) return -1;
            const paso = DOS_PI / items.length;
            const rotacionNormalizada = ((rotacion % DOS_PI) + DOS_PI) % DOS_PI;
            const anguloRelativo = (DOS_PI - rotacionNormalizada) % DOS_PI;
            return Math.floor(anguloRelativo / paso) % items.length;
        }

        function girarHacia(indice, opciones) {
            opciones = opciones || {};

            return new Promise((resolve) => {
                if (!items.length || indice < 0 || indice >= items.length) {
                    resolve();
                    return;
                }

                // La UI impide giros simultáneos; si igualmente ocurre, se cancela el anterior.
                if (cancelarAnimacionActual) cancelarAnimacionActual();

                const paso = DOS_PI / items.length;
                const desvio = (Math.random() * 0.56 - 0.28) * paso;
                const anguloObjetivo = -(indice + 0.5) * paso - desvio;
                const rotacionInicial = rotacion;
                let diferencia = (anguloObjetivo - rotacionInicial) % DOS_PI;
                diferencia = (diferencia + DOS_PI) % DOS_PI;

                const vueltas = 4 + Math.floor(Math.random() * 3);
                const deltaTotal = vueltas * DOS_PI + diferencia;
                const duracion = opciones.duracion || 4500;
                const instanteInicial = performance.now();
                let ultimoCruce = Math.floor(rotacionInicial / paso);

                cancelarAnimacionActual = () => {
                    if (frameAnimacion !== null) {
                        cancelAnimationFrame(frameAnimacion);
                        frameAnimacion = null;
                    }
                    cancelarAnimacionActual = null;
                    resolve(false);
                };

                function animar(ahora) {
                    const progreso = Math.min(1, (ahora - instanteInicial) / duracion);
                    rotacion = rotacionInicial + deltaTotal * easeOutCubic(progreso);
                    dibujarActual();

                    if (typeof opciones.onTick === 'function') {
                        const cruceActual = Math.floor(rotacion / paso);
                        if (cruceActual !== ultimoCruce) {
                            for (let cruce = ultimoCruce + 1; cruce <= cruceActual; cruce++) {
                                opciones.onTick();
                            }
                            ultimoCruce = cruceActual;
                        }
                    }

                    if (progreso < 1) {
                        frameAnimacion = requestAnimationFrame(animar);
                    } else {
                        rotacion = rotacionInicial + deltaTotal;
                        frameAnimacion = null;
                        cancelarAnimacionActual = null;
                        dibujarActual();
                        resolve(true);
                    }
                }

                frameAnimacion = requestAnimationFrame(animar);
            });
        }

        if ('ResizeObserver' in window) {
            const observer = new ResizeObserver(redimensionar);
            observer.observe(canvas);
        } else {
            window.addEventListener('resize', redimensionar);
        }

        redimensionar();

        return {
            dibujar: dibujar,
            girarHacia: girarHacia,
            indiceBajoPuntero: indiceBajoPuntero,
            redimensionar: redimensionar
        };
    }

    window.crearRuleta = crearRuleta;
})();
