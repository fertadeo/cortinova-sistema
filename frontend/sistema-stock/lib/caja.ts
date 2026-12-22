import { useEffect, useState } from 'react';

export const apiCaja = process.env.NEXT_PUBLIC_API_URL + '/pedidos';
export const cabecerasCaja = () => ({
  'Content-Type': 'application/json',
  Authorization: 'Bearer ' + (localStorage.getItem('token') || '')
});

export function useMedios() {
  const [medios, setMedios] = useState<string[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(apiCaja + '/medios-pago', {signal:controller.signal,cache:'no-store'})
      .then(async r => {
        if (r.status === 404) return [];
        if (!r.ok) throw Error();
        return (await r.json()).medios;
      })
      .then(setMedios).catch(() => { if (!controller.signal.aborted) setMedios(null); });
    return () => controller.abort();
  }, []);
  return medios;
}

export function estadoFinanciero(saldo: number | null | undefined, pagado: number) {
  if (saldo == null) return 'Sin verificar';
  if (saldo === 0) return 'Pagado';
  return pagado > 0 ? 'Pago parcial' : 'Sin pagar';
}
