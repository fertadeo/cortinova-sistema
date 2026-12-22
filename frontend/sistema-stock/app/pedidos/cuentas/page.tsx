'use client';
import '@/styles/globals.css';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Chip, Input, Tooltip } from '@heroui/react';
import { evaluateSession } from '@/lib/session';
import { apiCaja, cabecerasCaja, estadoFinanciero, pedidoCobrable } from '@/lib/caja';
import RegistrarPagoCliente from '@/components/RegistrarPagoCliente';

type Pedido = {
  id: number;
  numero: string;
  clienteid: number;
  cliente: string;
  total: number;
  estado: string;
  pagado: number;
  saldo: number | null;
};
type Pago = {
  id: number;
  pedido_id: number;
  fecha: string;
  centavos: number;
  metodo: string;
  tipo: string;
  recibido_por: string | null;
  anulacion: string | null;
  anulado_por: string | null;
  motivo: string | null;
};
type Datos = { pedidos: Pedido[]; pagos: Pago[]; anterior?: boolean };
type Filtro = 'todos' | 'deuda' | 'sinverificar' | 'aldia';
type Cuenta = { nombre: string; deuda: number; pendientes: number; pedidos: Pedido[] };

const iconClass = 'h-5 w-5';
const IconRefresh = ({ className = iconClass }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182" />
  </svg>
);
const IconBanknotes = ({ className = iconClass }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z" />
  </svg>
);
const IconUsers = ({ className = iconClass }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
  </svg>
);
const IconAlert = ({ className = iconClass }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
  </svg>
);
const IconInfo = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
  </svg>
);
const IconSearch = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
  </svg>
);
const IconChevronLeft = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
  </svg>
);
const IconChevronRight = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
  </svg>
);
const IconChevronDown = ({ className = iconClass }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
  </svg>
);
const IconDoc = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
  </svg>
);
const IconList = ({ className = 'h-3.5 w-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
  </svg>
);

const zona = 'America/Argentina/Buenos_Aires';

const fechaHora = (s: string) =>
  new Date(s).toLocaleString('es-AR', {
    timeZone: zona,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

const dia = (s: string) => new Date(s).toLocaleDateString('sv-SE', { timeZone: zona });

const dinero = (n: number | null) =>
  n === null
    ? 'Sin verificar'
    : (n / 100).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

function fechaArgentina(isoDia: string) {
  const [y, m, d] = isoDia.split('-');
  return d && m && y ? `${d}/${m}/${y}` : isoDia;
}

function mesArgentino(isoMes: string) {
  const [y, m] = isoMes.split('-');
  if (!y || !m) return isoMes;
  const nombre = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('es-AR', {
    month: 'long',
    year: 'numeric',
  });
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

function desplazarDia(isoDia: string, delta: number) {
  const [y, m, d] = isoDia.split('-').map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d + delta));
  return fecha.toISOString().slice(0, 10);
}

function desplazarMes(isoMes: string, delta: number) {
  const [y, m] = isoMes.split('-').map(Number);
  const fecha = new Date(y, m - 1 + delta, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return ((partes[0][0] || '') + (partes[1]?.[0] || '')).toUpperCase();
}

function leerTokenLocal() {
  const local = localStorage.getItem('token');
  if (local) return local;
  const entry = document.cookie.split('; ').find((part) => part.startsWith('token='));
  return entry ? entry.slice('token='.length) : '';
}

async function consultarAnterior(): Promise<Datos> {
  const r = await fetch(apiCaja, { cache: 'no-store' });
  if (r.status === 404) return { pedidos: [], pagos: [], anterior: true };
  if (!r.ok) throw Error('No se pudo consultar el historial anterior.');
  const { data } = await r.json();
  const pedidos: Pedido[] = [];
  const pagos: Pago[] = [];
  for (const p of data) {
    const json = p.pedido_json;
    const total = Math.round(Number(p.total) * 100);
    const pagado = Math.round(Number(json.pagado ?? 0) * 100);
    pedidos.push({
      id: p.id,
      numero: json.numeroPresupuesto,
      cliente: p.cliente.nombre,
      clienteid: p.clienteid,
      estado: p.estado,
      total,
      pagado,
      saldo: json.saldo == null ? null : Math.round(Number(json.saldo) * 100),
    });
    for (const [i, m] of (json.pagos ?? []).entries()) {
      pagos.push({
        id: i + 1,
        pedido_id: p.id,
        fecha: m.fecha,
        centavos: Math.round(m.importe * 100),
        tipo: m.tipo || 'Entrega',
        metodo: m.metodo || 'Sin registrar',
        recibido_por: null,
        anulacion: m.anulacion ?? null,
        anulado_por: null,
        motivo: null,
      });
    }
  }
  return { pedidos, pagos, anterior: true };
}

async function comprobante(p: Pedido, pago: Pago) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  doc.setFillColor(21, 48, 67);
  doc.rect(0, 0, 210, 40, 'F');
  doc.setTextColor(255).setFontSize(19).text('CORTINOVA', 18, 19);
  doc.setFontSize(12).text('Comprobante de pago Nº ' + pago.id, 18, 30);
  doc.setTextColor(28, 45, 60).setFontSize(12);
  let y = 56;
  for (const linea of [
    'Cliente · ' + p.cliente,
    'Pedido #' + p.id + ' · ' + (p.numero || ''),
    'Fecha · ' + fechaHora(pago.fecha),
    'Medio de pago · ' + pago.metodo,
    'Recibió · ' + (pago.recibido_por || 'Sin registrar'),
  ]) {
    const partes = doc.splitTextToSize(linea, 170);
    doc.text(partes, 18, y);
    y += partes.length * 6 + 5;
  }
  doc.setFontSize(18).text('Importe · ' + dinero(pago.centavos).replace(/\s/g, ' '), 18, y + 6);
  if (pago.anulacion) {
    doc.setTextColor(180, 40, 40).setFontSize(13).text('ANULADO · ' + fechaHora(pago.anulacion), 18, y + 22);
    doc.setFontSize(10).text(doc.splitTextToSize((pago.anulado_por || '') + ' · ' + pago.motivo, 170), 18, y + 32);
  }
  doc.setTextColor(75).setFontSize(10).text('Comprobante interno de pago. No válido como factura.', 18, 275);
  doc.save('Cortinova-pago-' + pago.id + '.pdf');
}

function colorEstadoPedido(estado: string) {
  if (estado === 'Cancelado') return 'danger' as const;
  if (estado === 'Entregado') return 'success' as const;
  if (estado === 'Listo para entrega') return 'secondary' as const;
  if (estado === 'En Produccion') return 'warning' as const;
  return 'primary' as const;
}

function colorEstadoPago(saldo: number | null, pagado: number) {
  const estado = estadoFinanciero(saldo, pagado);
  if (estado === 'Pagado') return 'success' as const;
  if (estado === 'Pago parcial') return 'warning' as const;
  if (estado === 'Sin pagar') return 'danger' as const;
  return 'warning' as const;
}

export default function Cuentas() {
  const [datos, setDatos] = useState<Datos>();
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroLista, setFiltroLista] = useState<Filtro>('todos');
  const [seleccion, setSeleccion] = useState(0);
  const [periodo, setPeriodo] = useState<'día' | 'mes'>('día');
  const [desde, setDesde] = useState('');
  const [anular, setAnular] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [abiertos, setAbiertos] = useState<Record<number, boolean>>({});
  const [cobro, setCobro] = useState<{ clienteid: number; pedidoId?: number } | null>(null);

  async function cargar() {
    setError('');
    setCargando(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const estadoSesion = evaluateSession();
      const token = leerTokenLocal();
      if (estadoSesion === 'expired') {
        throw Error('Tu sesión venció. Volvé a iniciar sesión para consultar las cuentas.');
      }
      if (estadoSesion !== 'valid' && !token) {
        throw Error('Iniciá sesión para consultar las cuentas.');
      }
      const r = await fetch(apiCaja + '/cuentas', {
        headers: cabecerasCaja(),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (r.status === 404) {
        setDatos(await consultarAnterior());
        return;
      }
      if (r.status === 401) throw Error('Volvé a iniciar sesión para consultar los movimientos.');
      if (!r.ok) throw Error('No se pudo actualizar la cuenta.');
      setDatos(await r.json());
    } catch (e) {
      setDatos(undefined);
      if (e instanceof DOMException && e.name === 'AbortError') {
        setError('La consulta tardó demasiado. Revisá la conexión e intentá de nuevo.');
      } else {
        setError(e instanceof Error ? e.message : 'No se pudo consultar la cuenta.');
      }
    } finally {
      window.clearTimeout(timeout);
      setCargando(false);
    }
  }

  useEffect(() => {
    setDesde(dia(new Date().toISOString()));
    setSeleccion(Number(new URLSearchParams(window.location.search).get('pedido')) || 0);
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirmarAnulacion(pago: Pago) {
    if (!motivo.trim() || ocupado) return;
    setOcupado(true);
    try {
      const r = await fetch(apiCaja + '/' + pago.pedido_id + '/pagos/' + pago.id + '/anular', {
        method: 'POST',
        headers: cabecerasCaja(),
        body: JSON.stringify({ motivo }),
      });
      const respuesta = await r.json();
      setAviso(r.ok ? 'Pago #' + pago.id + ' anulado. Saldo actualizado.' : respuesta.message);
    } catch {
      setAviso('Verificá el historial antes de reintentar la anulación.');
    } finally {
      setAnular(0);
      setMotivo('');
      await cargar();
      setOcupado(false);
    }
  }

  const cuentas = useMemo(() => {
    const mapa = new Map<number, Cuenta>();
    if (!datos) return mapa;
    for (const p of datos.pedidos) {
      const c = mapa.get(p.clienteid) ?? { nombre: p.cliente, deuda: 0, pendientes: 0, pedidos: [] as Pedido[] };
      c.pedidos.push(p);
      if (p.estado !== 'Cancelado') {
        if (p.saldo === null) c.pendientes++;
        else c.deuda += p.saldo;
      }
      mapa.set(p.clienteid, c);
    }
    return mapa;
  }, [datos]);

  if (!datos) {
    return (
      <div className="mx-auto max-w-6xl px-1 py-6 pt-12 sm:pt-6">
        <div className="rounded-2xl border border-default-200 bg-white p-8 text-center shadow-sm dark:bg-dark-card">
          {cargando && !error ? (
            <>
              <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-teal-500 border-t-transparent" />
              <p className="text-base font-medium text-gray-800 dark:text-dark-text">Cargando cuentas corrientes…</p>
              <p className="mt-1 text-sm text-gray-500">Estamos reuniendo deudas, cobros y pedidos pendientes de revisar.</p>
            </>
          ) : (
            <>
              <p className="text-base font-medium text-gray-800 dark:text-dark-text">{error || 'No se pudieron cargar las cuentas.'}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Button as={Link} href="/pedidos" variant="flat">Volver a pedidos</Button>
                <Button as={Link} href="/" color="primary" variant="flat">Iniciar sesión</Button>
                <Button color="primary" onPress={cargar}>Reintentar</Button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const todas = Array.from(cuentas.entries())
    .map(([clienteid, cuenta]) => ({ clienteid, ...cuenta }))
    .sort((a, b) => b.deuda - a.deuda || b.pendientes - a.pendientes || a.nombre.localeCompare(b.nombre, 'es'));

  const visibles = todas.filter((c) => {
    const coincideNombre = c.nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincidePedido = !seleccion || c.pedidos.some((p) => p.id === seleccion);
    const coincideFiltro =
      filtroLista === 'todos' ||
      (filtroLista === 'deuda' && c.deuda > 0) ||
      (filtroLista === 'sinverificar' && c.pendientes > 0) ||
      (filtroLista === 'aldia' && c.deuda === 0 && c.pendientes === 0);
    return coincideNombre && coincidePedido && coincideFiltro;
  });

  const filtroPeriodo = periodo === 'día' ? desde : desde.slice(0, 7);
  const ingresos = new Map<string, { cobros: number; anulaciones: number }>();
  const porPedido = new Map<number, Pago[]>();
  let bruto = 0;
  let bajas = 0;
  for (const pago of datos.pagos) {
    const lista = porPedido.get(pago.pedido_id) ?? [];
    lista.push(pago);
    porPedido.set(pago.pedido_id, lista);
    const linea = ingresos.get(pago.metodo) ?? { cobros: 0, anulaciones: 0 };
    if (filtroPeriodo && dia(pago.fecha).startsWith(filtroPeriodo)) {
      linea.cobros += pago.centavos;
      bruto += pago.centavos;
    }
    if (filtroPeriodo && pago.anulacion && dia(pago.anulacion).startsWith(filtroPeriodo)) {
      linea.anulaciones += pago.centavos;
      bajas += pago.centavos;
    }
    if (linea.cobros || linea.anulaciones) ingresos.set(pago.metodo, linea);
  }

  const deudaTotal = todas.reduce((s, c) => s + c.deuda, 0);
  const clientesConDeuda = todas.filter((c) => c.deuda > 0).length;
  const pedidosSinVerificar = todas.reduce((s, c) => s + c.pendientes, 0);
  const conteos = {
    todos: todas.length,
    deuda: clientesConDeuda,
    sinverificar: todas.filter((c) => c.pendientes > 0).length,
    aldia: todas.filter((c) => c.deuda === 0 && c.pendientes === 0).length,
  };

  const toggleCliente = (id: number) => {
    setAbiertos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-1 pb-12 pt-10 text-foreground sm:pt-0">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-600">Caja y cobranzas</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 dark:text-dark-text">Cuentas corrientes</h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-dark-text-secondary">
            Consultá quién debe, qué pedidos falta revisar y cuánto se cobró en el día o el mes.
          </p>
        </div>
        <Button
          color="primary"
          variant="flat"
          startContent={<IconRefresh className={`h-4 w-4 ${cargando ? 'animate-spin' : ''}`} />}
          onPress={cargar}
          isLoading={cargando}
        >
          Actualizar
        </Button>
      </header>

      {datos.anterior && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Estás viendo el historial anterior. Los medios de pago, los comprobantes numerados y las anulaciones se habilitan cuando el servidor esté actualizado.
        </div>
      )}

      <section className="grid gap-3 md:grid-cols-3">
        <article className="rounded-2xl border border-rose-100 bg-white p-4 shadow-sm dark:border-rose-900/40 dark:bg-dark-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-500">Deuda verificada</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600">{dinero(deudaTotal)}</p>
            </div>
            <span className="rounded-xl bg-rose-50 p-2 text-rose-600">
              <IconBanknotes className="h-6 w-6" />
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Suma de lo que todavía falta cobrar en pedidos cuyo saldo ya está confirmado.
          </p>
        </article>
        <article className="rounded-2xl border border-teal-100 bg-white p-4 shadow-sm dark:border-teal-900/40 dark:bg-dark-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-500">Clientes con deuda</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-teal-700">{clientesConDeuda}</p>
            </div>
            <span className="rounded-xl bg-teal-50 p-2 text-teal-700">
              <IconUsers className="h-6 w-6" />
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Personas que tienen al menos un pedido confirmado con saldo pendiente.
          </p>
        </article>
        <article className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm dark:border-amber-900/40 dark:bg-dark-card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-gray-500">Pedidos sin verificar</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600">{pedidosSinVerificar}</p>
            </div>
            <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
              <IconAlert className="h-6 w-6" />
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Pedidos anteriores al registro de pagos. Todavía no sabemos cuánto se cobró.
          </p>
        </article>
      </section>

      <section className="rounded-2xl border border-default-200 bg-white p-4 shadow-sm dark:bg-dark-card md:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">Ingresos netos</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-gray-900 dark:text-dark-text">{dinero(bruto - bajas)}</p>
            <p className="mt-1 text-sm text-gray-500">
              {periodo === 'día' ? `Cobrado el ${fechaArgentina(desde)}` : `Cobrado en ${mesArgentino(filtroPeriodo)}`}
              {' · '}después de descontar anulaciones
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-dark-bg">
              {(['día', 'mes'] as const).map((valor) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setPeriodo(valor)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    periodo === valor ? 'bg-white text-teal-700 shadow-sm dark:bg-dark-card' : 'text-gray-500'
                  }`}
                >
                  {valor === 'día' ? 'Diario' : 'Mensual'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button
                isIconOnly
                size="sm"
                variant="flat"
                aria-label={periodo === 'día' ? 'Día anterior' : 'Mes anterior'}
                onPress={() =>
                  setDesde(periodo === 'día' ? desplazarDia(desde, -1) : desplazarMes(desde.slice(0, 7), -1) + '-01')
                }
              >
                <IconChevronLeft />
              </Button>
              <label className="relative inline-flex min-w-[9.5rem] cursor-pointer items-center justify-center rounded-xl border border-default-300 bg-content1 px-3 py-2 text-sm tabular-nums">
                <span>{periodo === 'día' ? fechaArgentina(desde) : mesArgentino(filtroPeriodo)}</span>
                <input
                  aria-label="Fecha del reporte"
                  className="absolute inset-0 cursor-pointer opacity-0"
                  type={periodo === 'día' ? 'date' : 'month'}
                  value={filtroPeriodo}
                  onChange={(e) => {
                    if (e.target.value) setDesde(e.target.value + (periodo === 'mes' ? '-01' : ''));
                  }}
                />
              </label>
              <Button
                isIconOnly
                size="sm"
                variant="flat"
                aria-label={periodo === 'día' ? 'Día siguiente' : 'Mes siguiente'}
                onPress={() =>
                  setDesde(periodo === 'día' ? desplazarDia(desde, 1) : desplazarMes(desde.slice(0, 7), 1) + '-01')
                }
              >
                <IconChevronRight />
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 md:hidden">
          {Array.from(ingresos).length === 0 && (
            <p className="rounded-xl border border-default-200 px-4 py-6 text-center text-sm text-gray-500">
              No hay cobros registrados en este período.
            </p>
          )}
          {Array.from(ingresos).map(([medio, m]) => (
            <div key={medio} className="rounded-xl border border-default-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <Chip size="sm" variant="flat" color="primary">{medio}</Chip>
                <strong className="tabular-nums">{dinero(m.cobros - m.anulaciones)}</strong>
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Cobros <span className="tabular-nums text-gray-700">{dinero(m.cobros)}</span>
                {' · '}Anulaciones <span className="tabular-nums text-rose-600">{dinero(m.anulaciones)}</span>
              </p>
            </div>
          ))}
          <div className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-3 text-sm font-semibold dark:bg-dark-bg">
            <span>Total neto</span>
            <span className="tabular-nums">{dinero(bruto - bajas)}</span>
          </div>
        </div>

        <div className="mt-4 hidden overflow-hidden rounded-xl border border-default-200 md:block">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-dark-bg">
              <tr>
                <th className="px-4 py-3 font-semibold">Medio</th>
                <th className="px-4 py-3 text-right font-semibold">Cobros</th>
                <th className="px-4 py-3 text-right font-semibold">Anulaciones</th>
                <th className="px-4 py-3 text-right font-semibold">Neto</th>
              </tr>
            </thead>
            <tbody>
              {Array.from(ingresos).length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                    No hay cobros registrados en este período.
                  </td>
                </tr>
              )}
              {Array.from(ingresos).map(([medio, m]) => (
                <tr key={medio} className="border-t border-default-100">
                  <td className="px-4 py-3">
                    <Chip size="sm" variant="flat" color="primary">{medio}</Chip>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{dinero(m.cobros)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-600">{dinero(m.anulaciones)}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{dinero(m.cobros - m.anulaciones)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-default-200 bg-gray-50 font-semibold dark:bg-dark-bg">
                <td className="px-4 py-3">Total</td>
                <td className="px-4 py-3 text-right tabular-nums">{dinero(bruto)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{dinero(bajas)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{dinero(bruto - bajas)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-gray-500">
          <IconInfo className="mt-0.5 h-4 w-4 shrink-0" />
          Los importes usan hora argentina. Si un pago se anula, se descuenta el día en que se registró la anulación. Este resumen incluye a todos los clientes.
        </p>
      </section>

      <section className="rounded-2xl border border-default-200 bg-white p-4 shadow-sm dark:bg-dark-card">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            aria-label="Buscar cliente"
            placeholder="Buscar cliente por nombre"
            value={busqueda}
            onValueChange={setBusqueda}
            startContent={<IconSearch className="h-4 w-4 text-gray-400" />}
            className="lg:max-w-sm"
          />
          <div className="flex flex-wrap gap-2">
            {([
              ['todos', 'Todos', conteos.todos],
              ['deuda', 'Con deuda', conteos.deuda],
              ['sinverificar', 'Sin verificar', conteos.sinverificar],
              ['aldia', 'Al día', conteos.aldia],
            ] as const).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFiltroLista(id)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                  filtroLista === id
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-dark-bg dark:text-dark-text-secondary'
                }`}
              >
                {label} · {count}
              </button>
            ))}
          </div>
          {!!seleccion && (
            <Button size="sm" variant="flat" onPress={() => setSeleccion(0)}>
              Ver todas las cuentas
            </Button>
          )}
        </div>
        <Tooltip
          content="La deuda solo suma pedidos con saldo confirmado. Los cancelados no cuentan. Un pedido entregado con saldo pendiente sí suma. Los pedidos sin verificar no se suman hasta revisarlos."
          className="max-w-sm"
        >
          <p className="mt-3 inline-flex items-start gap-2 text-xs text-gray-500">
            <IconInfo className="mt-0.5 h-4 w-4 shrink-0" />
            La deuda no incluye pedidos cancelados ni saldos todavía sin verificar. Sí incluye pedidos ya entregados que todavía tienen saldo.
          </p>
        </Tooltip>
      </section>

      {aviso && (
        <p role="status" className="rounded-2xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm text-teal-800">
          {aviso}
        </p>
      )}

      {!visibles.length && (
        <div className="rounded-2xl border border-dashed border-default-300 bg-white px-4 py-10 text-center text-sm text-gray-500">
          No hay cuentas para esta búsqueda o filtro.
        </div>
      )}

      <div className="space-y-3">
        {visibles.map((c) => {
          const abierto = seleccion ? true : !!abiertos[c.clienteid];
          return (
            <article
              key={c.clienteid}
              className="overflow-hidden rounded-2xl border border-default-200 bg-white shadow-sm transition hover:border-teal-200 dark:bg-dark-card"
            >
              <div className="flex flex-wrap items-center gap-2 px-4 py-4">
                <button
                  type="button"
                  onClick={() => toggleCliente(c.clienteid)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-expanded={abierto}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-bold text-teal-700">
                    {iniciales(c.nombre)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-gray-900 dark:text-dark-text">{c.nombre}</span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {c.deuda > 0 ? (
                        <Chip size="sm" color="danger" variant="flat" className="tabular-nums">
                          Debe {dinero(c.deuda)}
                        </Chip>
                      ) : c.pendientes === 0 ? (
                        <Chip size="sm" color="success" variant="flat">Al día</Chip>
                      ) : null}
                      {c.pendientes > 0 && (
                        <Chip size="sm" color="warning" variant="flat">
                          {c.pendientes} sin verificar
                        </Chip>
                      )}
                      <Chip size="sm" variant="flat" startContent={<IconList />}>
                        {c.pedidos.length} pedido{c.pedidos.length === 1 ? '' : 's'}
                      </Chip>
                    </span>
                  </span>
                  <IconChevronDown className={`h-5 w-5 shrink-0 text-gray-400 transition ${abierto ? 'rotate-180' : ''}`} />
                </button>
                {c.pedidos.some(pedidoCobrable) && (
                  <Button
                    color="primary"
                    size="sm"
                    className="shrink-0"
                    onPress={() => setCobro({ clienteid: c.clienteid })}
                  >
                    Registrar pago
                  </Button>
                )}
              </div>

              {abierto && (
                <div className="space-y-3 border-t border-default-100 bg-gray-50/70 px-4 py-4 dark:bg-dark-bg/40">
                  {c.pedidos
                    .filter((p) => !seleccion || p.id === seleccion)
                    .map((p) => {
                      const pagos = porPedido.get(p.id) || [];
                      const verificado = p.saldo !== null;
                      const progreso = verificado && p.total > 0 ? Math.min(100, Math.round((p.pagado / p.total) * 100)) : 0;
                      return (
                        <section key={p.id} className="rounded-2xl border border-default-200 bg-white p-4 shadow-sm dark:bg-dark-card">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-semibold text-gray-900 dark:text-dark-text">
                                  Pedido #{p.id}
                                </h3>
                                <span className="text-sm text-gray-500">{p.numero}</span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                <Chip size="sm" variant="flat" color={colorEstadoPedido(p.estado)}>{p.estado}</Chip>
                                <Chip size="sm" variant="flat" color={colorEstadoPago(p.saldo, p.pagado)}>
                                  {estadoFinanciero(p.saldo, p.pagado)}
                                </Chip>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {pedidoCobrable(p) && (
                                <Button
                                  color="primary"
                                  size="sm"
                                  onPress={() => setCobro({ clienteid: c.clienteid, pedidoId: p.id })}
                                >
                                  Registrar pago
                                </Button>
                              )}
                              <Button
                                as={Link}
                                href={'/pedidos?pedido=' + p.id}
                                variant="flat"
                                size="sm"
                                startContent={<IconDoc />}
                              >
                                Ver pedido
                              </Button>
                            </div>
                          </div>

                          {verificado ? (
                            <div className="mt-4">
                              <div className="grid grid-cols-1 gap-2 rounded-xl bg-gray-50 p-3 text-center sm:grid-cols-3 dark:bg-dark-bg">
                                <div className="rounded-lg bg-white/70 px-2 py-2 sm:bg-transparent sm:px-0 sm:py-0">
                                  <p className="text-[11px] uppercase tracking-wide text-gray-500">Total</p>
                                  <p className="mt-1 text-sm font-semibold tabular-nums">{dinero(p.total)}</p>
                                </div>
                                <div className="rounded-lg bg-white/70 px-2 py-2 sm:bg-transparent sm:px-0 sm:py-0">
                                  <p className="text-[11px] uppercase tracking-wide text-gray-500">Pagado</p>
                                  <p className="mt-1 text-sm font-semibold tabular-nums text-teal-700">{dinero(p.pagado)}</p>
                                </div>
                                <div className="rounded-lg bg-white/70 px-2 py-2 sm:bg-transparent sm:px-0 sm:py-0">
                                  <p className="text-[11px] uppercase tracking-wide text-gray-500">Saldo pendiente</p>
                                  <p className={`mt-1 text-sm font-semibold tabular-nums ${p.saldo ? 'text-rose-600' : 'text-emerald-600'}`}>
                                    {dinero(p.saldo)}
                                  </p>
                                </div>
                              </div>
                              <div className="mt-3">
                                <div className="mb-1 flex justify-between text-[11px] text-gray-500">
                                  <span>Avance del cobro</span>
                                  <span className="tabular-nums">{progreso}%</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                                  <div className="h-full rounded-full bg-teal-500" style={{ width: `${progreso}%` }} />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                              <p className="font-medium">Este pedido todavía no tiene el saldo verificado.</p>
                              <p className="mt-1 text-amber-900/80">
                                Es un pedido anterior al registro de pagos: no figura cuánto se cobró ni cuánto falta.
                                Tocá Registrar pago, confirmá si hubo cobros previos y anotá lo que entregó.
                              </p>
                              <p className="mt-2 text-xs tabular-nums text-amber-900/70">Total del pedido · {dinero(p.total)}</p>
                            </div>
                          )}

                          {pagos.length > 0 && (
                            <div className="mt-4 space-y-2">
                              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Pagos registrados</p>
                              {pagos.map((m) => (
                                <div key={m.id} className="rounded-xl border border-default-200 bg-gray-50 p-3 dark:bg-dark-bg">
                                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm">
                                      <Chip size="sm" variant="flat">#{m.id}</Chip>
                                      <span className="text-gray-600">{fechaHora(m.fecha)}</span>
                                      <Chip size="sm" color="primary" variant="flat">{m.metodo}</Chip>
                                      <strong className="tabular-nums text-gray-900 dark:text-dark-text">{dinero(m.centavos)}</strong>
                                      <span className="text-gray-500">Recibió {m.recibido_por || 'Sin registrar'}</span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
                                      {!datos.anterior && (
                                        <Button
                                          size="sm"
                                          variant="flat"
                                          startContent={<IconDoc />}
                                          onPress={() => comprobante(p, m)}
                                        >
                                          Comprobante PDF
                                        </Button>
                                      )}
                                      {!datos.anterior && !m.anulacion && anular !== m.id && (
                                        <Button
                                          size="sm"
                                          color="danger"
                                          variant="light"
                                          className="lg:ml-4"
                                          isDisabled={ocupado}
                                          onPress={() => {
                                            setAnular(m.id);
                                            setMotivo('');
                                            setAviso('');
                                          }}
                                        >
                                          Anular pago
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                  {m.anulacion && (
                                    <p className="mt-2 text-sm text-danger">
                                      Anulado el {fechaHora(m.anulacion)} por {m.anulado_por} · {m.motivo}
                                    </p>
                                  )}
                                  {anular === m.id && (
                                    <div className="mt-3 space-y-2 rounded-xl border border-rose-200 bg-white p-3">
                                      <p className="text-sm text-gray-700">
                                        Se descontarán {dinero(m.centavos)} de lo pagado. Esta acción no realiza una devolución bancaria.
                                      </p>
                                      <Input
                                        aria-label="Motivo de anulación"
                                        placeholder="Motivo de anulación"
                                        maxLength={250}
                                        value={motivo}
                                        onValueChange={setMotivo}
                                      />
                                      <div className="flex flex-wrap gap-2">
                                        <Button
                                          color="danger"
                                          isDisabled={ocupado || !motivo.trim()}
                                          isLoading={ocupado}
                                          onPress={() => confirmarAnulacion(m)}
                                        >
                                          Confirmar anulación
                                        </Button>
                                        <Button variant="flat" isDisabled={ocupado} onPress={() => setAnular(0)}>
                                          Cancelar
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      );
                    })}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {cobro && (() => {
        const cuenta = todas.find((c) => c.clienteid === cobro.clienteid);
        if (!cuenta) return null;
        return (
          <RegistrarPagoCliente
            abierto
            cliente={cuenta.nombre}
            pedidos={cuenta.pedidos}
            pedidoInicial={cobro.pedidoId}
            onClose={() => setCobro(null)}
            onRegistrado={async (mensaje) => {
              setAviso(mensaje);
              setAbiertos((prev) => ({ ...prev, [cobro.clienteid]: true }));
              await cargar();
            }}
          />
        );
      })()}
    </div>
  );
}
