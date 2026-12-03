// URLs de la pantalla de autogestión del front (mismo origen que el login del portal).
export const urlAutogestion = (ruta = '') =>
  `${new URL(process.env.FRONTEND_LOGIN_URL || 'http://localhost:5173/login').origin}/autogestion${ruta}`;
