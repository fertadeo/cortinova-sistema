'use client';
import '@/styles/globals.css';
import { useEffect, useState } from 'react';
import { evaluateSession } from '@/lib/session';
import { apiCaja, cabecerasCaja, estadoFinanciero } from '@/lib/caja';

type Pedido = {id:number; numero:string; clienteid:number; cliente:string; total:number; estado:string; pagado:number; saldo:number|null};
type Pago = {id:number; pedido_id:number; fecha:string; centavos:number; metodo:string; tipo:string;
  recibido_por:string|null; anulacion:string|null; anulado_por:string|null; motivo:string|null};
type Datos = {pedidos:Pedido[]; pagos:Pago[]; anterior?:boolean};

// Durante el despliegue del VPS solo se leen los importes ya registrados en pedidos.
async function consultarAnterior():Promise<Datos> {
  const r=await fetch(apiCaja,{cache:'no-store'});
  if(r.status===404) return {pedidos:[],pagos:[],anterior:true};
  if(!r.ok) throw Error('No se pudo consultar el historial anterior.');
  const {data}=await r.json();
  const pedidos:Pedido[]=[];
  const pagos:Pago[]=[];
  for(const p of data) {
    const json=p.pedido_json;
    const total=Math.round(Number(p.total)*100);
    const pagado=Math.round(Number(json.pagado??0)*100);
    pedidos.push({id:p.id,numero:json.numeroPresupuesto,cliente:p.cliente.nombre,clienteid:p.clienteid,
      estado:p.estado,total,pagado,saldo:json.saldo==null ? null : Math.round(Number(json.saldo)*100)});
    for(const [i,m] of (json.pagos??[]).entries()) {
      pagos.push({id:i+1,pedido_id:p.id,fecha:m.fecha,centavos:Math.round(m.importe*100),
        tipo:m.tipo||'Entrega',metodo:m.metodo||'Sin registrar',recibido_por:null,
        anulacion:m.anulacion??null,anulado_por:null,motivo:null});
    }
  }
  return {pedidos,pagos,anterior:true};
}
const zona = 'America/Argentina/Buenos_Aires';
const fecha = (s:string) => new Date(s).toLocaleString('es-AR',{timeZone:zona,hourCycle:'h23'});
const dia = (s:string) => new Date(s).toLocaleDateString('sv-SE',{timeZone:zona});
const dinero = (n:number|null) => n===null ? 'Sin verificar' : (n/100).toLocaleString('es-AR',{style:'currency',currency:'ARS'});
const campo='rounded-lg border border-default-300 bg-content1 px-3 py-2';
const boton='rounded-lg bg-primary text-white px-4 py-2 text-sm disabled:opacity-50';
const panel='rounded-xl bg-content1 shadow-sm border border-default-200 p-4';

async function comprobante(p:Pedido, pago:Pago) {
  const {jsPDF} = await import('jspdf');
  const doc = new jsPDF();
  doc.setFillColor(21,48,67);
  doc.rect(0,0,210,40,'F');
  doc.setTextColor(255).setFontSize(19).text('CORTINOVA',18,19);
  doc.setFontSize(12).text('Comprobante de pago Nº '+pago.id,18,30);
  doc.setTextColor(28,45,60).setFontSize(12);
  let y=56;
  for (const linea of ['Cliente · '+p.cliente,'Pedido #'+p.id+' · '+(p.numero||''), 'Fecha · '+fecha(pago.fecha),
    'Medio de pago · '+pago.metodo, 'Recibió · '+(pago.recibido_por||'Sin registrar')]) {
    const partes=doc.splitTextToSize(linea,170);
    doc.text(partes,18,y);
    y+=partes.length*6+5;
  }
  doc.setFontSize(18).text('Importe · '+dinero(pago.centavos).replace(/\s/g,' '),18,y+6);
  if (pago.anulacion) {
    doc.setTextColor(180,40,40).setFontSize(13).text('ANULADO · '+fecha(pago.anulacion),18,y+22);
    doc.setFontSize(10).text(doc.splitTextToSize((pago.anulado_por||'')+' · '+pago.motivo,170),18,y+32);
  }
  doc.setTextColor(75).setFontSize(10).text('Comprobante interno de pago. No válido como factura.',18,275);
  doc.save('Cortinova-pago-'+pago.id+'.pdf');
}

