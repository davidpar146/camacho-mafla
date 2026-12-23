#!/bin/sh
# Junta el servidor y el motor de cálculo en el único archivo que se pega en Apps Script.
cd "$(dirname "$0")" && { cat Servidor.gs; echo; echo '/* ===== MOTOR DE CÁLCULO: el mismo archivo que usa la app (docs/motor.js) ===== */'; cat ../docs/motor.js; } > CAMACHO_servidor.gs
