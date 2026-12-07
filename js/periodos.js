function nombreCategoria(cat) {
    return cat === 'medicina' ? '⚕️ Medicina' : '🎓 General';
}

function fechaPeriodoValida(fecha) {
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(fecha);
}

// Muestra/oculta la meta de actividades según la categoría elegida en el formulario
function alternarCamposPeriodo() {
    const elCategoria = document.getElementById('nuevoPeriodoCategoria');
    const elMetaActividad = document.getElementById('metaActividadInput');
    if (!elCategoria || !elMetaActividad) return;

    const esMedicina = elCategoria.value === 'medicina';
    elMetaActividad.style.display = esMedicina ? 'none' : '';
    if (esMedicina) {
        elMetaActividad.value = '';
    }
}

function renderPeriodos() {
    const tbody = document.getElementById('tabla-periodos-body');
    if (!tbody) return;

    // Orden: primero General, luego Medicina; dentro de cada una, por fecha
    datos.periodos.sort((a, b) => {
        const catA = a.categoria || 'general';
        const catB = b.categoria || 'general';
        if (catA !== catB) return catA === 'general' ? -1 : 1;
        return String(a.fecha || '').localeCompare(String(b.fecha || ''));
    });

    if (datos.periodos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:16px; color:#666;">No hay periodos creados.</td></tr>';
        return;
    }

    tbody.innerHTML = datos.periodos.map((p) => {
        const cat = p.categoria || 'general';
        const esActivo = !!datos.periodoActivo && datos.periodoActivo[cat] != null &&
            Number(datos.periodoActivo[cat]) === Number(p.id);
        const colorBadge = cat === 'medicina' ? '#fde8e8' : '#e0ecff';
        const metas = cat === 'medicina'
            ? `Meta Atrasos: ${p.metaAtraso || 0}`
            : `Metas: A: ${p.metaAtraso || 0} / Act: ${p.metaActividad || 0}`;

        return `
            <tr class="${esActivo ? 'periodo-activo' : ''}">
                <td>
                    <span style="font-size:0.8rem; padding:2px 8px; border-radius:10px; background:${colorBadge}; color:#1f2937;">${nombreCategoria(cat)}</span>
                    <b>${escaparHTML(formatearFecha(p.fecha))}</b><br>
                    <small>${escaparHTML(metas)}</small>
                </td>
                <td>${esActivo ? '✅ Activo' : `<button data-action="activar" data-periodo-id="${Number(p.id)}">Activar</button>`}</td>
                <td>
                    <button class="btn-edit" data-action="editar" data-periodo-id="${Number(p.id)}">Editar</button>
                    <button class="btn-delete" data-action="borrar" data-periodo-id="${Number(p.id)}">Borrar</button>
                </td>
            </tr>`;
    }).join('');
}

function crearPeriodo() {
    // 1. Capturamos los elementos
    const elFecha = document.getElementById('nuevoPeriodoFecha');
    const elCategoria = document.getElementById('nuevoPeriodoCategoria');
    const elMetaAtraso = document.getElementById('metaAtrasoInput');
    const elMetaActividad = document.getElementById('metaActividadInput');

    // 2. Validamos que existan en el HTML
    if (!elFecha || !elCategoria || !elMetaAtraso || !elMetaActividad) {
        console.error("Error: No se encontraron los IDs en el HTML");
        return;
    }

    const fecha = elFecha.value;
    const categoria = elCategoria.value === 'medicina' ? 'medicina' : 'general';
    const mAtraso = elMetaAtraso.value === '' ? 0 : Number(elMetaAtraso.value);
    const mActividad = categoria === 'medicina' || elMetaActividad.value === ''
        ? 0
        : Number(elMetaActividad.value);

    // 3. Validamos que la fecha no esté vacía
    if (!fechaPeriodoValida(fecha)) {
        showToast("Por favor, selecciona un mes y año.", "error");
        return;
    }
    if (!Number.isFinite(mAtraso) || mAtraso < 0 || !Number.isFinite(mActividad) || mActividad < 0) {
        showToast("Las metas deben ser números válidos iguales o mayores a cero.", "error");
        return;
    }

    // 4. Evitamos duplicados (misma fecha dentro de la misma categoría)
    if (datos.periodos.some(p => p.fecha === fecha && (p.categoria || 'general') === categoria)) {
        showToast(`Este periodo ya existe en ${categoria === 'medicina' ? 'Medicina' : 'General'}.`, "error");
        return;
    }

    // 5. Creamos el objeto y guardamos
    const nuevo = {
        id: Date.now(),
        fecha: fecha,
        categoria: categoria,
        metaAtraso: mAtraso,
        metaActividad: mActividad
    };

    datos.periodos.push(nuevo);

    // Si esa categoría no tenía periodo activo, este lo será
    if (!datos.periodoActivo[categoria]) {
        datos.periodoActivo[categoria] = nuevo.id;
    }
    sincronizarPeriodoActivo();

    guardarYRefrescar(['nav']);

    // Limpiamos los campos
    elFecha.value = "";
    elMetaAtraso.value = "";
    elMetaActividad.value = "";

    showToast(`Periodo de ${categoria === 'medicina' ? 'Medicina' : 'General'} creado con éxito`, "success");
}

