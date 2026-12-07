let ultimaColumna = -1;
let ordenAsc = true;

function ordenarTabla(header, colIndex) {
    const table = header.closest('table');
    const tbody = table.querySelector('tbody');
    const rows = Array.from(tbody.querySelectorAll('tr'));

    // 1. Evitar ordenar si no hay datos o si se hace clic en la columna N° (colIndex 0)
    if (colIndex === 0) return;
    if (rows.length <= 1 && (!rows[0] || rows[0].cells.length <= 1)) return;

    // Configuración de dirección
    if (ultimaColumna === colIndex) {
        ordenAsc = !ordenAsc;
    } else {
        ordenAsc = true;
        ultimaColumna = colIndex;
    }

    // 2. Ordenar las filas
    const obtenerValor = (row) => {
        const cell = row.cells[colIndex];
        if (colIndex === 8) {
            const checkbox = cell.querySelector('input[type="checkbox"]');
            return checkbox && checkbox.checked ? 1 : 0;
        }

        const texto = cell.textContent.trim();
        if (colIndex === 4) {
            if (texto.includes('✅') || texto.includes('🖼️')) return 1;
            if (texto.includes('❌')) return 0;
        }
        if (texto.includes('Bs.')) {
            return numeroSeguro(texto.replace(/[^\d.-]/g, ''));
        }
        return normalizarBusqueda(texto);
    };
    rows.sort((a, b) => {
        const valA = obtenerValor(a);
        const valB = obtenerValor(b);

        if (valA < valB) return ordenAsc ? -1 : 1;
        if (valA > valB) return ordenAsc ? 1 : -1;
        return 0;
    });

    // 3. Reinsertar y RE-NUMERAR
    tbody.innerHTML = "";
    rows.forEach((row, index) => {
        // ACTUALIZACIÓN CLAVE: Reescribimos el contenido de la primera celda (columna N°)
        row.cells[0].textContent = index + 1;
        tbody.appendChild(row);
    });

    // 4. Actualizar indicadores visuales (flechas)
    const headers = table.querySelectorAll('th');
    headers.forEach(h => {
        const icon = h.querySelector('.sort-icon');
        if (icon) icon.textContent = '↕';
    });
    const activeIcon = header.closest('th').querySelector('.sort-icon');
    if (activeIcon) activeIcon.textContent = ordenAsc ? '↑' : '↓';
}

let categoriaCobroActiva = 'general';
let periodoNotasCargadoId = null;
let notaQuillDirty = false;
let notaDeltaGuardada = null;

function confirmarCambioNotasPendientes() {
  if (!notaQuillDirty) return true;
  if (!confirm("Hay cambios en las notas generales que no se han guardado. ¿Descartarlos y continuar?")) {
    return false;
  }
  notaQuillDirty = false;
  if (window.editorQuill) notaDeltaGuardada = window.editorQuill.getContents();
  actualizarEstadoNotas();
  return true;
}

function actualizarEstadoNotas() {
  if (!window.editorQuill) return;

  notaQuillDirty = JSON.stringify(window.editorQuill.getContents()) !== JSON.stringify(notaDeltaGuardada);
  const botonGuardar = document.getElementById("btn-guardar-nota");
  const estadoNota = document.getElementById("estado-nota");
  const indicador = document.getElementById("indicador-notas");
  const periodo = obtenerPeriodoActivo();
  const notaGuardada = periodo && (periodo.notaGeneral || periodo.notas || "");
  const tieneNotaGuardada = Boolean(String(notaGuardada || "").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim());
  const tieneNotaEnEditor = window.editorQuill.getText().trim().length > 0;

  if (botonGuardar) {
    botonGuardar.classList.toggle("is-dirty", notaQuillDirty);
    botonGuardar.textContent = notaQuillDirty ? "⚠️ Guardar cambios" : "💾 Guardar nota";
  }
  if (estadoNota) estadoNota.textContent = notaQuillDirty ? "Cambios sin guardar" : "Sin cambios pendientes";
  if (indicador) {
    indicador.classList.toggle("has-notes", tieneNotaGuardada || tieneNotaEnEditor);
    indicador.setAttribute("aria-hidden", String(!tieneNotaGuardada && !tieneNotaEnEditor));
  }
}

// Cambia la categoría en pantalla (sin refrescar)
function aplicarCategoriaCobro(categoria) {
    if (categoria !== categoriaCobroActiva && !confirmarCambioNotasPendientes()) return false;
    categoriaCobroActiva = categoria;
    sincronizarPeriodoActivo();

    // Cambiar estilos de los botones
    document.getElementById('btn-tab-general').classList.toggle('active', categoria === 'general');
    document.getElementById('btn-tab-medicina').classList.toggle('active', categoria === 'medicina');

    // Ocultar/Mostrar la cabecera de Actividad en la tabla
    const thAct = document.getElementById('th-actividad');
    if (thAct) thAct.style.display = (categoria === 'medicina') ? 'none' : '';
    const totalAct = document.getElementById('total-visible-actividad');
    if (totalAct) totalAct.style.display = (categoria === 'medicina') ? 'none' : '';
    return true;
}

