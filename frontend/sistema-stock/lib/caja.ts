import { useCallback, useEffect, useState } from 'react';

export const apiCaja = process.env.NEXT_PUBLIC_API_URL + '/pedidos';

function leerToken(): string {
  if (typeof window === 'undefined') return '';
  const local = localStorage.getItem('token');
  if (local) return local;
  const entry = document.cookie.split('; ').find((part) => part.startsWith('token='));
  return entry ? entry.slice('token='.length) : '';
}

export const cabecerasCaja = () => ({
  'Content-Type': 'application/json',
  Authorization: 'Bearer ' + leerToken()
});

export function useMedios() {
  const [medios, setMedios] = useState<string[] | null>(null);
  const [errorMedios, setErrorMedios] = useState(false);
  const [intento, setIntento] = useState(0);

  const reintentar = useCallback(() => {
    setMedios(null);
    setErrorMedios(false);
    setIntento((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setErrorMedios(false);
    fetch(apiCaja + '/medios-pago', {
      signal: controller.signal,
      cache: 'no-store',
      headers: cabecerasCaja(),
    })
      .then(async r => {
        if (r.status === 404) return [];
        if (!r.ok) throw Error();
        const datos = await r.json();
        return Array.isArray(datos.medios) ? datos.medios : [];
      })
      .then((lista) => {
        if (!controller.signal.aborted) {
          setMedios(lista);
          setErrorMedios(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMedios(null);
          setErrorMedios(true);
        }
      });
    return () => controller.abort();
  }, [intento]);

  return { medios, errorMedios, reintentar };
}

export function estadoFinanciero(saldo: number | null | undefined, pagado: number) {
  if (saldo == null) return 'Sin verificar';
  if (saldo === 0) return 'Pagado';
  return pagado > 0 ? 'Pago parcial' : 'Sin pagar';
}

export function saldoCobrable(pedido: { saldo: number | null; total: number }) {
  return pedido.saldo === null ? pedido.total : pedido.saldo;
}

export function pedidoCobrable(pedido: { estado: string; saldo: number | null; total: number }) {
  return pedido.estado !== 'Cancelado' && saldoCobrable(pedido) > 0;
}
