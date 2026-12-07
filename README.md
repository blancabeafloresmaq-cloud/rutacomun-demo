# RutaComún · demostración pública

Proyecto e idea de Blanca Beatriz Flores Aycaya (estudiante de Ingeniería Estadística e Informática, UNA Puno).

Servidor Node.js sin dependencias externas + cliente web. Las reglas críticas (máximo 4 integrantes, tarifa aceptada por todos, nueva aceptación si cambia la tarifa, reparto exacto al céntimo, privacidad del punto de encuentro) se ejecutan en el servidor (`reglas.js`, `server.js`).

## Ejecutar
    node server.js        # http://localhost:3000
    npm test              # 20 pruebas (reglas + API)

## Desplegar en Render (plan gratuito)
1. Sube esta carpeta a un repositorio de GitHub.
2. Render → New → Web Service → elige el repositorio.
3. Runtime: Node · Build Command: (vacío) · Start Command: `node server.js` · Plan: Free.
4. Health check: `/api/salud`. No requiere variables de entorno.

## Limitaciones (declaradas)
- Datos en un archivo del servidor: en el plan gratuito de Render se pierden al reiniciar/redesplegar y el servicio "duerme" tras inactividad (el primer acceso tarda ~1 minuto).
- Verificación de estudiante UNA: simulada. Sin GPS/mapa (se elige zona). Personas del ejemplo: ficticias.
- Sesión por token anónimo con apodo; no hay correo ni contraseña.
- No es la app móvil (Expo + Supabase), que continúa por etapas en el repositorio principal.