// Al cambiar de pestaña General/Medicina cambia también el periodo activo, el selector y el reporte
function cambiarCategoriaCobro(categoria) {
    if (!aplicarCategoriaCobro(categoria)) return;
    guardarYRefrescar(['nav']);
}
function renderCobros() {
  const tbody = document.getElementById("tabla-cobros-body");
  const container = document.getElementById("tabla-container");
  const alerta = document.getElementById("alerta-sin-periodo");
  ultimaColumna = -1;
  ordenAsc = true;
  document.querySelectorAll("#table-cobro .sort-icon").forEach((icon) => {
    icon.textContent = "↕";
  });

  // 1. Verificar si hay un periodo seleccionado
  const periodoAct = obtenerPeriodoActivo();

  if (!periodoAct) {
    periodoNotasCargadoId = null;
    notaDeltaGuardada = window.editorQuill ? window.editorQuill.getContents() : null;
    notaQuillDirty = false;
    actualizarEstadoNotas();
    container.style.display = "none";
    alerta.textContent = categoriaCobroActiva === 'medicina'
      ? "⚠️ No hay un periodo activo de Medicina. Créalo o actívalo en la pestaña Periodos."
      : "⚠️ No hay un periodo activo General. Créalo o actívalo en la pestaña Periodos.";
    document.getElementById("dash-atraso-txt").textContent = "Bs. 0 / 0";
    document.getElementById("dash-actividad-txt").textContent = "Bs. 0 / 0";
    document.getElementById("bar-atraso").style.width = "0%";
    document.getElementById("bar-actividad").style.width = "0%";
    actualizarResumenCaja([]);
    tbody.innerHTML = "";
    actualizarTotalesYContador([]);
    alerta.style.display = "block";
    return;
  }

  // 2. Mostrar contenedor y actualizar nombre del periodo
  container.style.display = "block";
  alerta.style.display = "none";

  // 3. FILTRAR: Obtener solo los cobros que pertenecen al periodo activo
  const cobrosDelMes = obtenerCobrosActivos();

 
  // LÓGICA DEL DASHBOARD (Se calcula sumando SOLO si el checkbox está aprobado)
  const resumen = calcularResumenPeriodo(periodoAct, cobrosDelMes);
  const recAtraso = resumen.totalAtrasos;
  const recActividad = resumen.totalActividades;
  const metaAtrasoActual = resumen.metaAtraso;
  const metaActividadActual = resumen.metaActividad;
  actualizarResumenCaja(cobrosDelMes, categoriaCobroActiva);

  // Actualiza los Divs en la pantalla
  document.getElementById("dash-atraso-txt").textContent = `Bs. ${recAtraso.toFixed(2)} / ${metaAtrasoActual}`;
  
  if (categoriaCobroActiva === 'medicina') {
      document.getElementById("dash-actividad-txt").textContent = `No aplica en Medicina`;
  } else {
      document.getElementById("dash-actividad-txt").textContent = `Bs. ${recActividad.toFixed(2)} / ${metaActividadActual}`;
  }

  const porcAtraso = metaAtrasoActual > 0 ? (recAtraso / metaAtrasoActual) * 100 : (recAtraso > 0 ? 100 : 0);
  const porcActividad = metaActividadActual > 0 ? (recActividad / metaActividadActual) * 100 : (recActividad > 0 ? 100 : 0);
  // Conectar la base de datos con el nuevo editor Quill
  if (window.editorQuill && periodoNotasCargadoId !== periodoAct.id) {
    const nota = periodoAct.notaGeneral || periodoAct.notas || "";
    window.editorQuill.setContents(window.editorQuill.clipboard.convert(nota), 'silent');
    periodoNotasCargadoId = periodoAct.id;
    notaDeltaGuardada = window.editorQuill.getContents();
    notaQuillDirty = false;
  }
  actualizarEstadoNotas();

  document.getElementById("bar-atraso").style.width =
    Math.min(porcAtraso, 100) + "%";
  document.getElementById("bar-actividad").style.width =
    Math.min(porcActividad, 100) + "%";
  // --- SINCRONIZAR CHECKBOX GLOBAL ---
  const checkAll = document.getElementById("check-all-aprobado");
  if (checkAll) {
    // Se marca automáticamente solo si hay registros y TODOS están aprobados
    checkAll.checked =
      cobrosDelMes.length > 0 && cobrosDelMes.every((c) => c.aprobado === true);
  }

  // 5. RENDERIZAR TABLA (Con columnas separadas)
  if (cobrosDelMes.length === 0) {
    const colSpan = categoriaCobroActiva === 'medicina' ? 10 : 11;
    tbody.innerHTML = `<tr><td colspan="${colSpan}" style="text-align:center; color: #999; padding: 20px;">No hay registros de cobro para este mes en esta categoría.</td></tr>`;
    filtrarCobrosAvanzado();
    return;
  }

  const docentesPorId = crearMapaDocentes();
  tbody.innerHTML = cobrosDelMes.map((c, index) => {
    const doc = docentesPorId.get(Number(c.docenteId));

    const paterno = doc ? escaparHTML(normalizarTexto(doc.paterno)) : "-";
    const materno = doc ? escaparHTML(normalizarTexto(doc.materno || "")) : "-";
    const nombre = doc ? escaparHTML(normalizarTexto(doc.nombre)) : "ELIMINADO";
    const ocultarAct = categoriaCobroActiva === 'medicina' ? 'style="display:none;"' : '';
    const atraso = numeroSeguro(c.atraso);
    const valAct = categoriaCobroActiva === 'medicina' ? 0 : numeroSeguro(c.actividad);
    const total = atraso + valAct;
    const docenteId = Number(c.docenteId);

    const celdaAprobado = `
            <div style="text-align: center;">
                <input type="checkbox" style="transform: scale(1.5); cursor: pointer;" 
                       ${c.aprobado ? "checked" : ""} 
                       data-action="toggle-aprobado" data-docente-id="${docenteId}">
            </div>`;

    const hoy = fechaLocalISO();
    let celdaPago = "";

    if (c.cancelado) {
      celdaPago = `
                <div class="estado-pagado">
                    <span class="badge badge-success">✅ Pagado</span>
                    <span class="fecha-pagado-texto">${escaparHTML(c.fechaCancelacion || '')}</span>
                    <button class="btn-deshacer" data-action="deshacer-pago" data-docente-id="${docenteId}">Deshacer</button>
                </div>`;
    } else {
      celdaPago = `
                <div class="celda-pago-container">
                    <input type="date" id="fecha-pago-${c.docenteId}" value="${hoy}" class="input-fecha-pago">
                    <button class="btn-pagar" data-action="pagar" data-docente-id="${docenteId}">Pagar</button>
                </div>`;
    }
    const linkRespaldo = urlSegura(c.linkRespaldo);
    const hojaRutaEntregada = tieneHojaRuta(c);
    let celdaRuta = `<button type="button" class="btn-ruta-upload" data-action="subir-respaldo" data-docente-id="${docenteId}" title="Subir hoja de ruta">${hojaRutaEntregada ? "✅" : "❌"}</button>`;
    if (linkRespaldo) {
        celdaRuta = `<a href="${escaparHTML(linkRespaldo)}" target="_blank" rel="noopener noreferrer" title="Ver Respaldo en Drive" style="text-decoration: none; font-size: 1.2rem; cursor: pointer;">🖼️</a>`;
    }
    // Fila sin la columna final de acciones; las acciones están flotando en el nombre
    return `
            <tr data-docente-id="${docenteId}" data-estado="${c.aprobado ? "aprobado" : "pendiente"}"
                data-pago="${c.cancelado ? "pagado" : "pendiente"}"
                data-atraso="${atraso}" data-actividad="${valAct}" data-total="${total}"
                data-ruta="${hojaRutaEntregada ? "entregada" : "falta"}">
                <td>${index + 1}</td>
                <td>${paterno}</td>
                <td>${materno}</td>
                <td>
                    <div class="name-bubble-container" tabindex="0" role="group" aria-label="Acciones para ${nombre}">
                        <span>${nombre}</span>
                        <button type="button" class="btn-actions-toggle" data-action="toggle-actions"
                            data-docente-id="${docenteId}" aria-label="Mostrar acciones" aria-expanded="false">⋮</button>
                        <div class="btn-historial-bubble">
                            <button class="btn-bubble-action" data-action="historial" data-docente-id="${docenteId}" title="Ver Historial">👁️</button>
                            <button class="btn-bubble-action" data-action="borrar-cobro" data-docente-id="${docenteId}" title="Eliminar Registro">🗑️</button>
                        </div>
                    </div>
                </td>
                <td style="text-align:center">${celdaRuta}</td>
                <td class="inline-editable" data-edit-field="atraso" title="Doble clic para editar">Bs. ${atraso.toFixed(2)}</td>
                <td ${ocultarAct} class="inline-editable" data-edit-field="actividad" title="Doble clic para editar">Bs. ${valAct.toFixed(2)}</td>
                <td><b>Bs. ${total.toFixed(2)}</b></td>
                <td>${celdaAprobado}</td>
                <td>${celdaPago}</td>
                <td class="inline-editable" data-edit-field="observacion" title="Doble clic para editar"><small class="observacion-texto">${escaparHTML(c.observacion || "—")}</small></td>
            </tr>`;
  }).join('');
  filtrarCobrosAvanzado();
}

