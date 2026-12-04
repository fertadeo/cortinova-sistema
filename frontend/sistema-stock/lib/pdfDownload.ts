import type { jsPDF } from 'jspdf';

const SLUG_MAX_LENGTH = 40;

/**
 * Deja un fragmento seguro para un nombre de archivo: ASCII, sin acentos,
 * sin barras ni espacios, y sin guiones al inicio o al final.
 * El nombre crudo del cliente no puede usarse: cambia al renombrar, y
 * espacios, acentos o símbolos terminan en un archivo que el navegador no guarda.
 */
export function slugForFileName(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';

  const folded = String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/gi, 'n')
    .toLowerCase();

  return folded
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '');
}

export function buildPresupuestoPdfFileName(options: {
  esEstimativo?: boolean;
  numeroPresupuesto?: string | number | null;
  clienteNombre?: unknown;
}): string {
  const tipo = options.esEstimativo ? 'Estimativo' : 'Presupuesto';
  const numero = slugForFileName(options.numeroPresupuesto ?? '') || 'sin-numero';
  const cliente = slugForFileName(options.clienteNombre);

  return cliente ? `${tipo}-${numero}-${cliente}.pdf` : `${tipo}-${numero}.pdf`;
}

export function buildPedidoPdfFileName(numeroPresupuesto: unknown): string {
  const numero = slugForFileName(numeroPresupuesto) || 'sin-numero';
  return `pedido-confeccion-${numero}.pdf`;
}

/**
 * jsPDF 2.5 guarda con FileSaver, que dispara el click dentro de setTimeout
 * y sobre un <a> que no está en el documento. Después de html2canvas (async)
 * Chrome ya no lo considera un gesto del usuario y muestra la descarga como bloqueada.
 */
export function downloadJsPdf(pdf: jsPDF, filename: string): void {
  const blob = pdf.output('blob');
  const safeName = slugFileName(filename);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function slugFileName(filename: string): string {
  const trimmed = filename.trim();
  const withExtension = trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
  const base = withExtension.slice(0, -4);
  const safeBase = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');

  return `${safeBase || 'documento'}.pdf`;
}