export default function Cuentas() {
  const [datos,setDatos]=useState<Datos>();
  const [error,setError]=useState('');
  const [aviso,setAviso]=useState('');
  const [busqueda,setBusqueda]=useState('');
  const [soloDeuda,setSoloDeuda]=useState(false);
  const [seleccion,setSeleccion]=useState(0);
  const [periodo,setPeriodo]=useState('día');
  const [desde,setDesde]=useState('');
  const [anular,setAnular]=useState(0);
  const [motivo,setMotivo]=useState('');
  const [ocupado,setOcupado]=useState(false);

  async function cargar() {
    setError('');
    try {
      if(evaluateSession()!=='valid') throw Error('Iniciá sesión para consultar las cuentas.');
      const r=await fetch(apiCaja+'/cuentas',{headers:cabecerasCaja(),cache:'no-store'});
      if(r.status===404) { setDatos(await consultarAnterior()); return; }
      if(r.status===401) throw Error('Volvé a iniciar sesión para consultar los movimientos.');
      if(!r.ok) throw Error('No se pudo actualizar la cuenta.');
      setDatos(await r.json());
    } catch(e) {
      setDatos(undefined);
      setError(e instanceof Error?e.message:'No se pudo consultar la cuenta.');
    }
  }
  useEffect(()=>{
    setDesde(dia(new Date().toISOString()));
    setSeleccion(Number(new URLSearchParams(window.location.search).get('pedido'))||0);
    cargar();
  },[]);

  async function confirmarAnulacion(pago:Pago) {
    if(!motivo.trim()||ocupado) return;
    setOcupado(true);
    try {
      const r=await fetch(apiCaja+'/'+pago.pedido_id+'/pagos/'+pago.id+'/anular',{
        method:'POST',headers:cabecerasCaja(),body:JSON.stringify({motivo})
      });
      const respuesta=await r.json();
      setAviso(r.ok?'Pago #'+pago.id+' anulado. Saldo actualizado.':respuesta.message);
    } catch {
      setAviso('Verificá el historial antes de reintentar la anulación.');
    } finally {
      setAnular(0);setMotivo('');
      await cargar();
      setOcupado(false);
    }
  }

  if(!datos) return <div className={panel}>
    {error || 'Cargando cuentas…'}
    {error && <div className="mt-3 flex flex-wrap gap-4"><a href="/pedidos">Volver a pedidos</a>
      <a href="/">Iniciar sesión</a><button onClick={cargar}>Reintentar</button></div>}
  </div>;

  const cuentas=new Map<number,{nombre:string;deuda:number;pendientes:number;pedidos:Pedido[]}>();
  for(const p of datos.pedidos) {
    const c=cuentas.get(p.clienteid) ?? {nombre:p.cliente,deuda:0,pendientes:0,pedidos:[] as Pedido[]};
    c.pedidos.push(p);
    if(p.estado!=='Cancelado') {
      if(p.saldo===null) c.pendientes++;
      else c.deuda+=p.saldo;
    }
    cuentas.set(p.clienteid,c);
  }
  const todas=Array.from(cuentas.values()).sort((a,b)=>b.deuda-a.deuda);
  const visibles=todas.filter(c=>(!soloDeuda||c.deuda>0) &&
    c.nombre.toLowerCase().includes(busqueda.toLowerCase()) && (!seleccion||c.pedidos.some(p=>p.id===seleccion)));
  const filtro=periodo==='día'?desde:desde.slice(0,7);
  const ingresos=new Map<string,{cobros:number;anulaciones:number}>();
  const porPedido=new Map<number,Pago[]>();
  let bruto=0, bajas=0;
  for(const pago of datos.pagos) {
    const lista=porPedido.get(pago.pedido_id) ?? [];
    lista.push(pago);
    porPedido.set(pago.pedido_id,lista);
    const linea=ingresos.get(pago.metodo) ?? {cobros:0,anulaciones:0};
    if(filtro && dia(pago.fecha).startsWith(filtro)) {
      linea.cobros+=pago.centavos;
      bruto+=pago.centavos;
    }
    if(filtro && pago.anulacion && dia(pago.anulacion).startsWith(filtro)) {
      linea.anulaciones+=pago.centavos;
      bajas+=pago.centavos;
    }
    if(linea.cobros || linea.anulaciones) ingresos.set(pago.metodo,linea);
  }
  return <div className="mx-auto max-w-6xl space-y-5 pb-12 text-foreground">
    <header className="flex flex-wrap justify-between items-center gap-3">
      <h1 className="text-2xl font-bold">Cuentas corrientes</h1>
      <button className={campo} onClick={cargar}>Actualizar</button>
    </header>
    {datos.anterior && <p className={panel}>Historial anterior. El registro de medios, los comprobantes numerados y las anulaciones se habilitarán al actualizar el servidor.</p>}
    <section className="grid gap-3 md:grid-cols-3">
      <div className={panel}>Deuda verificada<p className="text-xl font-bold">{dinero(todas.reduce((s,c)=>s+c.deuda,0))}</p></div>
      <div className={panel}>Clientes con deuda<p className="text-xl font-bold">{todas.filter(c=>c.deuda>0).length}</p></div>
      <div className={panel}>Pedidos sin verificar<p className="text-xl font-bold">{todas.reduce((s,c)=>s+c.pendientes,0)}</p></div>
    </section>
    <section className={panel+' space-y-3'}>
      <div className="flex flex-wrap gap-2 items-center">
        <h2 className="font-semibold mr-auto">Ingresos netos · {dinero(bruto-bajas)}</h2>
        <select aria-label="Período" className={campo} value={periodo} onChange={e=>setPeriodo(e.target.value)}>
          <option value="día">Diario</option><option value="mes">Mensual</option>
        </select>
        <input aria-label="Fecha del reporte" className={campo} type={periodo==='día'?'date':'month'} value={filtro}
          onChange={e=>{if(e.target.value)setDesde(e.target.value+(periodo==='mes'?'-01':''))}}/>
      </div>
      <div className="overflow-auto"><table className="w-full text-sm text-right whitespace-nowrap">
        <thead><tr><th className="text-left">Medio</th><th>Cobros</th><th>Anulaciones</th><th>Neto</th></tr></thead>
        <tbody>{Array.from(ingresos).map(([medio,m])=><tr key={medio}><td className="text-left py-2">{medio}</td>
          <td className="pl-3">{dinero(m.cobros)}</td><td className="pl-3">{dinero(m.anulaciones)}</td><td className="pl-3">{dinero(m.cobros-m.anulaciones)}</td></tr>)}</tbody>
        <tfoot><tr className="border-t font-semibold"><td className="text-left">Total</td><td>{dinero(bruto)}</td><td>{dinero(bajas)}</td><td>{dinero(bruto-bajas)}</td></tr></tfoot>
      </table></div>
      <p className="text-xs">Hora argentina. Las anulaciones se descuentan el día que se registran. El reporte incluye a todos los clientes.</p>
    </section>
    <div className="flex flex-wrap gap-4 items-center">
      <input className={campo} placeholder="Buscar cliente" aria-label="Buscar cliente" value={busqueda} onChange={e=>setBusqueda(e.target.value)}/>
      <label><input type="checkbox" checked={soloDeuda} onChange={e=>setSoloDeuda(e.target.checked)}/> Solo deudores</label>
      {!!seleccion && <button className={campo} onClick={()=>setSeleccion(0)}>Ver todas las cuentas</button>}
    </div>
    <p className="text-sm">La deuda excluye pedidos cancelados y saldos sin verificar. Incluye pedidos entregados con saldo pendiente.</p>
    {aviso && <p role="status" className={panel}>{aviso}</p>}
    {!visibles.length && <p>No hay cuentas para esta selección.</p>}
    {visibles.map(c=><details key={c.pedidos[0].clienteid} className={panel} open={seleccion?true:undefined}>
      <summary className="cursor-pointer font-semibold">{c.nombre} · Deuda {dinero(c.deuda)} {c.pendientes>0 && ' · Sin verificar '+c.pendientes}</summary>
      {c.pedidos.filter(p=>!seleccion||p.id===seleccion).map(p=><article key={p.id} className="border-t mt-4 pt-3 space-y-2 text-sm">
        <h3 className="font-semibold">Pedido #{p.id} · {p.numero} · {p.estado} · {estadoFinanciero(p.saldo,p.pagado)}</h3>
        <p>Total {dinero(p.total)} · Pagado {dinero(p.saldo===null?null:p.pagado)} · Saldo {dinero(p.saldo)}</p>
        <a className="text-primary underline" href={'/pedidos?pedido='+p.id}>Ver pedido y registrar pago</a>
        {(porPedido.get(p.id)||[]).map(m=><div key={m.id} className="rounded-lg p-3 bg-default-100 space-y-2">
          <p>#{m.id} · {fecha(m.fecha)} · {m.metodo} · <b>{dinero(m.centavos)}</b> · Recibió {m.recibido_por||'Sin registrar'}</p>
          {m.anulacion && <p className="text-danger">Anulado el {fecha(m.anulacion)} por {m.anulado_por} · {m.motivo}</p>}
          {!datos.anterior && <button className="underline mr-5" onClick={()=>comprobante(p,m)}>Comprobante PDF</button>}
          {!datos.anterior && !m.anulacion && anular!==m.id && <button disabled={ocupado} className="text-danger" onClick={()=>{setAnular(m.id);setMotivo('');setAviso('')}}>Anular pago</button>}
          {anular===m.id && <div className="space-y-2">
            <p>Se descontarán {dinero(m.centavos)} de lo pagado. Esta acción no realiza una devolución bancaria.</p>
            <input className={campo+' w-full'} aria-label="Motivo de anulación" placeholder="Motivo de anulación" maxLength={250} value={motivo} onChange={e=>setMotivo(e.target.value)}/>
            <button className={boton+' bg-danger'} disabled={ocupado||!motivo.trim()} onClick={()=>confirmarAnulacion(m)}>Confirmar anulación</button>
            <button disabled={ocupado} className="ml-4" onClick={()=>setAnular(0)}>Cancelar</button>
          </div>}
        </div>)}
      </article>)}
    </details>)}
  </div>;
}