function cambiarEstadoPago(docenteId, marcarComoPagado) {
  if (!datos.periodoActivoId) {
    showToast("Selecciona un periodo activo antes de registrar pagos", "error");
    return;
  }

  const cobro = obtenerCobrosActivos().find((c) => Number(c.docenteId) === Number(docenteId));
  if (!cobro) return;

  if (marcarComoPagado) {
    const inputFecha = document.getElementById(`fecha-pago-${docenteId}`);
    if (!inputFecha || !inputFecha.value) {
      showToast("Por favor selecciona una fecha de pago válida", "error");
      return;
    }
    cobro.cancelado = true;
    cobro.fechaCancelacion = inputFecha.value;
    showToast("Pago registrado correctamente", "success");
  } else {
    cobro.cancelado = false;
    cobro.fechaCancelacion = null;
    showToast("Pago desmarcado", "success");
  }

  guardarYRefrescar();
}

function toggleAprobado(docenteId) {
  if (!datos.periodoActivoId) return;

  const cobro = obtenerCobrosActivos().find((c) => Number(c.docenteId) === Number(docenteId));

  if (cobro) {
    // 1. Cambiamos el estado de aprobado
    cobro.aprobado = !cobro.aprobado;

    // 2. Vinculamos directamente la hoja de ruta al checkbox
    // Si apruebas (true), la hoja de ruta se marca entregada. Si desmarcas (false), se quita.
    cobro.hojaRuta = cobro.aprobado;

    // 3. Guardamos y refrescamos toda la pantalla.
    // Esto hace que las fórmulas matemáticas vuelvan a sumar y actualicen los Divs del Dashboard instantáneamente.
    guardarYRefrescar();

    showToast(
      cobro.aprobado
        ? "✅ Aprobado: Hoja marcada y montos sumados"
        : "⚠️ Aprobación retirada: Montos restados",
      cobro.aprobado ? "success" : "error",
    );
  }
}

