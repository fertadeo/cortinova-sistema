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
  const [lineas, setLineas] = useState(() => originales.map(p => ({
    incluir: true, cantidad: String(p.cantidad), detalle: p.detalles?.detalle ?? p.detalle ?? ''
  })));
  const [manual, setManual] = useState<string | null>(null);
  const [pagos, setPagos] = useState<string[]>([]);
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
  const entregas = pagos.map(centavos);
  const pagado = entregas.reduce((s, n) => s + n, 0);
  const aviso = !lineas.some(l => l.incluir) ? 'Seleccioná al menos un producto.'
    : !Number.isSafeInteger(subtotal) || subtotal > 9999999999 ? 'Revisá las cantidades y los precios.'
    : !Number.isSafeInteger(total) || total < 0 ? 'Revisá el descuento.'
    : entregas.some(n => !Number.isSafeInteger(n) || n <= 0) ? 'Ingresá una entrega positiva con hasta dos decimales o quitala.'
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
      await confirmar({ originales, totalOriginal, aprobado, descuento, total, entregas,
        lineas: lineas.map(l => l.incluir ? { cantidad: Number(l.cantidad), detalle: l.detalle } : null) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo confirmar el pedido.');
    }
  }

  return <Modal isOpen size="3xl" scrollBehavior="inside" isDismissable={!ocupado}
    onClose={() => { if (!ocupado) cerrar(); }}>
    <ModalContent>
      <ModalHeader>Revisar pedido · {numero}</ModalHeader>
      <ModalBody>
        <p><strong>{cliente}</strong> · Presupuesto original {pesos(totalOriginal)}</p>
        <p>Revisá con el cliente qué productos acepta. Los cambios se guardarán solo en el pedido.</p>
        <fieldset disabled={ocupado} className="space-y-3 text-sm">
          {originales.map((p, i) => <div key={i} className="rounded-xl border p-3 space-y-2">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={lineas[i].incluir} onChange={e => actualizar(i, { incluir: e.target.checked })}/>
              {p.nombre} · {p.espacio} {p.opcion}
            </label>
            <p>{[p.descripcion, p.detalles?.sistema, p.ancho && p.alto && `${p.ancho} × ${p.alto}`].filter(Boolean).join(' · ')}</p>
            {lineas[i].incluir && <>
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
          {pagos.map((p, i) => <div key={i} className="flex items-end gap-2">
            <label>Entrega {i + 1} ($)<input className={campo} inputMode="decimal" value={p}
              onChange={e => { setPagos(pagos.map((v,j) => j === i ? e.target.value : v)); setAprobado(false); }}/></label>
            <Button onPress={() => { setPagos(pagos.filter((_,j) => j !== i)); setAprobado(false); }}>Quitar</Button>
          </div>)}
          <Button variant="flat" color="primary" onPress={() => { setPagos([...pagos, '']); setAprobado(false); }}>+ Agregar entrega</Button>
          <div className="rounded-xl bg-default-100 p-4 space-y-1">
            <p>Total del pedido · {pesos(total)}</p>
            <p>Pagado · {pesos(pagado)}</p>
            <p className="font-bold text-lg">Saldo pendiente · {pesos(total - pagado)}</p>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={aprobado} disabled={!!aviso}
            onChange={e => setAprobado(e.target.checked)}/>El cliente revisó y aprobó estos productos y el importe final.</label>
        </fieldset>
      </ModalBody>
      <ModalFooter className="flex-wrap">
        {(aviso || error) && <p role="alert" className="w-full text-danger">{aviso || error}</p>}
        <Button isDisabled={ocupado} onPress={cerrar}>Cancelar</Button>
        <Button color="primary" isLoading={ocupado} isDisabled={!aprobado || !!aviso || ocupado} onPress={guardar}>Confirmar pedido</Button>
      </ModalFooter>
    </ModalContent>
  </Modal>;
}
