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
      onRegistrado(`Listo. Se registró el pago de ${dinero(importe)} de ${cliente}.`);
      onClose();
    } catch {
      setMensaje('No se recibió la confirmación. Actualizá la página y revisá los pagos antes de volver a cobrar.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      isOpen={abierto}
      onClose={onClose}
      size="2xl"
      placement="center"
      scrollBehavior="inside"
      classNames={{ wrapper: 'z-[70]', backdrop: 'z-[70]', base: 'z-[70]' }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col items-start gap-1 pb-2">
          <span className="text-2xl font-bold text-gray-900">Registrar pago de {cliente}</span>
        </ModalHeader>
        <ModalBody className="gap-5 text-base text-gray-900">
          {!cobrables.length && (
            <p className="text-lg">Este cliente no tiene nada para cobrar.</p>
          )}

          {cobrables.length > 1 && (
            <div className="space-y-3">
              <p className="text-lg font-semibold">¿Qué pedido está pagando?</p>
              <div className="space-y-2">
                {cobrables.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => elegirPedido(p.id)}
                    className={`w-full rounded-xl border-2 px-4 py-4 text-left ${
                      pedidoId === p.id
                        ? 'border-teal-700 bg-teal-50'
                        : 'border-gray-300 bg-white'
                    }`}
                  >
                    <span className="block text-lg font-bold">Pedido #{p.id}</span>
                    <span className="mt-1 block text-base text-gray-800">
                      {p.saldo === null
                        ? `Pedido anterior · total ${dinero(saldoCobrable(p))}`
                        : `Falta pagar ${dinero(saldoCobrable(p))}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {pedido && (
            <>
              <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4">
                <p className="text-base font-semibold text-gray-800">
                  {anterior ? 'Total del pedido' : 'Falta pagar'}
                </p>
                <p className="mt-1 text-3xl font-bold tabular-nums text-gray-900">{dinero(saldo)}</p>
                <p className="mt-1 text-base text-gray-800">Pedido #{pedido.id}</p>
              </div>

              {anterior && (
                <label className="flex items-start gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-base text-gray-900">
                  <input
                    type="checkbox"
                    className="mt-1 h-5 w-5"
                    checked={verificado}
                    disabled={guardando}
                    onChange={(e) => setVerificado(e.target.checked)}
                  />
                  <span>
                    Este es un pedido anterior. Confirmá que ya revisaste si hubo pagos antes de anotar este cobro.
                  </span>
                </label>
              )}

              <div>
                <p className="mb-3 text-lg font-semibold">¿Cómo pagó?</p>
                {!medios && !errorMedios && <p className="text-base text-gray-800">Cargando formas de pago…</p>}
                {errorMedios && (
                  <div className="space-y-2">
                    <p className="text-base text-gray-900">No se pudieron cargar las formas de pago.</p>
                    <Button size="lg" variant="bordered" onPress={reintentar}>Reintentar</Button>
                  </div>
                )}
                {!!medios?.length && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {medios.map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={guardando}
                        onClick={() => setMetodo(m)}
                        className={`min-h-14 rounded-xl border-2 px-4 py-3 text-lg font-semibold ${
                          metodo === m
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-gray-300 bg-white text-gray-900'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <label className="block text-lg font-semibold text-gray-900">
                ¿Cuánto pagó?
                <input
                  className="mt-2 w-full rounded-xl border-2 border-gray-300 bg-white px-4 py-4 text-2xl tabular-nums text-gray-900"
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
              <button
                type="button"
                disabled={guardando}
                onClick={() => {
                  setValor(textoDesdeCentavos(saldo));
                  setMensaje('');
                }}
                className="min-h-12 rounded-xl border-2 border-gray-300 bg-white px-4 py-3 text-base font-semibold text-gray-900"
              >
                Poner el total que falta
              </button>
              {valor && (
                <p className="text-base text-gray-900">
                  {importe <= 0
                    ? 'Escribí un importe mayor a cero.'
                    : importe > saldo
                      ? 'Ese importe es mayor a lo que falta pagar.'
                      : `Después de este pago faltarían ${dinero(saldo - importe)}.`}
                </p>
              )}
            </>
          )}

          {mensaje && (
            <p role="status" className="text-base font-semibold text-red-700">
              {mensaje}
            </p>
          )}
        </ModalBody>
        <ModalFooter className="gap-3">
          <Button size="lg" variant="bordered" className="min-h-12 text-base font-semibold" onPress={onClose} isDisabled={guardando}>
            Cancelar
          </Button>
          <Button
            size="lg"
            color="primary"
            className="min-h-12 bg-teal-700 text-base font-semibold"
            isLoading={guardando}
            isDisabled={!valido || guardando}
            onPress={registrar}
          >
            Confirmar pago
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