function toggleAllAprobado(event) {
  if (event) event.stopPropagation();
  if (!datos.periodoActivoId) return;

  const estadoGlobal = document.getElementById("check-all-aprobado").checked;
  // Se añade el filtro de categoría aquí:
  const cobrosDelMes = obtenerCobrosActivos();
  if (cobrosDelMes.length === 0) return;
  // Aplicamos el nuevo estado a todos
  cobrosDelMes.forEach((c) => {
    c.aprobado = estadoGlobal;
    c.hojaRuta = estadoGlobal; // Sincronizamos la hoja de ruta
  });

  // Refrescamos la pantalla para actualizar totales y colores
  guardarYRefrescar();

  showToast(
    estadoGlobal
      ? "✅ Todos los registros fueron aprobados"
      : "⚠️ Se retiró la aprobación general",
    estadoGlobal ? "success" : "error",
  );
}

function abrirModalCobro() {
  if (!datos.periodoActivoId) {
    showToast("Selecciona o crea un periodo activo antes de registrar cobros", "error");
    return;
  }

  limpiarSeleccionArchivo();
  const select = document.getElementById("select-docente-cobro");
  select.disabled = false;
  document.getElementById("contenedor-actividad").style.display = categoriaCobroActiva === 'medicina' ? 'none' : 'block';

  const docentesEnPeriodo = new Set(
    obtenerCobrosActivos().map((cobro) => Number(cobro.docenteId))
  );
  const docentesOrdenados = [...datos.docentes].sort((a, b) =>
    a.paterno.localeCompare(b.paterno),
  );
  const docentesDisponibles = docentesOrdenados.filter(
    (docente) => !docentesEnPeriodo.has(Number(docente.id))
  );
  if (docentesDisponibles.length === 0) {
    showToast("Todos los docentes ya están registrados en este periodo", "error");
    return;
  }

  select.innerHTML = '<option value="">Seleccione Docente...</option>' + docentesDisponibles.map((d) =>
    `<option value="${Number(d.id)}">${escaparHTML(obtenerNombreCompleto(d))}</option>`
  ).join('');

  select.value = "";
  document.getElementById("check-hoja-ruta").checked = false;
  document.getElementById("input-atraso").value = 0;
  document.getElementById("input-actividad").value = 0;
  document.getElementById("modal-titulo").textContent = "Nuevo Registro de Cobro";
  document.getElementById("input-observacion").value = "";

  document.getElementById("modal-cobro").style.display = "flex";
}

function cerrarModal() {
  document.getElementById("modal-cobro").style.display = "none";
}

