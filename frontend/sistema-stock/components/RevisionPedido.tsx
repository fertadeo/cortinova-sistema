import { useMedios } from '@/lib/caja';
import { useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';

type Producto = {
  nombre: string; espacio?: string; descripcion?: string; opcion?: string;
  cantidad: number; precioUnitario: number; detalle?: string;
  ancho?: number; alto?: number; detalles?: { detalle?: string; sistema?: string };
};
type Props = {
  originales: Producto[];
  cliente: string;
  numero: string;
  presupuesto: number;
  ocupado: boolean;
  cerrar: () => void;
  confirmar: (datos: object) => Promise<void>;
};

const pesos = (n: number) => Number.isFinite(n)
  ? (n / 100).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' }) : '—';
const centavos = (s: string) => /^\d+([.,]\d{1,2})?$/.test(s)
  ? Math.round(Number(s.replace(',', '.')) * 100) : NaN;
const campo = 'block w-full rounded-lg border bg-transparent p-2 disabled:opacity-50';

export default function RevisionPedido({ originales, cliente, numero, presupuesto, ocupado, cerrar, confirmar }: Props) {
  const [editando, setEditando] = useState(false);
  const [lineas, setLineas] = useState(() => originales.map(p => ({
    incluir: true, cantidad: String(p.cantidad), detalle: p.detalles?.detalle ?? p.detalle ?? ''
  })));
  const [manual, setManual] = useState<string | null>(null);
  const { medios } = useMedios();
  const [pagos, setPagos] = useState<{valor:string; metodo:string}[]>([]);
  const [aprobado, setAprobado] = useState(false);
  const [error, setError] = useState('');
  const totalOriginal = Math.round(presupuesto * 100);
  const base = originales.reduce((s, p) => s + Math.round(p.precioUnitario * p.cantidad * 100), 0);
  const importes = lineas.map((l, i) => !l.incluir ? 0 : /^\d+$/.test(l.cantidad) && Number(l.cantidad) > 0
    ? Math.round(originales[i].precioUnitario * Number(l.cantidad) * 100) : NaN);
  const subtotal = importes.reduce((s, n) => s + n, 0);
  const sugerido = base ? Math.round(subtotal * (base - totalOriginal) / base) : 0;
  const descuento = manual === null ? sugerido : centavos(manual);
  const total = subtotal - descuento;
  const entregas = pagos.map(p => centavos(p.valor));
  const pagado = entregas.reduce((s, n) => s + n, 0);
  const aviso = !lineas.some(l => l.incluir) ? 'Seleccioná al menos un producto.'
    : !Number.isSafeInteger(subtotal) || subtotal > 9999999999 ? 'Revisá las cantidades y los precios.'
    : !Number.isSafeInteger(total) || total < 0 ? 'Revisá el descuento.'
    : entregas.some(n => !Number.isSafeInteger(n) || n <= 0) ? 'Ingresá una entrega positiva con hasta dos decimales o quitala.'
    : pagos.length && !medios ? 'No se pudieron verificar los medios de pago. Reabrí el formulario.'
    : medios?.length && pagos.some(p => !p.metodo) ? 'Seleccioná un medio para cada entrega.'
    : pagado > total ? 'Las entregas superan el total.' : '';

  function actualizar(i: number, cambios: Partial<typeof lineas[number]>) {
    setLineas(lineas.map((l, j) => i === j ? { ...l, ...cambios } : l));
    setAprobado(false);
    setError('');
  }

  async function guardar() {
    if (aviso || !aprobado || ocupado) return;
    setError('');
    try {
      await confirmar({ originales, totalOriginal, aprobado, descuento, total, entregas, metodos: pagos.map(p => p.metodo),
        lineas: lineas.map(l => l.incluir ? { cantidad: Number(l.cantidad), detalle: l.detalle } : null) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo confirmar el pedido.');
    }
  }

  return <Modal isOpen size="3xl" placement="center"
    classNames={{
      base: "mx-2 my-2 flex flex-col overflow-hidden",
      header: "shrink-0 items-center gap-2 px-4 py-2 pr-10",
      body: "min-h-0 overflow-y-auto overscroll-contain px-4 py-3",
      footer: "shrink-0 border-t border-default-200 px-3 py-2 gap-2"
    }} scrollBehavior="inside" isDismissable={!ocupado}
    onClose={() => { if (!ocupado) cerrar(); }}>
    <ModalContent style={{ maxHeight: "calc(100dvh - 2rem)" }}>
      <ModalHeader>
        <span className="flex-1 text-base">{editando ? 'Editar pedido' : 'Revisar pedido'}</span>
        <Button color="primary" variant="flat" size="sm" isDisabled={ocupado}
          onPress={() => setEditando(v => !v)}>
          {editando ? 'Ver resumen' : 'Editar pedido'}
        </Button>
      </ModalHeader>
      <ModalBody>
        <p>Presupuesto {numero}</p>
        <p><strong>{cliente}</strong> · Presupuesto original {pesos(totalOriginal)}</p>
        <p>Usá «Editar pedido» para quitar productos, ajustar cantidades o agregar observaciones. El presupuesto original se conserva.</p>
        <fieldset disabled={ocupado} className="min-w-0 space-y-3 break-words text-sm">
          {originales.map((p, i) => <div key={i} className="rounded-xl border p-3 space-y-2">
            {!editando ? <>
              <p className="font-semibold">{p.nombre} {p.espacio} {p.opcion}</p>
              <p>{lineas[i].incluir ? lineas[i].cantidad + ' × ' + pesos(Math.round(p.precioUnitario * 100)) + ' · ' + pesos(importes[i]) : 'Excluido del pedido'}</p>
              {lineas[i].incluir && lineas[i].detalle && <p>{lineas[i].detalle}</p>}
            </> : <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={lineas[i].incluir} onChange={e => actualizar(i, { incluir: e.target.checked })}/>
              {p.nombre} · {p.espacio} {p.opcion}
            </label>}
            <p>{[p.descripcion, p.detalles?.sistema, p.ancho && p.alto && `${p.ancho} × ${p.alto}`].filter(Boolean).join(' · ')}</p>
            {editando && lineas[i].incluir && <>
              <div className="flex flex-wrap items-center gap-3">
                <label>Cantidad<input className={campo + ' max-w-24'} inputMode="numeric" value={lineas[i].cantidad}
                  onChange={e => actualizar(i, { cantidad: e.target.value })}/></label>
                <span>× {pesos(Math.round(p.precioUnitario * 100))}</span>
                <strong className="ml-auto">{pesos(importes[i])}</strong>
              </div>
              <label>Observaciones para confección<textarea maxLength={2000} rows={2} className={campo}
                value={lineas[i].detalle} onChange={e => actualizar(i, { detalle: e.target.value })}/></label>
            </>}
          </div>)}
          <p>Subtotal {pesos(subtotal)}</p>
          <label className="block">Descuento en pesos {manual === null ? '(proporcional, incluye redondeo)' : '(manual)'}
            <input className={campo} inputMode="decimal" value={manual ?? (Number.isFinite(sugerido) ? String(sugerido / 100) : '')}
              onChange={e => { setManual(e.target.value); setAprobado(false); }}/>
          </label>
          {manual !== null && <Button size="sm" onPress={() => { setManual(null); setAprobado(false); }}>Usar descuento proporcional</Button>}
          {pagos.map((p, i) => <div key={i} className="flex flex-wrap items-end gap-2">
            <label>Entrega {i + 1} ($)<input className={campo} inputMode="decimal" value={p.valor}
              onChange={e => { setPagos(pagos.map((v,j) => j === i ? {...v,valor:e.target.value} : v)); setAprobado(false); }}/></label>
            {!!medios?.length && <label>Medio de pago
              <select className="block rounded-lg border p-2 bg-content1" value={p.metodo}
                onChange={e => { setPagos(pagos.map((v,j) => j === i ? {...v,metodo:e.target.value} : v)); setAprobado(false); }}>
                <option value="">Seleccionar</option>
                {medios.map(m => <option key={m}>{m}</option>)}
              </select></label>}
            <Button onPress={() => { setPagos(pagos.filter((_,j) => j !== i)); setAprobado(false); }}>Quitar</Button>
          </div>)}
          <Button variant="flat" color="primary" onPress={() => { setPagos([...pagos, {valor:'',metodo:''}]); setAprobado(false); }}>+ Agregar entrega</Button>
          <div className="rounded-xl bg-default-100 p-4 space-y-1">
            <p>Total del pedido · {pesos(total)}</p>
            <p>Pagado · {pesos(pagado)}</p>
            <p className="font-bold text-lg">Saldo pendiente · {pesos(total - pagado)}</p>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={aprobado} disabled={!!aviso}
            onChange={e => setAprobado(e.target.checked)}/>El cliente revisó y aprobó estos productos y el importe final.</label>
        </fieldset>
      </ModalBody>
      <ModalFooter className="flex-wrap" style={{ maxHeight: "35dvh", overflowY: "auto" }}>
        {(aviso || error) && <p role="alert" className="w-full text-danger">{aviso || error}</p>}
        <Button size="sm" isDisabled={ocupado} onPress={cerrar}>Cancelar</Button>
        <Button size="sm" color="primary" isLoading={ocupado} isDisabled={!aprobado || !!aviso || ocupado} onPress={guardar}>Confirmar pedido</Button>
      </ModalFooter>
    </ModalContent>
  </Modal>;
}