function activarPeriodo(id) {
    establecerPeriodoActivo(id);
    guardarYRefrescar(['nav']);
}

function editarPeriodo(id) {
    const p = datos.periodos.find(per => Number(per.id) === Number(id));
    if (!p) return;
    const nuevaFecha = prompt("Editar fecha (formato YYYY-MM):", p.fecha);
    if (nuevaFecha === null) return;
    if (!fechaPeriodoValida(nuevaFecha)) {
        showToast("La fecha debe tener el formato YYYY-MM y corresponder a un mes válido.", "error");
        return;
    }

    const metaAtrasoTexto = prompt("Editar meta de atrasos (Bs):", String(numeroSeguro(p.metaAtraso)));
    if (metaAtrasoTexto === null) return;
    const metaAtraso = metaAtrasoTexto.trim() === '' ? 0 : Number(metaAtrasoTexto);
    const cat = p.categoria || 'general';
    let metaActividad = 0;
    if (cat !== 'medicina') {
        const metaActividadTexto = prompt("Editar meta de actividades (Bs):", String(numeroSeguro(p.metaActividad)));
        if (metaActividadTexto === null) return;
        metaActividad = metaActividadTexto.trim() === '' ? 0 : Number(metaActividadTexto);
    }
    if (!Number.isFinite(metaAtraso) || metaAtraso < 0 ||
        !Number.isFinite(metaActividad) || metaActividad < 0) {
        showToast("Las metas deben ser números válidos iguales o mayores a cero.", "error");
        return;
    }

    const duplicado = datos.periodos.some(
        per => Number(per.id) !== Number(id) && per.fecha === nuevaFecha && (per.categoria || 'general') === cat
    );
    if (duplicado) {
        showToast("Ya existe un periodo con esa fecha en esta categoría.", "error");
        return;
    }

    p.fecha = nuevaFecha;
    p.metaAtraso = metaAtraso;
    p.metaActividad = metaActividad;
    guardarYRefrescar(['nav']);
    showToast("Periodo actualizado con éxito", "success");
}

function borrarPeriodo(id) {
    const p = datos.periodos.find(per => Number(per.id) === Number(id));
    if (!p) return;
    const cat = p.categoria || 'general';

    if (confirm(`¿Borrar el periodo ${formatearFecha(p.fecha)} de ${cat === 'medicina' ? 'Medicina' : 'General'}? Se perderán todos los cobros asociados a este mes.`)) {
        if (Number(datos.periodoActivoId) === Number(id) && !confirmarCambioNotasPendientes()) return;
        datos.periodos = datos.periodos.filter(per => Number(per.id) !== Number(id));
        datos.cobros = datos.cobros.filter(c => Number(c.periodoId) !== Number(id));
        if (datos.periodoActivo[cat] != null &&
            Number(datos.periodoActivo[cat]) === Number(id)) {
            datos.periodoActivo[cat] = null;
        }
        sincronizarPeriodoActivo();
        guardarYRefrescar(['nav']);
    }
}

function guardarNotaGeneral() {
    if (datos.periodoActivoId == null) return;

    const periodo = datos.periodos.find(p => Number(p.id) === Number(datos.periodoActivoId));

    if (periodo && window.editorQuill) {
        // Extraemos el texto con todos los colores y formatos de Quill
        periodo.notaGeneral = window.editorQuill.root.innerHTML;

        // Guardamos en localStorage silenciosamente
        guardarDatos();
        notaDeltaGuardada = window.editorQuill.getContents();
        notaQuillDirty = false;
        actualizarEstadoNotas();

        showToast("Nota general guardada con éxito", "success");
    }

}

document.getElementById('tabla-periodos-body').addEventListener('click', (event) => {
    const boton = event.target.closest('[data-action][data-periodo-id]');
    if (!boton) return;

    const periodoId = Number(boton.dataset.periodoId);
    if (boton.dataset.action === 'activar') activarPeriodo(periodoId);
    if (boton.dataset.action === 'editar') editarPeriodo(periodoId);
    if (boton.dataset.action === 'borrar') borrarPeriodo(periodoId);
});