async function guardarCobro(e) {
  e.preventDefault();
  if (!datos.periodoActivoId) {
    showToast("Selecciona o crea un periodo activo antes de registrar cobros", "error");
    return;
  }

  const dId = Number(document.getElementById("select-docente-cobro").value);
  if (!Number.isInteger(dId) || dId <= 0) {
    showToast("Selecciona un docente para registrar el cobro", "error");
    return;
  }
  if (obtenerCobrosActivos().some((cobro) => Number(cobro.docenteId) === dId)) {
    showToast("Este docente ya tiene un registro en el periodo activo", "error");
    return;
  }

  const atrasoInput = document.getElementById("input-atraso").value;
  const actividadInput = document.getElementById("input-actividad").value;
  const atraso = atrasoInput === '' ? 0 : Number(atrasoInput);
  const actividad = categoriaCobroActiva === 'medicina' || actividadInput === ''
    ? 0
    : Number(actividadInput);
  if (!Number.isFinite(atraso) || atraso < 0 || !Number.isFinite(actividad) || actividad < 0) {
    showToast("Las multas deben ser montos válidos iguales o mayores a cero", "error");
    return;
  }

  // --- LÓGICA DE SUBIDA A DRIVE Y CARPETAS ---
  const btnGuardar = e.target.querySelector('button[type="submit"]');
  const fileInput = document.getElementById("input-archivo-ruta");
  let linkRespaldo = null;

  // Obtenemos los datos del docente para armar el nombre de su carpeta
  const docente = datos.docentes.find((d) => Number(d.id) === dId);
  // Ejemplo: "CORTEZ JOSE"
  const nombreCarpetaDocente = docente ? `${docente.paterno} ${docente.nombre}`.toUpperCase() : "DESCONOCIDO";

  // Si el usuario seleccionó un archivo, bloqueamos el botón y lo subimos
  if (fileInput && fileInput.files.length > 0) {
      if (btnGuardar) {
          btnGuardar.innerText = "Subiendo y organizando... ⏳";
          btnGuardar.disabled = true;
      }
      try {
          const periodo = obtenerPeriodoActivo();
          if (!periodo) throw new Error("No se encontró el periodo activo para el respaldo.");
          linkRespaldo = await subirArchivoADrive(
            fileInput.files[0],
            nombreCarpetaDocente,
            periodo,
            categoriaCobroActiva,
          );
      } catch (error) {
          console.error("Error al subir el respaldo:", error);
          showToast("No se pudo subir el respaldo. El cobro no se guardó.", "error");
          return;
      } finally {
          if (btnGuardar) {
              btnGuardar.innerText = "Guardar";
              btnGuardar.disabled = false;
          }
      }
  }
  // --------------------------------

  const datosCobro = {
    hojaRuta: document.getElementById("check-hoja-ruta").checked,
    atraso,
    actividad,
    observacion: document.getElementById("input-observacion").value.trim(),
  };

  datos.cobros.push({
    periodoId: datos.periodoActivoId,
    categoria: categoriaCobroActiva,
    docenteId: dId,
    ...datosCobro,
    aprobado: false,
    cancelado: false,
    fechaCancelacion: null,
    linkRespaldo,
  });
  
  guardarYRefrescar();
  cerrarModal();
}

function limpiarSeleccionArchivo() {
    document.getElementById("input-archivo-ruta").value = "";
    const texto = document.getElementById("nombre-archivo-txt");
    texto.textContent = "Sin archivo";
    texto.style.color = "#64748b";
    texto.style.fontWeight = "normal";
}

function borrarCobro(docenteId) {
  const cobrosDelDocente = obtenerCobrosActivos().filter(
    (c) => Number(c.docenteId) === Number(docenteId)
  );
  if (cobrosDelDocente.length === 0) return;
  const eliminados = cobrosDelDocente.map((cobro) => ({
    indice: datos.cobros.indexOf(cobro),
    cobro
  }));
  datos.cobros = datos.cobros.filter((c) => !cobrosDelDocente.includes(c));
  guardarYRefrescar();
  showUndoToast("Registro eliminado", () => {
    eliminados
      .sort((a, b) => a.indice - b.indice)
      .forEach(({ indice, cobro }) => {
        if (datos.cobros.includes(cobro)) return;
        datos.cobros.splice(Math.min(indice, datos.cobros.length), 0, cobro);
      });
    guardarYRefrescar();
  });
}

function crearCobroVacio(periodoId, docenteId, categoria) {
  return {
    periodoId,
    categoria,
    docenteId,
    hojaRuta: false,
    atraso: 0,
    actividad: 0,
    aprobado: false,
    observacion: "",
    cancelado: false,
    fechaCancelacion: null,
    linkRespaldo: null,
  };
}

function copiarDocentesPeriodoAnterior() {
  const periodoActual = obtenerPeriodoActivo();
  if (!periodoActual) {
    showToast("Selecciona un periodo activo antes de copiar docentes", "error");
    return;
  }

  const categoria = periodoActual.categoria || "general";
  const periodoAnterior = datos.periodos
    .filter((periodo) =>
      (periodo.categoria || "general") === categoria &&
      String(periodo.fecha) < String(periodoActual.fecha)
    )
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];

  if (!periodoAnterior) {
    showToast("No existe un periodo anterior de esta categoría", "error");
    return;
  }

  const idsDocentesActuales = new Set(datos.docentes.map((docente) => Number(docente.id)));
  const idsYaRegistrados = new Set(
    obtenerCobrosActivos().map((cobro) => Number(cobro.docenteId))
  );
  const idsPeriodoAnterior = new Set(
    datos.cobros
      .filter((cobro) =>
        Number(cobro.periodoId) === Number(periodoAnterior.id) &&
        (cobro.categoria || "general") === categoria
      )
      .map((cobro) => Number(cobro.docenteId))
  );
  const nuevosIds = [...idsPeriodoAnterior].filter(
    (id) => idsDocentesActuales.has(id) && !idsYaRegistrados.has(id)
  );

  if (nuevosIds.length === 0) {
    showToast("No hay docentes nuevos para copiar de ese periodo", "error");
    return;
  }

  nuevosIds.forEach((docenteId) => {
    datos.cobros.push(crearCobroVacio(datos.periodoActivoId, docenteId, categoria));
  });
  guardarYRefrescar();
  showToast(
    `Se copiaron ${nuevosIds.length} docentes de ${formatearFecha(periodoAnterior.fecha)} con montos en cero`,
    "success"
  );
}

