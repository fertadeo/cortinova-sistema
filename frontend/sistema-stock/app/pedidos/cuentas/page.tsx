'use client';
import '@/styles/globals.css';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { evaluateSession } from '@/lib/session';
import { apiCaja, cabecerasCaja, pedidoCobrable } from '@/lib/caja';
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
type Filtro = 'todos' | 'deben' | 'revisar';
type Cuenta = { nombre: string; deuda: number; pendientes: number; pedidos: Pedido[] };

const zona = 'America/Argentina/Buenos_Aires';

const fechaCorta = (s: string) =>
  new Date(s).toLocaleDateString('es-AR', {
    timeZone: zona,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

const dia = (s: string) => new Date(s).toLocaleDateString('sv-SE', { timeZone: zona });

const dinero = (n: number | null) =>
  n === null
    ? 'Sin revisar'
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

function leerTokenLocal() {
  const local = localStorage.getItem('token');
  if (local) return local;
  const entry = document.cookie.split('; ').find((part) => part.startsWith('token='));
  return entry ? entry.slice('token='.length) : '';
}

function estadoPedidoClaro(p: Pedido) {
  if (p.estado === 'Cancelado') return 'Cancelado';
  if (p.saldo === null) return 'Pedido anterior (revisar pagos)';
  if (p.saldo === 0) return 'Ya pagó';
  if (p.pagado > 0) return 'Pagó una parte';
  return 'Falta pagar';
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

const botonGrande =
  'inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-3 text-base font-bold';
const botonPrimario = `${botonGrande} bg-teal-700 text-white`;
const botonSecundario = `${botonGrande} border-2 border-gray-400 bg-white text-gray-900`;

export default function Cuentas() {
  const [datos, setDatos] = useState<Datos>();
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroLista, setFiltroLista] = useState<Filtro>('todos');
  const [seleccion, setSeleccion] = useState(0);
  const [periodo, setPeriodo] = useState<'día' | 'mes'>('día');
  const [desde, setDesde] = useState('');
  const [verCaja, setVerCaja] = useState(false);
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
        throw Error('Tu sesión venció. Volvé a iniciar sesión para ver las cuentas.');
      }
      if (estadoSesion !== 'valid' && !token) {
        throw Error('Iniciá sesión para ver las cuentas.');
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
      if (r.status === 401) throw Error('Volvé a iniciar sesión para ver los movimientos.');
      if (!r.ok) throw Error('No se pudieron actualizar las cuentas.');
      setDatos(await r.json());
    } catch (e) {
      setDatos(undefined);
      if (e instanceof DOMException && e.name === 'AbortError') {
        setError('La consulta tardó demasiado. Revisá la conexión e intentá de nuevo.');
      } else {
        setError(e instanceof Error ? e.message : 'No se pudieron consultar las cuentas.');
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
      setAviso(r.ok ? 'El pago quedó anulado. El saldo se actualizó.' : respuesta.message);
    } catch {
      setAviso('Revisá el historial antes de volver a anular el pago.');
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
      <div className="mx-auto max-w-4xl px-2 py-8 pt-14 text-gray-900 sm:pt-8">
        <div className="rounded-2xl border-2 border-gray-300 bg-white p-8 text-center">
          {cargando && !error ? (
            <>
              <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-teal-700 border-t-transparent" />
              <p className="text-xl font-bold">Cargando las cuentas…</p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold">{error || 'No se pudieron cargar las cuentas.'}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href="/pedidos" className={botonSecundario}>Volver a pedidos</Link>
                <Link href="/" className={botonSecundario}>Iniciar sesión</Link>
                <button type="button" className={botonPrimario} onClick={cargar}>Reintentar</button>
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
      (filtroLista === 'deben' && c.deuda > 0) ||
      (filtroLista === 'revisar' && c.pendientes > 0);
    return coincideNombre && coincidePedido && coincideFiltro;
  });

  const hoy = dia(new Date().toISOString());
  let cobradoHoy = 0;
  for (const pago of datos.pagos) {
    if (dia(pago.fecha) === hoy) cobradoHoy += pago.centavos;
    if (pago.anulacion && dia(pago.anulacion) === hoy) cobradoHoy -= pago.centavos;
  }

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

  const toggleCliente = (id: number) => {
    setAbiertos((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-2 pb-16 pt-14 text-[17px] text-gray-900 sm:pt-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Cuentas de clientes</h1>
        <button type="button" className={botonSecundario} onClick={cargar} disabled={cargando}>
          {cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </header>

      {datos.anterior && (
        <p className="rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-base">
          Estás viendo el historial anterior. Los recibos y las anulaciones se van a poder usar cuando se actualice el servidor.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border-2 border-gray-300 bg-white p-5">
          <p className="text-lg font-semibold">Total que nos deben</p>
          <p className="mt-2 text-4xl font-bold tabular-nums text-red-700">{dinero(deudaTotal)}</p>
        </article>
        <article className="rounded-2xl border-2 border-gray-300 bg-white p-5">
          <p className="text-lg font-semibold">Cobrado hoy</p>
          <p className="mt-2 text-4xl font-bold tabular-nums text-teal-800">{dinero(cobradoHoy)}</p>
        </article>
      </section>

      <button
        type="button"
        className={`${botonSecundario} w-full sm:w-auto`}
        onClick={() => setVerCaja((v) => !v)}
      >
        {verCaja ? 'Ocultar caja del día / mes' : 'Ver caja del día / mes'}
      </button>

      {verCaja && (
        <section className="space-y-4 rounded-2xl border-2 border-gray-300 bg-white p-5">
          <h2 className="text-2xl font-bold">Caja del día / mes</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={periodo === 'día' ? botonPrimario : botonSecundario}
              onClick={() => setPeriodo('día')}
            >
              Por día
            </button>
            <button
              type="button"
              className={periodo === 'mes' ? botonPrimario : botonSecundario}
              onClick={() => setPeriodo('mes')}
            >
              Por mes
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={botonSecundario}
              onClick={() =>
                setDesde(periodo === 'día' ? desplazarDia(desde, -1) : desplazarMes(desde.slice(0, 7), -1) + '-01')
              }
            >
              {periodo === 'día' ? 'Día anterior' : 'Mes anterior'}
            </button>
            <label className="relative inline-flex min-h-12 min-w-[10rem] cursor-pointer items-center justify-center rounded-xl border-2 border-gray-400 bg-white px-4 text-lg font-bold tabular-nums">
              <span>{periodo === 'día' ? fechaArgentina(desde) : mesArgentino(filtroPeriodo)}</span>
              <input
                aria-label="Fecha de la caja"
                className="absolute inset-0 cursor-pointer opacity-0"
                type={periodo === 'día' ? 'date' : 'month'}
                value={filtroPeriodo}
                onChange={(e) => {
                  if (e.target.value) setDesde(e.target.value + (periodo === 'mes' ? '-01' : ''));
                }}
              />
            </label>
            <button
              type="button"
              className={botonSecundario}
              onClick={() =>
                setDesde(periodo === 'día' ? desplazarDia(desde, 1) : desplazarMes(desde.slice(0, 7), 1) + '-01')
              }
            >
              {periodo === 'día' ? 'Día siguiente' : 'Mes siguiente'}
            </button>
          </div>
          <p className="text-2xl font-bold tabular-nums">Total cobrado: {dinero(bruto - bajas)}</p>
          <div className="space-y-2">
            {Array.from(ingresos).length === 0 && (
              <p className="text-base">No hay cobros en este período.</p>
            )}
            {Array.from(ingresos).map(([medio, m]) => (
              <div key={medio} className="rounded-xl border-2 border-gray-200 p-4">
                <p className="text-lg font-bold">{medio}</p>
                <p className="mt-1 text-base">Cobrado: {dinero(m.cobros)}</p>
                {m.anulaciones > 0 && <p className="text-base">Pagos anulados: {dinero(m.anulaciones)}</p>}
                <p className="text-base font-semibold">Queda: {dinero(m.cobros - m.anulaciones)}</p>
              </div>
            ))}
          </div>
          <p className="text-base text-gray-800">
            Si un pago se anula, se descuenta el día en que se anuló. Esta caja incluye a todos los clientes.
          </p>
        </section>
      )}

      <section className="space-y-4">
        <label className="block">
          <span className="mb-2 block text-lg font-bold">Buscar cliente</span>
          <input
            className="min-h-14 w-full rounded-xl border-2 border-gray-400 bg-white px-4 text-lg text-gray-900"
            placeholder="Escribí el nombre del cliente..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {([
            ['todos', 'Todos'],
            ['deben', 'Solo los que deben'],
            ['revisar', 'Pedidos para revisar'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltroLista(id)}
              className={filtroLista === id ? botonPrimario : botonSecundario}
            >
              {label}
            </button>
          ))}
        </div>
        {!!seleccion && (
          <button type="button" className={botonSecundario} onClick={() => setSeleccion(0)}>
            Ver todos los clientes
          </button>
        )}
      </section>

      {aviso && (
        <p role="status" className="rounded-xl border-2 border-teal-700 bg-teal-50 px-4 py-4 text-lg font-semibold">
          {aviso}
        </p>
      )}

      {!visibles.length && (
        <p className="rounded-xl border-2 border-gray-300 bg-white px-4 py-8 text-center text-lg">
          No hay clientes para esta búsqueda.
        </p>
      )}

      <div className="space-y-4">
        {visibles.map((c) => {
          const abierto = seleccion ? true : !!abiertos[c.clienteid];
          return (
            <article key={c.clienteid} className="rounded-2xl border-2 border-gray-300 bg-white p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <h2 className="text-2xl font-bold">{c.nombre}</h2>
                  {c.deuda > 0 ? (
                    <p className="mt-1 text-2xl font-bold tabular-nums text-red-700">Debe {dinero(c.deuda)}</p>
                  ) : c.pendientes === 0 ? (
                    <p className="mt-1 text-2xl font-bold text-green-800">Al día</p>
                  ) : null}
                  {c.pendientes > 0 && (
                    <p className="mt-1 text-base font-semibold text-gray-900">
                      {c.pendientes} pedido{c.pendientes === 1 ? '' : 's'} anterior{c.pendientes === 1 ? '' : 'es'} sin revisar
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.pedidos.some(pedidoCobrable) && (
                    <button
                      type="button"
                      className={botonPrimario}
                      onClick={() => setCobro({ clienteid: c.clienteid })}
                    >
                      Registrar pago
                    </button>
                  )}
                  <button
                    type="button"
                    className={botonSecundario}
                    onClick={() => toggleCliente(c.clienteid)}
                  >
                    {abierto ? 'Ocultar pedidos' : 'Ver pedidos'}
                  </button>
                </div>
              </div>

              {abierto && (
                <div className="mt-5 space-y-4 border-t-2 border-gray-200 pt-5">
                  {c.pedidos
                    .filter((p) => !seleccion || p.id === seleccion)
                    .map((p) => {
                      const pagos = porPedido.get(p.id) || [];
                      const verificado = p.saldo !== null;
                      return (
                        <section key={p.id} className="rounded-xl border-2 border-gray-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h3 className="text-xl font-bold">Pedido #{p.id}</h3>
                              <p className="text-base text-gray-800">{estadoPedidoClaro(p)}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {pedidoCobrable(p) && (
                                <button
                                  type="button"
                                  className={botonPrimario}
                                  onClick={() => setCobro({ clienteid: c.clienteid, pedidoId: p.id })}
                                >
                                  Registrar pago
                                </button>
                              )}
                              <Link href={'/pedidos?pedido=' + p.id} className={botonSecundario}>
                                Ver pedido
                              </Link>
                            </div>
                          </div>

                          {verificado ? (
                            <div className="mt-4 grid gap-3 sm:grid-cols-3">
                              <div className="rounded-xl bg-gray-50 p-3">
                                <p className="text-base font-semibold">Total</p>
                                <p className="text-xl font-bold tabular-nums">{dinero(p.total)}</p>
                              </div>
                              <div className="rounded-xl bg-gray-50 p-3">
                                <p className="text-base font-semibold">Ya pagó</p>
                                <p className="text-xl font-bold tabular-nums">{dinero(p.pagado)}</p>
                              </div>
                              <div className="rounded-xl bg-gray-50 p-3">
                                <p className="text-base font-semibold">Falta pagar</p>
                                <p className={`text-xl font-bold tabular-nums ${p.saldo ? 'text-red-700' : 'text-green-800'}`}>
                                  {dinero(p.saldo)}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-4">
                              <p className="text-lg font-bold">Pedido anterior (revisar pagos)</p>
                              <p className="mt-1 text-base">
                                Todavía no sabemos cuánto se cobró. Tocá Registrar pago, revisá si hubo pagos antes y anotá lo que entregó.
                              </p>
                              <p className="mt-2 text-base font-semibold">Total del pedido: {dinero(p.total)}</p>
                            </div>
                          )}

                          {pagos.length > 0 && (
                            <div className="mt-4 space-y-3">
                              <p className="text-lg font-bold">Pagos</p>
                              {pagos.map((m) => (
                                <div key={m.id} className="rounded-xl border-2 border-gray-200 p-4">
                                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                    <p className="text-lg font-semibold">
                                      {fechaCorta(m.fecha)} · {m.metodo} · {dinero(m.centavos)}
                                    </p>
                                    <div className="flex flex-wrap gap-2 lg:ml-auto">
                                      {!datos.anterior && (
                                        <button
                                          type="button"
                                          className={botonSecundario}
                                          onClick={() => comprobante(p, m)}
                                        >
                                          Ver recibo (PDF)
                                        </button>
                                      )}
                                      {!datos.anterior && !m.anulacion && anular !== m.id && (
                                        <button
                                          type="button"
                                          className={`${botonGrande} border-2 border-red-700 bg-white text-red-700`}
                                          disabled={ocupado}
                                          onClick={() => {
                                            setAnular(m.id);
                                            setMotivo('');
                                            setAviso('');
                                          }}
                                        >
                                          Anular pago
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  {m.anulacion && (
                                    <p className="mt-2 text-base font-semibold text-red-700">
                                      Este pago fue anulado el {fechaCorta(m.anulacion)}.
                                      {m.motivo ? ` Motivo: ${m.motivo}` : ''}
                                    </p>
                                  )}
                                  {anular === m.id && (
                                    <div className="mt-4 space-y-3 rounded-xl border-2 border-red-300 bg-red-50 p-4">
                                      <p className="text-base">
                                        Se van a descontar {dinero(m.centavos)} de lo pagado. Esto no devuelve el dinero al banco.
                                      </p>
                                      <label className="block text-base font-semibold">
                                        ¿Por qué se anula?
                                        <input
                                          className="mt-2 min-h-12 w-full rounded-xl border-2 border-gray-400 bg-white px-3 text-base"
                                          maxLength={250}
                                          value={motivo}
                                          onChange={(e) => setMotivo(e.target.value)}
                                        />
                                      </label>
                                      <div className="flex flex-wrap gap-2">
                                        <button
                                          type="button"
                                          className={`${botonGrande} bg-red-700 text-white`}
                                          disabled={ocupado || !motivo.trim()}
                                          onClick={() => confirmarAnulacion(m)}
                                        >
                                          Confirmar anulación
                                        </button>
                                        <button
                                          type="button"
                                          className={botonSecundario}
                                          disabled={ocupado}
                                          onClick={() => setAnular(0)}
                                        >
                                          Cancelar
                                        </button>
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
