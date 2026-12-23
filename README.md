# Plataforma Camacho Mafla

- `docs/`: la aplicación; es lo único que publica GitHub Pages (rama `main`, carpeta `/docs`). `motor.js` hace los cálculos, `app.js` las pantallas, `api.js` habla con el servidor, `documentos.js` el PDF y el Excel, `demo.js` los datos inventados. Con `config.js` vacío abre como demostración.
- `servidor/Servidor.gs` + `docs/motor.js` = `servidor/CAMACHO_servidor.gs`, que es lo que se pega en Apps Script. Se arma con `servidor/armar.sh`; hay que volver a armarlo si cambia cualquiera de los dos.
- Instalación: `GUIA_SERVIDOR.md`.
- Pruebas: `node --test pruebas/*.test.js`, `node pruebas/ui.js` (demostración) y `node pruebas/ui_servidor.js` (con servidor).
- Nunca poner datos reales de personas en estos archivos.