function abrirModalSeleccionMasiva() {
  if (!datos.periodoActivoId) {
    showToast("⚠️ Selecciona un periodo activo primero", "error");
    return;
  }

  const contenedor = document.getElementById("lista-checkbox-docentes");
  contenedor.innerHTML = "";
  document.getElementById("buscar-docente-modal").value = "";
  const checkboxMaestro = document.getElementById("check-all-docentes-visible");
  checkboxMaestro.checked = false;
  checkboxMaestro.indeterminate = false;

  // Ordenamos alfabéticamente
  const docentesOrdenados = [...datos.docentes].sort((a, b) =>
    a.paterno.localeCompare(b.paterno),
  );
  const cobrosDelMes = obtenerCobrosActivos();
  const docentesDisponibles = docentesOrdenados.filter((doc) =>
    !cobrosDelMes.some((c) => Number(c.docenteId) === Number(doc.id))
  );

  if (docentesDisponibles.length === 0) {
    showToast(
      "ℹ️ Todos los docentes ya están registrados en esta planilla",
      "error",
    );
    return;
  }

  contenedor.innerHTML = docentesDisponibles.map((doc) => `
                <label class="docente-masivo-option">
                    <input type="checkbox" class="check-docente-masivo" value="${Number(doc.id)}" style="width: auto; margin: 0;">
                    ${escaparHTML(obtenerNombreCompleto(doc))}
                </label>
            `).join('');
  actualizarCheckboxMaestroSeleccion();

  document.getElementById("modal-seleccion-docentes").style.display = "flex";
}

function cerrarModalSeleccion() {
  document.getElementById("modal-seleccion-docentes").style.display = "none";
}

function guardarDocentesSeleccionados() {
  if (!datos.periodoActivoId) {
    showToast("Selecciona un periodo activo antes de cargar docentes", "error");
    return;
  }

  // Capturamos todos los checkboxes que el usuario haya marcado
  const checkboxes = document.querySelectorAll(".check-docente-masivo:checked");
  const idsYaRegistrados = new Set(
    obtenerCobrosActivos().map((cobro) => Number(cobro.docenteId))
  );
  let agregados = 0;

  checkboxes.forEach((chk) => {
    const docId = Number(chk.value);
    if (!Number.isInteger(docId) || docId <= 0 || idsYaRegistrados.has(docId)) return;
    datos.cobros.push(crearCobroVacio(datos.periodoActivoId, docId, categoriaCobroActiva));
    idsYaRegistrados.add(docId);
    agregados++;
  });

  if (agregados > 0) {
    showToast(`✅ Se agregaron ${agregados} docentes a la planilla`, "success");
    guardarYRefrescar();
    cerrarModalSeleccion();
  } else {
    showToast("⚠️ Debes seleccionar al menos un docente", "error");
  }
}

// Buscador en vivo dentro del modal
function filtrarListaDocentesModal() {
  const filtro = normalizarBusqueda(document.getElementById("buscar-docente-modal").value);
  const labels = document
    .getElementById("lista-checkbox-docentes")
    .getElementsByTagName("label");

  for (let i = 0; i < labels.length; i++) {
    const texto = normalizarBusqueda(labels[i].textContent);
    if (texto.includes(filtro)) {
      labels[i].style.display = "flex";
    } else {
      labels[i].style.display = "none";
    }
  }
  actualizarCheckboxMaestroSeleccion();
}

function toggleSeleccionDocentesVisibles(checkboxMaestro) {
  const labels = document.querySelectorAll("#lista-checkbox-docentes .docente-masivo-option");
  labels.forEach((label) => {
    if (label.style.display === "none") return;
    const checkbox = label.querySelector(".check-docente-masivo");
    if (checkbox) checkbox.checked = checkboxMaestro.checked;
  });
  actualizarCheckboxMaestroSeleccion();
}

function actualizarCheckboxMaestroSeleccion() {
  const checkboxMaestro = document.getElementById("check-all-docentes-visible");
  const labelsVisibles = [...document.querySelectorAll("#lista-checkbox-docentes .docente-masivo-option")]
    .filter((label) => label.style.display !== "none");
  const seleccionados = labelsVisibles.filter((label) => {
    const checkbox = label.querySelector(".check-docente-masivo");
    return checkbox && checkbox.checked;
  }).length;

  checkboxMaestro.disabled = labelsVisibles.length === 0;
  checkboxMaestro.checked = labelsVisibles.length > 0 && seleccionados === labelsVisibles.length;
  checkboxMaestro.indeterminate = seleccionados > 0 && seleccionados < labelsVisibles.length;
}

