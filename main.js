const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

let mainWindow = null;
let pythonProcess = null;

// Puerto en el que corre Flask
const PORT = 5000;

function startPythonBackend() {
    const pythonCmd = process.platform === 'win32' 
        ? path.join(__dirname, '.venv', 'Scripts', 'python.exe')
        : path.join(__dirname, '.venv', 'bin', 'python');
    
    // Lanzar el script de Python en segundo plano
    pythonProcess = spawn(pythonCmd, ['app.py'], {
        cwd: __dirname,
        stdio: 'pipe'
    });

    pythonProcess.stdout.on('data', (data) => {
        console.log(`Backend LOG: ${data}`);
    });

    pythonProcess.stderr.on('data', (data) => {
        console.error(`Backend ERR: ${data}`);
    });

    pythonProcess.on('close', (code) => {
        console.log(`Backend finalizado con código: ${code}`);
    });
}

function checkBackendReady(callback) {
    // Intentar realizar una petición HTTP simple al puerto de Flask para ver si está arriba
    const req = http.request({
        host: '127.0.0.1',
        port: PORT,
        path: '/api/current_user',
        method: 'GET',
        timeout: 500
    }, (res) => {
        // Si responde cualquier cosa, el backend está listo
        callback(true);
    });

    req.on('error', () => {
        callback(false);
    });

    req.end();
}

function createMainWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        minWidth: 1024,
        minHeight: 700,
        title: "Punto de Venta - Joyería (Local)",
        icon: path.join(__dirname, 'static', 'images', 'icon.png'), // Icono opcional
        webPreferences: {
            nodeIntegration: false, // Desactivado por seguridad, usamos API web fetch estándar
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });

    // Ocultar la barra de menú predeterminada de Electron (Alt la vuelve a mostrar en Windows)
    mainWindow.setMenuBarVisibility(false);

    // Cargar el archivo de la interfaz local
    mainWindow.loadFile(path.join(__dirname, 'templates', 'index.html'));

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

app.whenReady().then(() => {
    // 1. Iniciar backend de Python
    startPythonBackend();

    // 2. Esperar a que el backend responda antes de abrir la ventana de Electron
    let retries = 0;
    const maxRetries = 15; // Intentar durante ~7.5 segundos
    
    function checkAndStart() {
        checkBackendReady((ready) => {
            if (ready) {
                createMainWindow();
            } else {
                retries++;
                if (retries < maxRetries) {
                    setTimeout(checkAndStart, 500); // Reintentar en 500ms
                } else {
                    console.error("No se pudo iniciar el backend de Python en el tiempo límite.");
                    createMainWindow(); // Abrir de todos modos para depuración
                }
            }
        });
    }

    checkAndStart();
});

// Detener el servidor de Python al salir
app.on('will-quit', () => {
    if (pythonProcess) {
        console.log("Deteniendo servidor Flask...");
        if (process.platform === 'win32') {
            // En Windows, matar el árbol de procesos completo para evitar procesos huérfanos
            spawn('taskkill', ['/pid', pythonProcess.pid, '/f', '/t']);
        } else {
            pythonProcess.kill('SIGINT');
        }
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// --- IPC HANDLERS PARA IMPRESIÓN ---
ipcMain.handle('get-printers', async () => {
    if (!mainWindow) return [];
    try {
        return await mainWindow.webContents.getPrintersAsync();
    } catch (err) {
        console.error("Error al obtener impresoras:", err);
        return [];
    }
});

ipcMain.handle('print-silent', async (event, options) => {
    if (!mainWindow) return { success: false, error: 'No main window' };
    return new Promise((resolve) => {
        mainWindow.webContents.print(options, (success, errorType) => {
            if (success) {
                resolve({ success: true });
            } else {
                resolve({ success: false, error: errorType });
            }
        });
    });
});
