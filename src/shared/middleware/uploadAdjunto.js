// Subida de adjuntos (denuncia, foto de rotura) de solicitudes y pedidos de equipos.
import multer from 'multer';
import path from 'path';
import { randomUUID } from 'node:crypto';
import storageService from '../services/storageService.js';

const MAX_ADJUNTO_MB = 8;
const ALLOWED_MIME = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];

/** Middleware multer: un archivo en el campo "archivo", en memoria, hasta 8 MB, imagen o PDF. */
export const uploadAdjuntoMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ADJUNTO_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Solo se permiten imágenes JPG/PNG/WEBP o PDF'));
  }
}).single('archivo');

/**
 * Sube el archivo recibido por multer al storage con un nombre único.
 * @returns {Promise<{ filename, url, nombre_original, tamanio, mime_type }>}
 */
export async function guardarAdjunto(file, folder) {
  const ext = path.extname(file.originalname).toLowerCase()
    || (file.mimetype === 'application/pdf' ? '.pdf' : '.jpg');
  const filename = `${randomUUID()}${ext}`;
  const url = await storageService.uploadImage(file.buffer, filename, folder, file.mimetype);
  return { filename, url, nombre_original: file.originalname, tamanio: file.size, mime_type: file.mimetype };
}