function filtrarCobrosAvanzado() {
  // Obtenemos los valores de los tres campos
  const textoFiltro = document
    .getElementById("search-cobro")
    .value;
  const filtroNormalizado = normalizarBusqueda(textoFiltro);
  const estadoFiltro = document.getElementById("filtro-estado").value;
  const rutaFiltro = document.getElementById("filtro-ruta").value;
  const pagoFiltro = document.getElementById("filtro-pago").value;

  const tbody = document.getElementById("tabla-cobros-body");
  const rows = tbody.getElementsByTagName("tr");

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.cells.length === 1) continue; // Ignora la fila de "No hay registros"

    // Sacamos el texto y los atributos de la fila
    const textoFila = normalizarBusqueda(row.textContent);
    const estadoFila = row.getAttribute("data-estado");
    const rutaFila = row.getAttribute("data-ruta");
    const pagoFila = row.getAttribute("data-pago");

    // Verificamos si la fila cumple con las 3 condiciones al mismo tiempo
    const cumpleTexto = textoFila.includes(filtroNormalizado);
    const cumpleEstado = estadoFiltro === "" || estadoFila === estadoFiltro;
    const cumpleRuta = rutaFiltro === "" || rutaFila === rutaFiltro;
    const cumplePago = pagoFiltro === "" || pagoFila === pagoFiltro;

    // Si cumple todo, se muestra; si no, se oculta
    if (cumpleTexto && cumpleEstado && cumpleRuta && cumplePago) {
      row.style.display = "";
    } else {
      row.style.display = "none";
    }
  }
  actualizarTotalesYContador(
    [...rows].filter((row) => row.cells.length > 1 && row.style.display !== "none"),
    [...rows].filter((row) => row.cells.length > 1).length
  );
}

function actualizarResumenCaja(cobros, categoria = categoriaCobroActiva) {
  const montoCobro = (cobro) =>
    numeroSeguro(cobro.atraso) +
    (categoria === "medicina" ? 0 : numeroSeguro(cobro.actividad));
  const totalPagado = cobros
    .filter((cobro) => cobro.cancelado)
    .reduce((total, cobro) => total + montoCobro(cobro), 0);
  const totalPendiente = cobros
    .filter((cobro) => !cobro.cancelado)
    .reduce((total, cobro) => total + montoCobro(cobro), 0);
  const cantidadPagada = cobros.filter((cobro) => cobro.cancelado).length;

  document.getElementById("dash-caja-txt").textContent =
    `Bs. ${totalPagado.toFixed(2)} pagados / Bs. ${totalPendiente.toFixed(2)} pendientes`;
  document.getElementById("dash-caja-conteo").textContent =
    `${cantidadPagada} / ${cobros.length} docentes pagados`;
}

function actualizarTotalesYContador(filasVisibles, totalFilas = filasVisibles.length) {
  const totalAtraso = filasVisibles.reduce((total, fila) => total + numeroSeguro(fila.dataset.atraso), 0);
  const totalActividad = filasVisibles.reduce((total, fila) => total + numeroSeguro(fila.dataset.actividad), 0);
  const totalGeneral = filasVisibles.reduce((total, fila) => total + numeroSeguro(fila.dataset.total), 0);

  document.getElementById("contador-cobros").textContent =
    `Mostrando ${filasVisibles.length} de ${totalFilas} docentes`;
  document.getElementById("total-visible-atraso").textContent = `Bs. ${totalAtraso.toFixed(2)}`;
  document.getElementById("total-visible-actividad").textContent = `Bs. ${totalActividad.toFixed(2)}`;
  document.getElementById("total-visible-general").textContent = `Bs. ${totalGeneral.toFixed(2)}`;
}

function limpiarFiltrosCobros() {
  document.getElementById("search-cobro").value = "";
  document.getElementById("filtro-estado").value = "";
  document.getElementById("filtro-ruta").value = "";
  document.getElementById("filtro-pago").value = "";
  filtrarCobrosAvanzado();
}
function actualizarNombreArchivo(input) {
    const texto = document.getElementById('nombre-archivo-txt');
    if (input.files && input.files[0]) {
        texto.textContent = "✅ " + input.files[0].name;
        texto.style.color = "#059669"; // Verde éxito
        texto.style.fontWeight = "bold";
    } else {
        limpiarSeleccionArchivo();
    }
}

function comenzarEdicionInline(celda) {
  const campo = celda.dataset.editField;
  const fila = celda.closest("tr");
  if (!["atraso", "actividad", "observacion"].includes(campo) || celda.querySelector("input")) return;

  const cobro = obtenerCobrosActivos().find(
    (registro) => Number(registro.docenteId) === Number(fila.dataset.docenteId)
  );
  if (!cobro) return;

  const esObservacion = campo === "observacion";
  const input = document.createElement("input");
  input.type = esObservacion ? "text" : "number";
  input.className = "inline-edit-input";
  input.value = esObservacion ? (cobro.observacion || "") : String(numeroSeguro(cobro[campo]));
  input.dataset.docenteId = fila.dataset.docenteId;
  input.dataset.editField = campo;
  if (!esObservacion) {
    input.min = "0";
    input.step = "0.01";
    input.inputMode = "decimal";
  }

  celda.replaceChildren(input);
  input.focus();
  if (esObservacion) input.select();
}

function guardarEdicionInline(input) {
  if (input.dataset.finished === "true") return;
  input.dataset.finished = "true";
  if (input.dataset.cancelled === "true") {
    renderCobros();
    return;
  }

  const docenteId = Number(input.dataset.docenteId);
  const campo = input.dataset.editField;
  const cobro = obtenerCobrosActivos().find(
    (registro) => Number(registro.docenteId) === docenteId
  );
  if (!cobro) {
    showToast("No se encontró el cobro que intentabas editar", "error");
    renderCobros();
    return;
  }

  let valor;
  if (campo === "observacion") {
    valor = input.value.trim();
  } else {
    valor = input.value.trim() === "" ? 0 : Number(input.value);
    if (!Number.isFinite(valor) || valor < 0) {
      showToast("El monto debe ser un número válido igual o mayor a cero", "error");
      renderCobros();
      return;
    }
  }

  if (cobro[campo] === valor || (campo !== "observacion" && numeroSeguro(cobro[campo]) === valor)) {
    renderCobros();
    return;
  }

  cobro[campo] = valor;
  guardarYRefrescar();
}

