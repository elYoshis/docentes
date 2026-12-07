// ==========================================
// MÓDULO: CONEXIÓN A GOOGLE DRIVE
// ==========================================
const CLIENT_ID = '990149476481-ca8eoq51b5e0vvkgl62l3av8eihtugkl.apps.googleusercontent.com'; 
const SCOPES = 'https://www.googleapis.com/auth/drive.file';

let tokenClient;
let accessToken = null;
let accessTokenExpiraEn = 0;
let resolveSubida = null;
let rejectSubida = null;
let datosSubidaPendiente = null; // Guardará el archivo y nombre si pide login
let intentosConexionDrive = 0;

function conectarConGoogle() {
    if (typeof google !== "undefined" && google.accounts) {
        tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: SCOPES,
            callback: (tokenResponse) => {
                if (tokenResponse && tokenResponse.access_token) {
                    accessToken = tokenResponse.access_token;
                    const duracionToken = Number(tokenResponse.expires_in);
                    accessTokenExpiraEn = duracionToken > 0
                        ? Date.now() + Math.max(duracionToken - 60, 0) * 1000
                        : 0;
                    ejecutarSubidaPendiente();
                } else if (rejectSubida) {
                    finalizarSubidaPendiente(new Error(
                        tokenResponse && tokenResponse.error
                            ? tokenResponse.error
                            : "No se autorizó el acceso a Google Drive."
                    ));
                }
            },
            error_callback: (error) => {
                const message = error && error.type === "popup_closed"
                    ? "Se cerró la ventana de autorización de Google Drive."
                    : "No se pudo completar la autorización de Google Drive.";
                finalizarSubidaPendiente(new Error(message));
            },
        });
        intentosConexionDrive = 0;
        return;
    }

    intentosConexionDrive += 1;
    if (intentosConexionDrive >= 60) {
        console.warn("Google Drive no estuvo disponible durante el inicio.");
        return;
    }

    setTimeout(conectarConGoogle, 500);
}

