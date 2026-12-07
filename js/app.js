window.editorQuill = null;

function inicializarEditorNotas() {
    // Si el editor ya existe, no lo volvemos a crear para evitar errores
    if (window.editorQuill) return; 
    if (typeof Quill === 'undefined') {
        console.error("No se pudo cargar Quill; las notas del periodo no están disponibles.");
        showToast("No se pudo cargar el editor de notas", "error");
        return;
    }

    window.editorQuill = new Quill('#editor-nota-general', {
        theme: 'snow',
        placeholder: 'Escribe aquí observaciones, cuadres de caja o recordatorios...',
        modules: {
            toolbar: [
                ['bold', 'italic', 'underline', 'strike'],
                [{ 'color': [] }, { 'background': [] }],
                [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                ['clean']
            ]
        }
    });
    window.editorQuill.on('text-change', actualizarEstadoNotas);
}
function cambiarPestana(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active-tab'));
    document.querySelectorAll('.nav-links button').forEach(el => el.classList.remove('active'));
    document.getElementById(tabId).classList.add('active-tab');
    document.getElementById('btn-' + tabId).classList.add('active');

    const renderizadores = {
        'tab-cobros': renderCobros,
        'tab-docentes': renderDocentes,
        'tab-periodos': renderPeriodos,
        'tab-reporte': renderReporteGeneral
    };
    if (renderizadores[tabId]) renderizadores[tabId]();
}
function actualizarSelectorNav() {
    const navSelect = document.getElementById('selectPeriodoNav');
    if (!navSelect) {
        console.error("No se encontró el elemento selectPeriodoNav");
        return;
    }

    // Limpiamos y ponemos la opción por defecto
    navSelect.innerHTML = '<option value="">Seleccionar Periodo...</option>';

    const labelNav = document.getElementById('label-periodo-nav');
    if (labelNav) labelNav.textContent = categoriaCobroActiva === 'medicina' ? 'Periodo (Medicina):' : 'Periodo (General):';

    // Si no hay periodos, no hacemos nada más
    if (!datos.periodos || datos.periodos.length === 0) return;

    // Ordenamos cronológicamente
    const periodosOrdenados = periodosDeCategoria().sort((a, b) => a.fecha.localeCompare(b.fecha));

    periodosOrdenados.forEach(p => {
        const option = document.createElement('option');
        option.value = p.id;
        option.textContent = formatearFecha(p.fecha);
        
        // Usamos == para comparar número con string por si acaso
        if (p.id == datos.periodoActivoId) {
            option.selected = true;
        }
        navSelect.appendChild(option);
    });
}

// Función que se dispara cuando cambias el select de la navbar
function cambiarPeriodoDesdeNav() {
    const selectedId = document.getElementById('selectPeriodoNav').value;
    if (selectedId) {
        if (!establecerPeriodoActivo(selectedId)) {
            actualizarSelectorNav();
            return;
        }
    } else {
        if (datos.periodoActivoId != null && !confirmarCambioNotasPendientes()) {
            actualizarSelectorNav();
            return;
        }
        if (!datos.periodoActivo) datos.periodoActivo = { general: null, medicina: null };
        datos.periodoActivo[categoriaCobroActiva] = null;
        sincronizarPeriodoActivo();
    }
    guardarYRefrescar(['nav']);
}
function toggleTheme() {
    const body = document.body;
    body.classList.toggle('dark-mode');
    
    const isDark = body.classList.contains('dark-mode');
    localStorage.setItem('sisCobroTheme', isDark ? 'dark' : 'light');
    
    // Cambiamos el icono según el modo
    const btn = document.getElementById('btn-theme-toggle');
    if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}

function inicializarTema() {
    const savedTheme = localStorage.getItem('sisCobroTheme');
    const btn = document.getElementById('btn-theme-toggle');
    
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        if (btn) btn.textContent = '☀️';
    }
}

function inicializarSistema() {
    migrarBaseDeDatos();
    inicializarTema();
    document.getElementById('panel-notas-generales').open = false;
    inicializarEditorNotas();
    guardarYRefrescar(['nav']);
    conectarConGoogle();
}


inicializarSistema();