function seleccionarArchivoRespaldo(docenteId) {
  const cobro = obtenerCobrosActivos().find(
    (registro) => Number(registro.docenteId) === Number(docenteId)
  );
  if (!cobro) {
    showToast("No se encontró el cobro para adjuntar el respaldo", "error");
    return;
  }

  const input = document.getElementById("input-archivo-ruta-directa");
  input.value = "";
  input.dataset.docenteId = String(Number(docenteId));
  input.dataset.periodoId = String(datos.periodoActivoId);
  input.dataset.categoria = categoriaCobroActiva;
  input.click();
}

async function subirRespaldoDirecto(input) {
  const archivo = input.files[0];
  if (!archivo) return;

  const docenteId = Number(input.dataset.docenteId);
  const periodoId = Number(input.dataset.periodoId);
  const categoria = input.dataset.categoria;
  const periodo = datos.periodos.find(
    (registro) =>
      Number(registro.id) === periodoId &&
      (registro.categoria || "general") === categoria
  );
  const cobro = datos.cobros.find(
    (registro) =>
      Number(registro.periodoId) === periodoId &&
      Number(registro.docenteId) === docenteId &&
      (registro.categoria || "general") === categoria
  );
  if (!periodo || !cobro) {
    input.value = "";
    showToast("El periodo o el cobro ya no está disponible", "error");
    return;
  }

  const docente = crearMapaDocentes().get(docenteId);
  const nombreCarpeta = docente
    ? obtenerNombreCompleto(docente)
    : `DOCENTE ELIMINADO ${docenteId}`;
  input.disabled = true;
  try {
    const linkRespaldo = await subirArchivoADrive(archivo, nombreCarpeta, periodo, categoria);
    if (!datos.cobros.includes(cobro)) {
      throw new Error("El cobro se eliminó antes de completar la subida.");
    }
    cobro.linkRespaldo = linkRespaldo;
    cobro.hojaRuta = true;
    guardarYRefrescar(["cobros"]);
    showToast("Respaldo asociado al cobro", "success");
  } catch (error) {
    console.error("No se pudo adjuntar el respaldo directo:", error);
    showToast("No se pudo subir el respaldo. El cobro no se modificó.", "error");
  } finally {
    input.value = "";
    input.disabled = false;
  }
}

const tbodyCobros = document.getElementById("tabla-cobros-body");
tbodyCobros.addEventListener("change", (event) => {
  const checkbox = event.target.closest('[data-action="toggle-aprobado"]');
  if (checkbox) toggleAprobado(Number(checkbox.dataset.docenteId));
});
tbodyCobros.addEventListener("click", (event) => {
  const boton = event.target.closest("[data-action][data-docente-id]");
  if (!boton) return;

  const docenteId = Number(boton.dataset.docenteId);
  switch (boton.dataset.action) {
    case "toggle-actions": {
      const container = boton.closest(".name-bubble-container");
      const expanded = container.classList.toggle("actions-open");
      boton.setAttribute("aria-expanded", String(expanded));
      break;
    }
    case "pagar":
      cambiarEstadoPago(docenteId, true);
      break;
    case "deshacer-pago":
      cambiarEstadoPago(docenteId, false);
      break;
    case "historial":
      abrirModalHistorial(docenteId);
      break;
    case "subir-respaldo":
      seleccionarArchivoRespaldo(docenteId);
      break;
    case "borrar-cobro":
      borrarCobro(docenteId);
      break;
  }
  if (boton.dataset.action !== "toggle-actions") {
    const container = boton.closest(".name-bubble-container");
    if (container) container.classList.remove("actions-open");
  }
});
tbodyCobros.addEventListener("dblclick", (event) => {
  const celda = event.target.closest("td[data-edit-field]");
  if (celda) comenzarEdicionInline(celda);
});
tbodyCobros.addEventListener("keydown", (event) => {
  const input = event.target.closest(".inline-edit-input");
  if (!input) return;
  if (event.key === "Enter") {
    event.preventDefault();
    guardarEdicionInline(input);
  } else if (event.key === "Escape") {
    input.dataset.cancelled = "true";
    renderCobros();
  }
});
tbodyCobros.addEventListener("focusout", (event) => {
  const input = event.target.closest(".inline-edit-input");
  if (input) guardarEdicionInline(input);
});
document.getElementById("input-archivo-ruta-directa").addEventListener("change", (event) => {
  subirRespaldoDirecto(event.currentTarget);
});
document.getElementById("lista-checkbox-docentes").addEventListener("change", (event) => {
  if (event.target.matches(".check-docente-masivo")) actualizarCheckboxMaestroSeleccion();
});