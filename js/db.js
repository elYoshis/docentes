const datosIniciales = {
    docentes: [],
    periodos: [],
    cobros: [],
    periodoActivoId: null
};

let datos = datosIniciales;
try {
    const datosGuardados = localStorage.getItem('sisCobroDB');
    if (datosGuardados) {
        const datosParseados = JSON.parse(datosGuardados);
        if (datosParseados && typeof datosParseados === 'object' && !Array.isArray(datosParseados)) {
            datos = {
                ...datosIniciales,
                ...datosParseados,
                docentes: Array.isArray(datosParseados.docentes) ? datosParseados.docentes : [],
                periodos: Array.isArray(datosParseados.periodos) ? datosParseados.periodos : [],
                cobros: Array.isArray(datosParseados.cobros) ? datosParseados.cobros : []
            };
        }
    }
} catch (error) {
    console.error('No se pudo leer sisCobroDB desde el almacenamiento local; se iniciará una base vacía.', error);
}

function normalizarBusqueda(valor = '') {
    return String(valor)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function normalizarTexto(valor = '') {
    return normalizarBusqueda(valor)
        .replace(/,/g, '')
        .toUpperCase();
}

function numeroSeguro(valor) {
    const numero = Number.parseFloat(valor);
    return Number.isFinite(numero) ? numero : 0;
}

function escaparHTML(valor = '') {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function fechaLocalISO(fecha = new Date()) {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

function urlSegura(valor) {
    if (typeof valor !== 'string' || !valor.trim()) return '';
    try {
        const url = new URL(valor, window.location.href);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
    } catch (error) {
        return '';
    }
}

function tieneHojaRuta(cobro) {
    return Boolean(cobro && (cobro.hojaRuta || urlSegura(cobro.linkRespaldo)));
}

function crearMapaDocentes() {
    return new Map(datos.docentes.map((docente) => [Number(docente.id), docente]));
}

function calcularResumenPeriodo(periodo, cobros) {
    if (!periodo) throw new Error('No se puede calcular el resumen sin un periodo.');
    if (!Array.isArray(cobros)) throw new TypeError('Los cobros del resumen deben ser una lista.');

    const cobrosAprobados = cobros.filter((cobro) => cobro.aprobado);
    const esMedicina = periodo.categoria === 'medicina';
    const totalAtrasos = cobrosAprobados.reduce((total, cobro) => total + numeroSeguro(cobro.atraso), 0);
    const totalActividades = esMedicina
        ? 0
        : cobrosAprobados.reduce((total, cobro) => total + numeroSeguro(cobro.actividad), 0);
    const metaAtraso = numeroSeguro(periodo.metaAtraso);
    const metaActividad = esMedicina ? 0 : numeroSeguro(periodo.metaActividad);
    const estadoMeta = (total, meta) => meta === 0
        ? 'Sin meta'
        : total >= meta ? '✅ ALCANZADA' : '⚠️ DÉFICIT';

    return {
        totalAtrasos,
        totalActividades,
        totalRecaudado: totalAtrasos + totalActividades,
        metaAtraso,
        metaActividad,
        metaTotal: metaAtraso + metaActividad,
        estadoMetaAtraso: estadoMeta(totalAtrasos, metaAtraso),
        estadoMetaActividad: estadoMeta(totalActividades, metaActividad)
    };
}

function obtenerPeriodoActivo() {
    if (datos.periodoActivoId == null) return null;
    return datos.periodos.find((p) => Number(p.id) === Number(datos.periodoActivoId)) || null;
}

// Mantiene datos.periodoActivoId apuntando al periodo activo de la categoría en pantalla
function sincronizarPeriodoActivo() {
    const periodoActivo = datos.periodoActivo || {};
    datos.periodoActivo = {
        general: null,
        medicina: null
    };
    ['general', 'medicina'].forEach((categoria) => {
        if (periodoActivo[categoria] == null) return;
        const periodo = datos.periodos.find(
            (p) => Number(p.id) === Number(periodoActivo[categoria]) &&
                (p.categoria || 'general') === categoria
        );
        if (periodo) datos.periodoActivo[categoria] = periodo.id;
    });
    datos.periodoActivoId = datos.periodoActivo[categoriaCobroActiva] || null;
}

function periodosDeCategoria(categoria = categoriaCobroActiva) {
    return datos.periodos.filter((p) => (p.categoria || 'general') === categoria);
}

// Marca un periodo como activo en SU categoría (y cambia a esa categoría si hace falta)
function establecerPeriodoActivo(id) {
    const p = datos.periodos.find((per) => Number(per.id) === Number(id));
    if (!p) return false;
    if (Number(p.id) !== Number(datos.periodoActivoId) && !confirmarCambioNotasPendientes()) return false;
    const cat = p.categoria || 'general';
    if (!datos.periodoActivo) datos.periodoActivo = { general: null, medicina: null };
    datos.periodoActivo[cat] = p.id;
    if (cat !== categoriaCobroActiva && typeof aplicarCategoriaCobro === 'function') {
        aplicarCategoriaCobro(cat);
    }
    sincronizarPeriodoActivo();
    return true;
}

function obtenerCobrosActivos() {
    if (datos.periodoActivoId == null) return [];
    return datos.cobros.filter(
        (c) => Number(c.periodoId) === Number(datos.periodoActivoId) && (c.categoria || 'general') === categoriaCobroActiva
    );
}

function guardarDatos() {
    localStorage.setItem('sisCobroDB', JSON.stringify(datos));
}

function guardarYRefrescar(vistas = []) {
    guardarDatos();

    const vistasSolicitadas = new Set(Array.isArray(vistas) ? vistas : [vistas]);
    const pestanaActiva = document.querySelector('.tab-content.active-tab');
    const vistaActiva = pestanaActiva && {
        'tab-cobros': 'cobros',
        'tab-docentes': 'docentes',
        'tab-periodos': 'periodos',
        'tab-reporte': 'reporte'
    }[pestanaActiva.id];
    if (vistaActiva) vistasSolicitadas.add(vistaActiva);

    if (vistasSolicitadas.has('docentes') && typeof renderDocentes === 'function') renderDocentes();
    if (vistasSolicitadas.has('periodos') && typeof renderPeriodos === 'function') renderPeriodos();
    if (vistasSolicitadas.has('cobros') && typeof renderCobros === 'function') renderCobros();
    if (vistasSolicitadas.has('nav') && typeof actualizarSelectorNav === 'function') actualizarSelectorNav();
    if (vistasSolicitadas.has('reporte') && typeof renderReporteGeneral === 'function') renderReporteGeneral();
}

function showToast(mensaje, tipo = 'error') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${tipo}`;
    const icono = tipo === 'error' ? '⚠️' : '✅';
    const iconoEl = document.createElement('span');
    iconoEl.textContent = icono;
    const mensajeEl = document.createElement('span');
    mensajeEl.textContent = mensaje;
    toast.append(iconoEl, mensajeEl);
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

function showUndoToast(mensaje, undo, duracion = 5000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast undo-toast';
    const mensajeEl = document.createElement('span');
    mensajeEl.textContent = mensaje;
    const botonDeshacer = document.createElement('button');
    botonDeshacer.type = 'button';
    botonDeshacer.className = 'toast-undo-button';
    botonDeshacer.textContent = 'Deshacer';

    const timeout = setTimeout(() => toast.remove(), duracion);
    botonDeshacer.addEventListener('click', () => {
        clearTimeout(timeout);
        toast.remove();
        undo();
    }, { once: true });

    toast.append(mensajeEl, botonDeshacer);
    container.appendChild(toast);
}

function formatearFecha(f) {
    if (!f) return 'Sin periodo';
    const [year, month] = String(f).split('-');
    const meses = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const mesIndex = Number.parseInt(month, 10) - 1;
    return `${meses[mesIndex] || 'Mes'} ${year || ''}`;
}

function migrarBaseDeDatos() {
    let modificado = false;

    // Un periodo activo por categoría
    if (!datos.periodoActivo) {
        datos.periodoActivo = { general: datos.periodoActivoId || null, medicina: null };
        modificado = true;
    }

    // Los periodos antiguos pasan a ser "general"
    datos.periodos.forEach((p) => {
        if (!p.categoria) {
            p.categoria = 'general';
            modificado = true;
        }
    });

    datos.cobros.forEach((c) => {
        if (typeof c.cancelado === 'undefined') {
            c.cancelado = false;
            c.fechaCancelacion = null;
            modificado = true;
        }
        if (!c.categoria) {
            c.categoria = 'general';
            modificado = true;
        }
    });

    let contador = 0;

    // Los periodos antiguos guardaban la meta de Medicina en el periodo General.
    // Separa esa meta en su propio periodo, aunque todavía no tenga cobros.
    datos.periodos.slice().forEach((origen) => {
        if (origen.categoria !== 'general' || typeof origen.metaAtrasoMedicina === 'undefined') return;

        let destino = datos.periodos.find((p) => p.categoria === 'medicina' && p.fecha === origen.fecha);
        if (!destino) {
            destino = {
                id: Date.now() + (++contador),
                fecha: origen.fecha,
                categoria: 'medicina',
                metaAtraso: numeroSeguro(origen.metaAtrasoMedicina),
                metaActividad: 0
            };
            datos.periodos.push(destino);
            modificado = true;
        }
        if (datos.periodoActivo.general != null &&
            Number(datos.periodoActivo.general) === Number(origen.id) &&
            !datos.periodoActivo.medicina) {
            datos.periodoActivo.medicina = destino.id;
            modificado = true;
        }
    });

    // Cobros de Medicina que seguían colgados de un periodo general:
    // se crea (o reutiliza) un periodo de Medicina con la misma fecha y se les reasigna
    datos.cobros.forEach((c) => {
        if (c.categoria !== 'medicina') return;
        if (numeroSeguro(c.actividad) !== 0) {
            c.actividad = 0;
            modificado = true;
        }

        const origen = datos.periodos.find((p) => Number(p.id) === Number(c.periodoId));
        if (!origen || origen.categoria === 'medicina') return;

        let destino = datos.periodos.find((p) => p.categoria === 'medicina' && p.fecha === origen.fecha);
        if (!destino) {
            destino = {
                id: Date.now() + (++contador),
                fecha: origen.fecha,
                categoria: 'medicina',
                metaAtraso: numeroSeguro(origen.metaAtrasoMedicina),
                metaActividad: 0
            };
            datos.periodos.push(destino);
        }
        if (datos.periodoActivo.general != null &&
            Number(datos.periodoActivo.general) === Number(origen.id) &&
            !datos.periodoActivo.medicina) {
            datos.periodoActivo.medicina = destino.id;
        }
        c.periodoId = destino.id;
        modificado = true;
    });

    sincronizarPeriodoActivo();

    if (modificado) {
        guardarDatos();
    }
}

function exportarBaseDeDatos() {
    const fecha = fechaLocalISO();
    const nombreArchivo = `Respaldo_Cobros_${fecha}.json`;
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const linkElement = document.createElement('a');
    linkElement.href = url;
    linkElement.download = nombreArchivo;
    document.body.appendChild(linkElement);
    try {
        linkElement.click();
    } finally {
        linkElement.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
    }
}

function importarBaseDeDatos(input) {
    const archivo = input.files[0];
    if (!archivo) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const contenido = JSON.parse(e.target.result);
            const registrosValidos = (registros) => registros.every(
                (registro) => registro && typeof registro === 'object' && !Array.isArray(registro)
            );
            if (
                !contenido ||
                !Array.isArray(contenido.docentes) ||
                !Array.isArray(contenido.periodos) ||
                !Array.isArray(contenido.cobros) ||
                !registrosValidos(contenido.docentes) ||
                !registrosValidos(contenido.periodos) ||
                !registrosValidos(contenido.cobros)
            ) {
                alert('❌ El archivo no es un respaldo válido de este sistema.');
                return;
            }

            if (confirm('¿Estás seguro? Esto reemplazará TODOS los datos actuales con los del respaldo.')) {
                datos = contenido;
                migrarBaseDeDatos();
                guardarYRefrescar();
                alert('✅ Base de datos restaurada con éxito.');
                location.reload();
            }
        } catch (err) {
            console.error('Error al importar el respaldo:', err);
            alert('❌ Error al leer el archivo. Asegúrate de que sea el .json correcto.');
        } finally {
            input.value = '';
        }
    };
    reader.readAsText(archivo);
}