'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { cabecerasCaja, pedidoCobrable, saldoCobrable, useMedios } from '@/lib/caja';

export type PedidoCobro = {
  id: number;
  numero: string;
  cliente: string;
  total: number;
  estado: string;
  pagado: number;
  saldo: number | null;
};

type Props = {
  abierto: boolean;
  cliente: string;
  pedidos: PedidoCobro[];
  pedidoInicial?: number;
  onClose: () => void;
  onRegistrado: (mensaje: string) => void;
};

const dinero = (n: number) => (n / 100).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

function importeDesdeTexto(valor: string) {
  return /^\d+([.,]\d{1,2})?$/.test(valor) ? Math.round(Number(valor.replace(',', '.')) * 100) : 0;
}

function textoDesdeCentavos(centavos: number) {
  return (centavos / 100).toFixed(2).replace('.', ',');
}

export default function RegistrarPagoCliente({
  abierto,
  cliente,
  pedidos,
  pedidoInicial,
  onClose,
  onRegistrado,
}: Props) {
  const cobrables = useMemo(() => pedidos.filter(pedidoCobrable), [pedidos]);
  const { medios, errorMedios, reintentar } = useMedios();
  const [pedidoId, setPedidoId] = useState(0);
  const [valor, setValor] = useState('');
  const [metodo, setMetodo] = useState('');
  const [verificado, setVerificado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const pedido = cobrables.find((p) => p.id === pedidoId) ?? null;
  const saldo = pedido ? saldoCobrable(pedido) : 0;
  const anterior = !!pedido && pedido.saldo === null;
  const importe = importeDesdeTexto(valor);
  const valido =
    !!pedido &&
    !!medios &&
    (!medios.length || !!metodo) &&
    importe > 0 &&
    importe <= saldo &&
    (!anterior || verificado);

  useEffect(() => {
    if (!abierto) return;
    const inicial =
      cobrables.find((p) => p.id === pedidoInicial) ??
      (cobrables.length === 1 ? cobrables[0] : null);
    setPedidoId(inicial?.id ?? 0);
    setValor(inicial ? textoDesdeCentavos(saldoCobrable(inicial)) : '');
    setMetodo('');
    setVerificado(false);
    setMensaje('');
  }, [abierto, pedidoInicial, cobrables]);

  function elegirPedido(id: number) {
    const elegido = cobrables.find((p) => p.id === id);
    setPedidoId(id);
    setValor(elegido ? textoDesdeCentavos(saldoCobrable(elegido)) : '');
    setVerificado(false);
    setMensaje('');
  }

  async function registrar() {
    if (!pedido || guardando || !valido) return;
    setGuardando(true);
    setMensaje('');
    try {
      const respuesta = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos/${pedido.id}/pagos`, {
        method: 'POST',
        headers: cabecerasCaja(),
        body: JSON.stringify({
          metodo,
          importe,
          saldoEsperado: saldo,
          sinPagosPrevios: verificado,
        }),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        setMensaje(datos.message || 'No se pudo registrar el pago.');
        return;
      }
      onRegistrado(`Pago de ${dinero(importe)} registrado a nombre de ${cliente}.`);
      onClose();
    } catch {
      setMensaje('No se recibió la confirmación. Actualizá la página y revisá el historial antes de volver a cobrar.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      isOpen={abierto}
      onClose={onClose}
      size="lg"
      placement="center"
      scrollBehavior="inside"
      classNames={{ wrapper: 'z-[70]', backdrop: 'z-[70]', base: 'z-[70]' }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col items-start gap-1">
          <span className="text-lg font-semibold">Registrar pago</span>
          <span className="text-sm font-normal text-gray-500">A nombre de {cliente}</span>
        </ModalHeader>
        <ModalBody className="gap-4">
          {!cobrables.length && (
            <p className="text-sm text-gray-600">Este cliente no tiene pedidos pendientes de cobro.</p>
          )}

          {cobrables.length > 1 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-gray-700">¿A qué pedido corresponde?</p>
              <div className="space-y-2">
                {cobrables.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => elegirPedido(p.id)}
                    className={`w-full rounded-xl border px-3 py-3 text-left transition ${
                      pedidoId === p.id
                        ? 'border-teal-500 bg-teal-50'
                        : 'border-default-200 bg-white hover:border-teal-200'
                    }`}
                  >
                    <span className="block text-sm font-semibold">Pedido #{p.id} · {p.numero}</span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {p.saldo === null ? 'Saldo sin verificar · total ' : 'Saldo pendiente · '}
                      {dinero(saldoCobrable(p))}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {pedido && (
            <>
              <div className="rounded-2xl bg-gray-50 p-4">
                <p className="text-xs uppercase tracking-wide text-gray-500">
                  {anterior ? 'Total del pedido' : 'Saldo pendiente'}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{dinero(saldo)}</p>
                <p className="mt-1 text-xs text-gray-500">Pedido #{pedido.id} · {pedido.numero}</p>
              </div>

              {anterior && (
                <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={verificado}
                    disabled={guardando}
                    onChange={(e) => setVerificado(e.target.checked)}
                  />
                  <span>
                    Confirmé que no hay otros pagos de este pedido anterior pendientes de registrar.
                    Recién ahí se puede anotar el cobro.
                  </span>
                </label>
              )}

              <div>
                <p className="mb-2 text-sm font-medium text-gray-700">¿Cómo pagó?</p>
                {!medios && !errorMedios && <p className="text-sm text-gray-500">Cargando medios de pago…</p>}
                {errorMedios && (
                  <p className="text-sm text-gray-600">
                    No se pudieron cargar los medios de pago.{' '}
                    <button type="button" className="text-teal-700 underline" onClick={reintentar}>
                      Reintentar
                    </button>
                  </p>
                )}
                {!!medios?.length && (
                  <div className="flex flex-wrap gap-2">
                    {medios.map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={guardando}
                        onClick={() => setMetodo(m)}
                        className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                          metodo === m ? 'bg-teal-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <label className="block text-sm font-medium text-gray-700">
                ¿Cuánto entrega?
                <input
                  className="mt-2 w-full rounded-xl border border-default-300 bg-white px-3 py-3 text-lg tabular-nums"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={valor}
                  disabled={guardando}
                  onChange={(e) => {
                    setValor(e.target.value);
                    setMensaje('');
                  }}
                />
              </label>
              <Button
                variant="flat"
                isDisabled={guardando}
                onPress={() => {
                  setValor(textoDesdeCentavos(saldo));
                  setMensaje('');
                }}
              >
                Cobrar el saldo completo
              </Button>
              {valor && (
                <p className="text-sm text-gray-600">
                  {importe <= 0
                    ? 'Ingresá un importe positivo con hasta dos decimales.'
                    : importe > saldo
                      ? 'El pago supera el saldo pendiente.'
                      : `Después de este pago quedarían ${dinero(saldo - importe)}.`}
                </p>
              )}
            </>
          )}

          {mensaje && (
            <p role="status" className="text-sm text-rose-600">
              {mensaje}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onPress={onClose} isDisabled={guardando}>
            Cancelar
          </Button>
          <Button color="primary" isLoading={guardando} isDisabled={!valido || guardando} onPress={registrar}>
            Confirmar pago{importe > 0 ? ` de ${dinero(importe)}` : ''}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
