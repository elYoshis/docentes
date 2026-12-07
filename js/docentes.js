// Variables para controlar el estado del orden
let sortDocentesConfig = { columna: 'paterno', asc: true };

function filtrarTabla(inputId, tableBodyId) {
    const input = document.getElementById(inputId);
    const filter = normalizarBusqueda(input.value);
    const tbody = document.getElementById(tableBodyId);
    const rows = tbody.getElementsByTagName("tr");

    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        // Si la fila es la de "No hay registros", la saltamos
        if (row.cells.length === 1) continue;

        const textoFila = normalizarBusqueda(row.textContent);

        // Si el texto buscado está en cualquier parte de la fila, se muestra
        if (textoFila.indexOf(filter) > -1) {
            row.style.display = "";
        } else {
            row.style.display = "none";
        }
    }
}
function renderDocentes() {
    const tbody = document.getElementById('tabla-docentes-body');
    if (!tbody) return;

    const docentesOrdenados = [...datos.docentes].sort((a, b) => {
        const valorA = normalizarTexto(a[sortDocentesConfig.columna] || '');
        const valorB = normalizarTexto(b[sortDocentesConfig.columna] || '');
        const diferencia = valorA.localeCompare(valorB);
        if (diferencia !== 0) return sortDocentesConfig.asc ? diferencia : -diferencia;

        for (const columna of ['paterno', 'materno', 'nombre']) {
            if (columna === sortDocentesConfig.columna) continue;
            const desempate = normalizarTexto(a[columna] || '')
                .localeCompare(normalizarTexto(b[columna] || ''));
            if (desempate !== 0) return desempate;
        }
        return 0;
    });

    tbody.innerHTML = docentesOrdenados.map((doc, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${escaparHTML(normalizarTexto(doc.paterno))}</td>
            <td>${escaparHTML(normalizarTexto(doc.materno || ''))}</td>
            <td>${escaparHTML(normalizarTexto(doc.nombre))}</td>
            <td>
                <button class="btn-primary" style="background-color: #3b82f6; padding: 5px 10px; margin-right: 5px;" data-action="historial" data-docente-id="${Number(doc.id)}">👁️ Historial</button>
                <button class="btn-edit" data-action="editar" data-docente-id="${Number(doc.id)}">✏️ Editar</button>
                <button class="btn-delete" data-action="borrar" data-docente-id="${Number(doc.id)}">🗑️</button>
            </td>
        </tr>
    `).join('');
    filtrarTabla('searchDocente', 'tabla-docentes-body');
}

function agregarDocente(event) {
    if (event) event.preventDefault();

    const nom = document.getElementById('docNombre').value.trim();
    const pat = document.getElementById('docPaterno').value.trim();
    const mat = document.getElementById('docMaterno').value.trim();

    if (!nom || !pat) {
        showToast('Nombre y Apellido Paterno son obligatorios', 'error');
        return;
    }

    const nuevoNombreCompleto = normalizarTexto(obtenerNombreCompleto({
        paterno: pat,
        materno: mat,
        nombre: nom
    }));
    const existe = datos.docentes.some((d) => normalizarTexto(obtenerNombreCompleto(d)) === nuevoNombreCompleto);

    if (existe) {
        showToast(`El docente "${nom} ${pat}" ya está registrado`, 'error');
        document.getElementById('docPaterno').focus();
        return;
    }

    datos.docentes.push({
        id: Date.now(),
        nombre: nom,
        paterno: pat,
        materno: mat
    });

    guardarYRefrescar();
    showToast('Docente registrado con éxito', 'success');

    document.getElementById('docNombre').value = '';
    document.getElementById('docPaterno').value = '';
    document.getElementById('docMaterno').value = '';
    document.getElementById('docNombre').focus();
}

function obtenerNombreCompleto(doc) {
    if (!doc) return "Docente no encontrado";
    return [doc.paterno, doc.materno, doc.nombre]
        .filter((parte) => parte != null && String(parte).trim())
        .map((parte) => String(parte).trim())
        .join(' ')
        .toUpperCase();
}

// 1. ABRIR: Carga los datos del docente en los inputs
function abrirModalEditar(id) {
    const docente = datos.docentes.find((d) => Number(d.id) === Number(id));
    if (!docente) return;

    document.getElementById('edit-index').value = docente.id;
    document.getElementById('input-nombre').value = docente.nombre.toUpperCase();
    document.getElementById('input-paterno').value = docente.paterno.toUpperCase();
    document.getElementById('input-materno').value = (docente.materno || '').toUpperCase();
    document.getElementById('modal-editar').style.display = 'flex';
}

// 2. CERRAR: Limpia y esconde
function cerrarModalEditar() {
    document.getElementById('modal-editar').style.display = 'none';
}

// 3. GUARDAR: Toma los nuevos datos y actualiza
function guardarEdicion(event) {
    if (event) event.preventDefault();
    const docenteId = Number(document.getElementById('edit-index').value);
    const nNom = document.getElementById('input-nombre').value.trim();
    const nPat = document.getElementById('input-paterno').value.trim();
    const nMat = document.getElementById('input-materno').value.trim();

    if (!nNom || !nPat) {
        showToast('El nombre y el apellido paterno son obligatorios.', 'error');
        return;
    }

    const docente = datos.docentes.find((d) => Number(d.id) === Number(docenteId));
    if (!docente) return;

    const nombreCompleto = normalizarTexto(obtenerNombreCompleto({
        paterno: nPat,
        materno: nMat,
        nombre: nNom
    }));
    const duplicado = datos.docentes.some((d) =>
        Number(d.id) !== docenteId &&
        normalizarTexto(obtenerNombreCompleto(d)) === nombreCompleto
    );
    if (duplicado) {
        showToast(`El docente "${nNom} ${nPat}" ya está registrado`, 'error');
        return;
    }

    docente.nombre = nNom;
    docente.paterno = nPat;
    docente.materno = nMat;

    guardarYRefrescar();
    showToast('Docente actualizado con éxito', 'success');
    cerrarModalEditar();
}

function borrarDocente(id) {
    if (confirm("¿Eliminar docente? Sus registros de cobro históricos se mantendrán.")) {
        datos.docentes = datos.docentes.filter(d => Number(d.id) !== Number(id));
        guardarYRefrescar();
    }
}

function ordenarDocentes(columna) {
    // Si clicamos en la misma columna, invertimos el sentido
    if (sortDocentesConfig.columna === columna) {
        sortDocentesConfig.asc = !sortDocentesConfig.asc;
    } else {
        // Si es una columna nueva, empezamos de forma ascendente
        sortDocentesConfig.columna = columna;
        sortDocentesConfig.asc = true;
    }

    // Actualizar iconos visuales
    actualizarIconosSort();
    
    // Volver a dibujar la tabla
    renderDocentes(); 
}

function actualizarIconosSort() {
    // Resetear todos los iconos a la flecha doble
    ['paterno', 'materno', 'nombre'].forEach(col => {
        const span = document.getElementById(`sort-${col}`);
        if (span) {
            span.innerText = "↕";
            span.style.color = "";
        }
    });

    // Poner la flecha correcta en la columna activa
    const activo = document.getElementById(`sort-${sortDocentesConfig.columna}`);
    if (activo) {
        activo.innerText = sortDocentesConfig.asc ? "↑" : "↓";
        activo.style.color = "#2563eb"; // Color azul para resaltar
    }
}

function abrirModalHistorial(docenteId) {
    const docente = datos.docentes.find(d => Number(d.id) === Number(docenteId));
    if (!docente) return;

    // 1. Mostrar el nombre del docente
    document.getElementById('historial-nombre').textContent = obtenerNombreCompleto(docente);

    // 2. Filtrar todos los cobros donde aparezca este docente
    const cobrosDocente = datos.cobros.filter(c => Number(c.docenteId) === Number(docenteId));
    
    const historial = cobrosDocente.map((c) => {
        const periodo = datos.periodos.find((p) => Number(p.id) === Number(c.periodoId));
        const categoriaPeriodo = periodo && periodo.categoria === 'medicina' ? 'Medicina' : 'General';
        const nombrePeriodo = periodo
            ? `${formatearFecha(periodo.fecha)} (${categoriaPeriodo})`
            : "Periodo Desconocido";
        const atraso = numeroSeguro(c.atraso);
        const actividad = periodo && periodo.categoria === 'medicina'
            ? 0
            : numeroSeguro(c.actividad);

        return { c, nombrePeriodo, atraso, actividad, totalMes: atraso + actividad };
    });
    const totales = historial.reduce((acumulado, { c, totalMes }) => {
        acumulado[c.cancelado ? 'pagado' : 'deuda'] += totalMes;
        return acumulado;
    }, { pagado: 0, deuda: 0 });

    const tbody = document.getElementById('historial-tabla-body');

    if (historial.length === 0) {
        tbody.innerHTML = "<tr><td colspan='4' style='text-align: center; padding: 15px; color: #666;'>Este docente no tiene registros en ningún periodo.</td></tr>";
    } else {
        tbody.innerHTML = historial.map(({ c, nombrePeriodo, atraso, actividad }) => `
                <tr>
                    <td><b>${escaparHTML(nombrePeriodo)}</b></td>
                    <td style="text-align: right;">Bs. ${atraso.toFixed(2)}</td>
                    <td style="text-align: right;">Bs. ${actividad.toFixed(2)}</td>
                    <td style="text-align: center;">
    ${c.cancelado
        ? '<span class="badge badge-success">✅ Pagado</span>'
        : '<span class="badge badge-warning">⚠️ No pagado</span>'}
</td>
                </tr>`).join('');
    }

    // 5. Actualizar los cuadros de resumen financiero
    document.getElementById('hist-total-multas').textContent = `Bs. ${(totales.pagado + totales.deuda).toFixed(2)}`;
    document.getElementById('hist-total-pagado').textContent = `Bs. ${totales.pagado.toFixed(2)}`;
    document.getElementById('hist-total-deuda').textContent = `Bs. ${totales.deuda.toFixed(2)}`;

    // 6. Abrir el modal
    document.getElementById('modal-historial').style.display = 'flex';
}

function cerrarModalHistorial() {
    document.getElementById('modal-historial').style.display = 'none';
}

document.getElementById('tabla-docentes-body').addEventListener('click', (event) => {
    const boton = event.target.closest('[data-action][data-docente-id]');
    if (!boton) return;

    const docenteId = Number(boton.dataset.docenteId);
    if (boton.dataset.action === 'historial') abrirModalHistorial(docenteId);
    if (boton.dataset.action === 'editar') abrirModalEditar(docenteId);
    if (boton.dataset.action === 'borrar') borrarDocente(docenteId);
});