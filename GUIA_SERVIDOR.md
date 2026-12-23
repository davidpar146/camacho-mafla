# Conectar el servidor de Camacho Mafla

Se hace una sola vez, en un computador, con la cuenta de Google que será la dueña de los datos. Son unos 15 minutos.

La app es solo la pantalla. Los datos quedan en una hoja privada, **CAMACHO_DB**, que solo abre el servidor. **No comparta esa hoja con nadie**, ni con quienes usan la app.

## 1. La hoja y el servidor
1. En [drive.google.com](https://drive.google.com) cree una hoja de cálculo vacía y póngale **CAMACHO_DB**.
2. En la hoja: **Extensiones → Apps Script**. Borre lo que trae **Código.gs**, pegue completo el archivo `CAMACHO_servidor.gs` y guarde con **Ctrl + S**.
3. En la lista de funciones de arriba elija **instalar** y pulse **Ejecutar**.
4. Google pide permiso: **Revisar permisos**, su cuenta y, en "Google no ha verificado esta app", **Configuración avanzada → Ir a… → Permitir**. Sale con todo programa propio. Pide acceso a Hojas de cálculo y a Drive porque cada madrugada guarda una copia en la carpeta `CAMACHO_RESPALDOS`.

Al terminar, la hoja tiene sus pestañas y usted queda como administrador.

## 2. Publicarlo
1. **Implementar → Nueva implementación** → engranaje → **Aplicación web**.
2. **Ejecutar como: Yo**. **Quién tiene acceso: Cualquier persona**. Pulse **Implementar**.
3. Copie la dirección que termina en `/exec`.

"Cualquier persona" no deja los datos abiertos: el servidor rechaza todo lo que no venga de un correo autorizado.

## 3. El ingreso con Google
Necesita antes la dirección web donde quedará la app.

1. En [console.cloud.google.com](https://console.cloud.google.com) cree un proyecto llamado **Camacho Mafla**. No use el de JOTA: el ingreso mostraría el nombre de JOTA y los dos negocios quedarían amarrados.
2. En la **pantalla de consentimiento**: nombre *Camacho Mafla*, su correo y tipo **Externo**. Mientras esté en modo *Prueba*, agregue como usuarios de prueba los correos que van a entrar.
3. En **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**. En **Orígenes de JavaScript autorizados** ponga `https://davidpar146.github.io`, sin barra al final (la app quedará en `https://davidpar146.github.io/camacho-mafla/`).
4. Copie el **ID de cliente** (termina en `.apps.googleusercontent.com`) y péguelo en la hoja CAMACHO_DB, pestaña **ajustes**, junto a `cliente_google`. No es una clave secreta. La "clave secreta del cliente" no se usa: no la copie ni la envíe.

## 4. Unir la app con el servidor
En `docs/config.js` van la dirección `/exec` y el ID de cliente. Si están vacíos, la app abre como demostración.

## 5. Lo primero al entrar
1. **Control → Parámetros → Editar**: revise el mes en que arranca. Queda fijo con el primer pago, giro o lote.
2. **Control → Usuarios**: agregue a las demás personas.

| Rol | Puede |
|---|---|
| Administrador | Todo |
| Asistente | Registrar todo. No anula, ni cambia parámetros, ni maneja usuarios |
| Solo consulta | Ver y descargar |

## Si algo falla
| Lo que ve | Qué hacer |
|---|---|
| "Falta el ID de cliente de Google" | Paso 3, punto 4 |
| "El ingreso con Google no es válido" | El ID de la hoja y el de `config.js` deben ser el mismo |
| "Error 400: origin_mismatch" | Revise el origen autorizado (paso 3, punto 3) y espere 5 minutos |
| "Error 403: access_denied" | Agregue ese correo a los usuarios de prueba |
| "No hubo respuesta del servidor" | Revise el internet y que el acceso de la implementación sea "Cualquier persona" |

**Para actualizar el servidor después:** pegue el archivo nuevo, guarde y vaya a **Implementar → Gestionar implementaciones → lápiz → Nueva versión → Implementar**. No use "Nueva implementación", porque cambia la dirección.

**No edite las pestañas a mano**, salvo `ajustes`: los cambios se hacen en la app, para que quede quién y cuándo.