function escaparConsultaDrive(valor) {
    return String(valor).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function fetchDrive(url, options) {
    const response = await fetch(url, options);
    if (response.status === 401) {
        accessToken = null;
        accessTokenExpiraEn = 0;
    }
    return response;
}

// Genera la fecha actual en formato mm_dd_yy
function obtenerFechaFormato() {
    const hoy = new Date();
    const mm = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd = String(hoy.getDate()).padStart(2, '0');
    const yy = String(hoy.getFullYear()).slice(-2);
    return `${mm}_${dd}_${yy}`;
}

// Busca una carpeta por nombre. Si no existe, la crea y retorna su ID
async function buscarOCrearCarpeta(nombreCarpeta, parentId = 'root') {
    // 1. Buscamos la carpeta
    const query = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${escaparConsultaDrive(nombreCarpeta)}' and '${escaparConsultaDrive(parentId)}' in parents and trashed=false`);
    const searchResponse = await fetchDrive(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id)`, {
        headers: { 'Authorization': 'Bearer ' + accessToken }
    });
    if (!searchResponse.ok) {
        throw new Error(`No se pudo buscar la carpeta en Drive (${searchResponse.status}).`);
    }
    const searchData = await searchResponse.json();
    if (!Array.isArray(searchData.files)) {
        throw new Error("Google Drive devolvió una respuesta de búsqueda inválida.");
    }

    if (searchData.files.length > 0 && searchData.files[0].id) {
        return searchData.files[0].id; // Ya existe, retornamos su ID
    }

    // 2. Si no existe, la creamos
    const folderMetadata = {
        name: nombreCarpeta,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId]
    };
    
    const createResponse = await fetchDrive('https://www.googleapis.com/drive/v3/files?fields=id', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify(folderMetadata)
    });
    if (!createResponse.ok) {
        throw new Error(`No se pudo crear la carpeta en Drive (${createResponse.status}).`);
    }
    const createData = await createResponse.json();
    if (!createData.id) {
        throw new Error("Google Drive no devolvió el identificador de la carpeta.");
    }
    return createData.id; // Retornamos el nuevo ID
}

async function subirArchivoADrive(file, nombreDocente, periodo, categoria) {
    return new Promise((resolve, reject) => {
        if (!tokenClient) {
            return reject(new Error("La conexión con Google aún no está lista. Inténtalo nuevamente."));
        }

        if (accessTokenExpiraEn && Date.now() >= accessTokenExpiraEn) {
            accessToken = null;
            accessTokenExpiraEn = 0;
        }

        if (!accessToken) {
            resolveSubida = resolve;
            rejectSubida = reject;
            datosSubidaPendiente = { file, nombreDocente, periodo, categoria }; // Guardamos los datos temporalmente
            try {
                tokenClient.requestAccessToken({ prompt: '' });
            } catch (error) {
                finalizarSubidaPendiente(error);
            }
            return;
        }
        realizarPeticionDrive(file, nombreDocente, periodo, categoria).then(resolve).catch(reject);
    });
}

async function ejecutarSubidaPendiente() {
    if (!resolveSubida || !datosSubidaPendiente) return;

    const { file, nombreDocente, periodo, categoria } = datosSubidaPendiente;
    try {
        finalizarSubidaPendiente(null, await realizarPeticionDrive(file, nombreDocente, periodo, categoria));
    } catch (error) {
        finalizarSubidaPendiente(error);
    }
}

function finalizarSubidaPendiente(error, resultado = null) {
    const resolver = resolveSubida;
    const rechazar = rejectSubida;
    resolveSubida = null;
    rejectSubida = null;
    datosSubidaPendiente = null;

    if (error) {
        if (rechazar) rechazar(error);
    } else if (resolver) {
        resolver(resultado);
    }
}

async function realizarPeticionDrive(file, nombreDocente, periodo, categoria) {
    try {
        if (typeof showToast === "function") showToast("Preparando carpetas en Drive... ⏳", "success");
        
        // 1. Buscamos/Creamos "SisCobros" y la carpeta del docente
        const idRaiz = await buscarOCrearCarpeta("SisCobros", "root");
        const idDocente = await buscarOCrearCarpeta(nombreDocente, idRaiz);
        
        // 2. Preparamos el nombre del archivo (mm_dd_yy + extensión)
        const puntoExtension = file.name.lastIndexOf('.');
        const extension = puntoExtension > 0 && puntoExtension < file.name.length - 1
            ? file.name.slice(puntoExtension + 1)
            : '';
        const mesPeriodo = String(periodo.fecha).slice(0, 7);
        const nombreBase = `${mesPeriodo}_${categoria}_${obtenerFechaFormato()}`;
        const nombreArchivo = extension ? `${nombreBase}.${extension}` : nombreBase;

        if (typeof showToast === "function") showToast("Subiendo archivo... ⏳", "success");

        // 4. Subimos el nuevo archivo
        const metadata = {
            name: nombreArchivo,
            parents: [idDocente]
        };

        const form = new FormData();
        form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
        form.append('file', file);

        const response = await fetchDrive('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
            method: 'POST',
            headers: new Headers({ 'Authorization': 'Bearer ' + accessToken }),
            body: form
        });
        if (!response.ok) {
            throw new Error(`Google Drive rechazó el archivo (${response.status}).`);
        }
        const data = await response.json();
        if (!data.id || !data.webViewLink) {
            throw new Error("Google Drive no devolvió el enlace del archivo.");
        }

        try {
            await eliminarArchivoDrivePorNombre(idDocente, nombreArchivo, data.id);
        } catch (error) {
            console.error("No se pudieron eliminar respaldos anteriores:", error);
            if (typeof showToast === "function") {
                showToast("El archivo se subió, pero no se pudieron quitar respaldos anteriores.", "error");
            }
        }

        if (typeof showToast === "function") showToast("Archivo actualizado con éxito ✅", "success");
        return data.webViewLink;
    } catch (error) {
        console.error("Error al subir a Drive:", error);
        throw error;
    }
}
// Nueva función para eliminar un archivo existente en Drive (para reemplazar o borrar)
async function eliminarArchivoDrivePorNombre(idCarpetaDocente, nombreArchivo, conservarId) {
    const query = encodeURIComponent(`name='${escaparConsultaDrive(nombreArchivo)}' and '${escaparConsultaDrive(idCarpetaDocente)}' in parents and trashed=false`);
    const searchRes = await fetchDrive(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id)`, {
        headers: { 'Authorization': 'Bearer ' + accessToken }
    });
    if (!searchRes.ok) {
        throw new Error(`No se pudieron buscar respaldos anteriores (${searchRes.status}).`);
    }
    const searchData = await searchRes.json();

    if (!Array.isArray(searchData.files)) {
        throw new Error("Google Drive devolvió una lista de respaldos inválida.");
    }

    for (const file of searchData.files) {
        if (!file.id || file.id === conservarId) continue;
        const deleteResponse = await fetchDrive(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`, {
            method: 'DELETE',
            headers: { 'Authorization': 'Bearer ' + accessToken }
        });
        if (!deleteResponse.ok) {
            throw new Error(`No se pudo eliminar el respaldo anterior (${deleteResponse.status}).`);
        }
    }
}
