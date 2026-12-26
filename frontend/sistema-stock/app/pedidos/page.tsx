"use client"
import "@/styles/globals.css"
import { cabecerasCaja, estadoFinanciero, useMedios } from '@/lib/caja';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Table, TableHeader, TableColumn, TableBody, TableRow, TableCell, Chip, Input, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem, Button, Tooltip, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";
import { PedidoEstado, estadoColors } from "@/types/pedido";
import { jsPDF } from "jspdf";
import { buildPedidoPdfFileName, downloadJsPdf } from "@/lib/pdfDownload";
import Notification from "@/components/notification";

const pesos = (importe: number) => Number(importe).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });

interface Pedido {
  total: number;
  id: number;
  fecha_pedido: string;
  fecha_entrega: string | null;
  estado: PedidoEstado;
  presupuesto_id: number;
  pedido_json: {
    numeroPresupuesto: string;
    pagos?: { importe: number; fecha: string; tipo?: string; metodo?: string; anulacion?: string }[];
    pagado?: number;
    saldo?: number;
    productos: Array<{
      nombre: string;
      cantidad: number;
      detalles: {
        sistema: string;
      };
    }>;
  };
  cliente: {
    nombre: string;
    telefono: string;
  };
}

interface ProduccionModalProps {
  isOpen: boolean;
  onClose: () => void;
  pedido: Pedido;
  onConfirm: (fechaEntrega: Date) => void;
}

const ProduccionModal = ({ isOpen, onClose, pedido, onConfirm }: ProduccionModalProps) => {
  // Calcular la fecha por defecto (30 días después de la fecha del pedido)
  const fechaPorDefecto = new Date(pedido.fecha_pedido);
  fechaPorDefecto.setDate(fechaPorDefecto.getDate() + 30);
  
  const [fechaEntrega, setFechaEntrega] = useState<string>(
    fechaPorDefecto.toISOString().split('T')[0]
  );

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      size="full"
      className="md:!max-w-2xl max-h-screen"
      classNames={{ wrapper: "z-[70]", backdrop: "z-[70]", base: "z-[70]" }}
    >
      <ModalContent className="max-h-screen">
        <ModalHeader className="text-lg md:text-xl">Llevar pedido a producción</ModalHeader>
        <ModalBody className="overflow-y-auto max-h-[calc(100vh-120px)]">
          <div className="space-y-6">
            {/* Información General */}
            <div className="p-3 bg-gray-50 dark:bg-dark-card rounded-lg md:p-4">
              <h3 className="mb-3 text-base font-semibold md:text-lg">Resumen del Pedido</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="text-sm md:text-base">
                  <span className="font-medium">N° Pedido:</span> {pedido.pedido_json.numeroPresupuesto}
                </div>
                <div className="text-sm md:text-base">
                  <span className="font-medium">Cliente:</span> {pedido.cliente.nombre}
                </div>
                <div className="text-sm md:text-base">
                  <span className="font-medium">Sistema:</span> {pedido.pedido_json.productos[0]?.detalles?.sistema || 'N/A'}
                </div>
              </div>
            </div>

            {/* Especificaciones */}
            <div className="overflow-y-auto max-h-[30vh] md:max-h-[40vh]">
              <h3 className="sticky top-0 py-2 text-base font-semibold bg-white dark:bg-dark-card md:text-lg">
                Especificaciones
              </h3>
              <div className="space-y-4">
                {pedido.pedido_json.productos.map((producto, index) => {
                  // Validar que el producto tenga detalles
                  if (!producto || !producto.detalles) {
                    console.warn(`Producto ${index + 1} sin detalles válidos:`, producto);
                    return null; // No renderizar este producto
                  }
                  
                  return (
                  <div key={index} className="p-3 rounded-lg border md:p-4">
                    <div className="text-sm font-medium md:text-base">{producto.nombre}</div>
                    <div className="mt-2 space-y-2 text-sm">
                      <div className="flex items-center">
                        <span className="font-medium">Cantidad:</span>
                        <span className="ml-2">{producto.cantidad}</span>
                      </div>
                        {Object.entries(formatearDetallesSegunSistema(producto.detalles || {})).map(([key, value]) => (
                        <div key={key} className="flex flex-wrap">
                          <span className="font-medium">{key}:</span>
                          <span className="ml-2">
                            {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            {/* Fecha de Entrega */}
            <div className="mt-4">
              <label 
                htmlFor="fechaEntrega" 
                className="block mb-2 text-sm font-medium text-gray-700 dark:text-dark-text md:text-base"
              >
                Fecha de Entrega Estimada
              </label>
              <Input
                id="fechaEntrega"
                type="date"
                value={fechaEntrega}
                onChange={(e) => setFechaEntrega(e.target.value)}
                min={new Date().toISOString().split('T')[0]}
                isRequired
                className="w-full"
              />
            </div>
          </div>
        </ModalBody>
        <ModalFooter className="flex flex-col gap-2 md:flex-row">
          <Button 
            color="danger" 
            variant="light" 
            onPress={onClose}
            className="w-full md:w-auto"
          >
            Cancelar
          </Button>
          <Button 
            color="primary" 
            onPress={() => onConfirm(new Date(fechaEntrega))}
            isDisabled={!fechaEntrega}
            className="w-full md:w-auto"
          >
            Confirmar y llevar a producción
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

function CobrarPedido({ pedido, actualizar }: {
  pedido: Pedido;
  actualizar: (datos: Pedido['pedido_json']) => void;
}) {
  const [valor, setValor] = useState('');
  const [verificado, setVerificado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const { medios, errorMedios, reintentar } = useMedios();
  const [metodo,setMetodo] = useState('');
  const anterior = pedido.pedido_json.pagos == null;
  const saldo = Math.round(Number(pedido.pedido_json.saldo ?? pedido.total) * 100);
  const importe = /^\d+([.,]\d{1,2})?$/.test(valor) ? Math.round(Number(valor.replace(',', '.')) * 100) : 0;
  const valido = !!medios && (!medios.length || !!metodo) && importe > 0 && importe <= saldo && (!anterior || verificado);

  async function registrar() {
    if (guardando || !valido) return;
    setGuardando(true);
    setMensaje('');
    try {
      const respuesta = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos/${pedido.id}/pagos`, {
        method: 'POST', headers: cabecerasCaja(),
        body: JSON.stringify({ metodo, importe, saldoEsperado: saldo, sinPagosPrevios: verificado })
      });
      const datos = await respuesta.json();
      if (datos.pedido_json) {
        actualizar(datos.pedido_json);
        setValor('');
      }
      setMensaje(respuesta.ok ? 'Pago registrado.' : datos.message || 'No se pudo registrar el pago.');
    } catch {
      setMensaje('No se recibió la confirmación. Actualizá la página y revisá el historial antes de volver a cobrar.');
    } finally {
      setGuardando(false);
    }
  }

  if (pedido.estado === PedidoEstado.CANCELADO) return null;
  return <div className="pt-2 text-sm space-y-2">
    {saldo > 0 && <>
      {anterior && <label className="flex items-center gap-2">
        <input type="checkbox" checked={verificado} disabled={guardando}
          onChange={e => setVerificado(e.target.checked)} />
        Verifiqué que no hay otros pagos pendientes de registrar para este pedido anterior.
      </label>}
      <div className="flex flex-wrap items-end gap-2">
        {!medios && !errorMedios && <p>Cargando medios de pago…</p>}
        {errorMedios && <p>No se pudieron cargar los medios de pago. <button type="button" className="text-primary underline" onClick={reintentar}>Reintentar</button></p>}
        {!!medios?.length && <label>Medio de pago
          <select disabled={guardando} className="block rounded-lg bg-content1 border p-2" value={metodo}
            onChange={e=>setMetodo(e.target.value)}>
            <option value="">Seleccionar</option>
            {medios.map(m=><option key={m}>{m}</option>)}
          </select></label>}
        <label>Importe del pago ($)
          <input className="block rounded-lg border bg-transparent p-2" inputMode="decimal"
            placeholder="0,00" value={valor} disabled={guardando}
            onChange={e => { setValor(e.target.value); setMensaje(''); }} />
        </label>
        <Button variant="flat" isDisabled={guardando} onPress={() => {
          setValor((saldo / 100).toFixed(2).replace('.', ',')); setMensaje('');
        }}>Usar saldo total</Button>
        <Button color="primary" isLoading={guardando} isDisabled={!valido || guardando}
          onPress={registrar}>Registrar pago</Button>
      </div>
      {valor && <p>{importe <= 0 ? 'Ingresá un importe positivo con hasta dos decimales.'
        : importe > saldo ? 'El pago supera el saldo pendiente.'
        : 'Saldo después del pago · ' + pesos((saldo - importe) / 100)}</p>}
    </>}
    {mensaje && <p role="status">{mensaje}</p>}
  </div>;
}

interface DetalleModalProps {
  actualizarPago: (datos: Pedido['pedido_json']) => void;
  isOpen: boolean;
  onClose: () => void;
  pedido: Pedido;
  onMarcarComoListo: (pedido: Pedido) => void;
  onMarcarComoEntregado: (pedido: Pedido) => void;
}

const DetalleModal = ({ actualizarPago, isOpen, onClose, pedido, onMarcarComoListo, onMarcarComoEntregado }: DetalleModalProps) => {
  // Función para formatear detalles específicamente para el PDF de confección
  const formatearDetallesParaConfeccion = (detalles: any) => {
    // Validar que detalles no sea undefined o null
    if (!detalles) {
      return { '❌ Error': 'Detalles no disponibles' };
    }
    
    const info: { [key: string]: any } = {};
    
    // Cantidad (siempre presente)
    info['Cantidad'] = detalles.cantidad || 1;
    
    // Medidas (prioritario para producción)
    if (detalles.ancho && detalles.alto && detalles.ancho > 0 && detalles.alto > 0) {
      info['Medidas'] = `${detalles.ancho} × ${detalles.alto} cm`;
    } else if (detalles.ancho && detalles.ancho > 0) {
      // Si solo hay ancho, mostrar solo ancho
      info['Ancho'] = `${detalles.ancho} cm`;
    } else if (detalles.alto && detalles.alto > 0) {
      // Si solo hay alto, mostrar solo alto
      info['Alto'] = `${detalles.alto} cm`;
    }
    
    // Sistema
    if (detalles?.sistema) {
      info['Sistema'] = detalles.sistema;
    }
    
         // Tipo de apertura específico para Dunes
     if (detalles.sistema?.toLowerCase().includes('dunes')) {
       if (detalles.tipoApertura) {
         if (detalles.tipoApertura === 'cadena_cordon') {
           info['Tipo de Apertura'] = 'Apertura con Cadena y Cordón';
         } else if (detalles.tipoApertura === 'baston') {
           info['Tipo de Apertura'] = 'Apertura con Bastón';
         }
       } else if (detalles.productoDunes?.nombreProducto) {
         if (detalles.productoDunes.nombreProducto.toLowerCase().includes('cadena')) {
           info['Tipo de Apertura'] = 'Apertura con Cadena y Cordón';
         } else if (detalles.productoDunes.nombreProducto.toLowerCase().includes('baston')) {
           info['Tipo de Apertura'] = 'Apertura con Bastón';
         }
       }
       
       // Agregar campos específicos de Dunes al PDF
       if (detalles.colorSistema) {
         info['Color Sistema'] = detalles.colorSistema;
       }
       if (detalles.ladoComando) {
         info['Lado Comando'] = detalles.ladoComando;
       }
       if (detalles.ladoApertura) {
         info['Lado Apertura'] = detalles.ladoApertura;
       }
       
       // Información del producto y tela específica de Dunes
       if (detalles.productoDunes?.nombreProducto) {
         info['Sistema'] = detalles.productoDunes.nombreProducto;
       }
       if (detalles.telaDunes?.nombreProducto) {
         info['Tela'] = detalles.telaDunes.nombreProducto;
       }
     }
    
    // Tela
    if (detalles.tipoTela) {
      info['Tela'] = detalles.tipoTela;
      
      // Mostrar información específica de tela tradicional si está disponible
      if (detalles.multiplicadorTela && detalles.metrosTotalesTela) {
        info['Multiplicador de tela'] = `x${detalles.multiplicadorTela}`;
        info['Metros totales de tela'] = `${detalles.metrosTotalesTela.toFixed(2)} metros`;
      }
    }
    
    // Confección (detectar por accesorios)
    if (detalles.accesoriosAdicionales?.length > 0) {
      const tieneRiel = detalles.accesoriosAdicionales.some((acc: any) => 
        acc.nombreProducto?.toLowerCase().includes('riel')
      );
      const tieneBarral = detalles.accesoriosAdicionales.some((acc: any) => 
        acc.nombreProducto?.toLowerCase().includes('barral')
      );
      
      if (tieneRiel) {
        info['Confección'] = 'CON RIEL';
      } else if (tieneBarral) {
        info['Confección'] = 'CON BARRAL';
      } else {
        info['Confección'] = 'SIN SISTEMA';
      }
    }
    
         // Accesorios adicionales (sin precios)
     if (detalles.accesoriosAdicionales?.length > 0) {
       const accesoriosDetallados = detalles.accesoriosAdicionales.map((acc: any) => {
         if (typeof acc === 'string') {
           return acc;
         }
         
         const cantidad = acc.cantidad || acc._cantidad || 1;
         return `${acc.nombreProducto} (x${cantidad})`;
       });
       
       info['Accesorios adicionales'] = accesoriosDetallados;
     }

     if (detalles.itemsManuales?.length > 0) {
       info['Ítems manuales'] = detalles.itemsManuales.map((item: any) => {
         if (typeof item === 'string') return item;
         const precio = Number(item.precio);
         return Number.isFinite(precio)
           ? `${item.nombre} ($${precio.toLocaleString('es-AR')})`
           : item.nombre;
       });
     }
    
         // Observaciones
     if (detalles.detalle?.trim()) {
       info['Observaciones'] = detalles.detalle;
     }
     
     // Información de colocación
     if (detalles.incluirColocacion === true || detalles.incluirColocacion === 'true') {
       info['Colocación'] = 'Incluida';
     }
    
    return info;
  };

  const handlePrintPDF = () => {
    const doc = new jsPDF();
    
    // Encabezado
    doc.setFontSize(20);
    doc.text(`Pedido: ${pedido.pedido_json.numeroPresupuesto}`, 20, 20);
    
    // Información del cliente
    doc.setFontSize(12);
    doc.text(`Cliente: ${pedido.cliente.nombre}`, 20, 40);
    doc.text(`Fecha: ${new Date(pedido.fecha_pedido).toLocaleDateString('es-AR')}`, 20, 50);
    doc.text(`Fecha de entrega: ${pedido.fecha_entrega ? new Date(pedido.fecha_entrega).toLocaleDateString('es-AR') : 'No especificada'}`, 20, 60);
    
    // Productos
    let yPos = 80;
    pedido.pedido_json.productos.forEach((producto, index) => {
       // Validar que el producto tenga detalles
       if (!producto || !producto.detalles) {
         console.warn(`Producto ${index + 1} sin detalles válidos:`, producto);
         return; // Saltar este producto
       }
      doc.setFontSize(14);
      doc.text(`Producto ${index + 1}: ${producto.nombre}`, 20, yPos);
      yPos += 10;
      
      // Detalles del producto formateados para confección
       const detallesFormateados = formatearDetallesParaConfeccion(producto.detalles || {});
      Object.entries(detallesFormateados).forEach(([key, value]) => {
        doc.setFontSize(12);
        
        if ((key === 'Accesorios adicionales' || key === 'Ítems manuales') && Array.isArray(value)) {
          // Para accesorios adicionales, mostrar en lista
          doc.text(`- ${key}:`, 30, yPos);
          yPos += 6;
          
          value.forEach((accesorio: string) => {
            doc.text(`  • ${accesorio}`, 40, yPos);
            yPos += 6;
          });
        } else {
          // Para otros campos, mostrar normalmente
          doc.text(`- ${key}: ${String(value)}`, 30, yPos);
          yPos += 8;
        }
      });
      
      yPos += 15; // Espacio entre productos
    });
    
    downloadJsPdf(doc, buildPedidoPdfFileName(pedido.pedido_json?.numeroPresupuesto));
  };

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      size="full"
      scrollBehavior="inside"
      className="md:!max-w-3xl max-h-screen"
      classNames={{ wrapper: "z-[70]", backdrop: "z-[70]", base: "z-[70]" }}
    >
              <ModalContent className="max-h-screen">
          <ModalHeader className="text-lg md:text-xl">Detalles del Pedido</ModalHeader>
          <ModalBody className="overflow-y-auto max-h-[calc(100vh-120px)]">
            <div className="space-y-6">
            {/* Información General */}
            <div className="p-3 bg-gray-50 dark:bg-dark-card rounded-lg md:p-4">
              <h3 className="mb-3 text-base font-semibold md:text-lg">Información General</h3>
              <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2 md:text-base">
                <div><span className="font-medium">N° Pedido:</span> {pedido.pedido_json.numeroPresupuesto}</div>
                <div><span className="font-medium">Cliente:</span> {pedido.cliente.nombre}</div>
                <div><span className="font-medium">Fecha:</span> {new Date(pedido.fecha_pedido).toLocaleDateString('es-AR')}</div>
                <div>
                  <span className="font-medium">Fecha de entrega:</span> {
                    pedido.fecha_entrega 
                      ? new Date(pedido.fecha_entrega).toLocaleDateString('es-AR')
                      : 'No especificada'
                  }
                </div>
                <div><span className="font-medium">Estado:</span> {pedido.estado}</div>
              </div>
            </div>

            <section className="p-4 rounded-xl bg-default-100 space-y-1">
              <h3 className="font-semibold">Pagos del pedido</h3>
              <p>Total · {pesos(pedido.total)}</p>
              {pedido.pedido_json.pagos ? <>
                {pedido.pedido_json.pagos.map((pago, i) => (
                  <p key={i}>{pago.tipo || 'Entrega'} {i + 1} · {new Date(pago.fecha).toLocaleString('es-AR', {timeZone:'America/Argentina/Buenos_Aires',hourCycle:'h23'})} · {pesos(pago.importe)} · {pago.metodo || 'Sin registrar'} {pago.anulacion && ' · ANULADO'}</p>
                ))}
                <p>Pagado · {pesos(pedido.pedido_json.pagado ?? 0)}</p>
                <p className="font-semibold">Saldo pendiente · {pesos(pedido.pedido_json.saldo ?? pedido.total)}</p>
              </> : <p>Sin información de pagos.</p>}
              <a className="block text-primary underline" href={'/pedidos/cuentas?pedido='+pedido.id}>Comprobantes y anulaciones</a>
              <CobrarPedido pedido={pedido} actualizar={actualizarPago} />
            </section>

            {/* Productos */}
            <div>
              <h3 className="mb-3 text-base font-semibold md:text-lg">Productos</h3>
              <div className="space-y-4">
                {pedido.pedido_json.productos.map((producto, index) => {
                  // Validar que el producto tenga detalles
                  if (!producto || !producto.detalles) {
                    console.warn(`Producto ${index + 1} sin detalles válidos:`, producto);
                    return null; // No renderizar este producto
                  }
                  
                  return (
                  <div key={index} className="p-3 rounded-lg border md:p-4">
                    <div className="text-base font-medium md:text-lg">{producto.nombre}</div>
                    <div className="mt-3 space-y-3">
                      <div className="text-sm md:text-base">
                        <span className="font-medium">Cantidad:</span> {producto.cantidad}
                      </div>
                        <div className="p-3 bg-gray-50 dark:bg-dark-card rounded">
                        <div className="mb-2 text-sm font-medium md:text-base">Especificaciones:</div>
                          {Object.entries(formatearDetallesSegunSistema(producto.detalles || {})).map(([key, value]) => (
                          <div key={key} className="text-sm md:text-base">
                            <span className="font-medium">{key}:</span> {
                              typeof value === 'object' ? JSON.stringify(value) : String(value)
                            }
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalBody>
        <ModalFooter className="flex flex-col gap-2 md:flex-row">
          {pedido.estado === PedidoEstado.EN_PRODUCCION && (
            <Button 
              color="success"
              variant="solid"
              onPress={() => {
                onMarcarComoListo(pedido);
                onClose();
              }}
              className="w-full md:w-auto"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="mr-2 w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
              </svg>
              Avisar que el pedido está listo
            </Button>
          )}
          {pedido.estado === PedidoEstado.LISTO_ENTREGA && (
            <>
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    isIconOnly
                    size="sm"
                    color="success"
                    variant="light"
                  >
                    <svg height="20" width="20" version="1.1" id="Capa_1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 58 58">
                      <g>
                        <path fill="#2CB742" d="M0,58l4.988-14.963C2.457,38.78,1,33.812,1,28.5C1,12.76,13.76,0,29.5,0S58,12.76,58,28.5
                          S45.24,57,29.5,57c-4.789,0-9.299-1.187-13.26-3.273L0,58z"/>
                        <path fill="#FFFFFF" d="M47.683,37.985c-1.316-2.487-6.169-5.331-6.169-5.331c-1.098-0.626-2.423-0.696-3.049,0.42
                          c0,0-1.577,1.891-1.978,2.163c-1.832,1.241-3.529,1.193-5.242-0.52l-3.981-3.981l-3.981-3.981c-1.713-1.713-1.761-3.41-0.52-5.242
                          c0.272-0.401,2.163-1.978,2.163-1.978c1.116-0.627,1.046-1.951,0.42-3.049c0,0-2.844-4.853-5.331-6.169
                          c-1.058-0.56-2.357-0.364-3.203,0.482l-1.758,1.758c-5.577,5.577-2.831,11.873,2.746,17.45l5.097,5.097l5.097,5.097
                          c5.577,5.577,11.873,8.323,17.45,2.746l1.758-1.758C48.048,40.341,48.243,39.042,47.683,37.985z"/>
                      </g>
                    </svg>
                  </Button>
                </DropdownTrigger>
                <DropdownMenu 
                  aria-label="Opciones de WhatsApp"
                  onAction={(key) => {
                    const mensaje = key === "retiro" 
                      ? `Hola ${pedido.cliente.nombre}! Queremos avisarte que tu pedido N° ${pedido.pedido_json.numeroPresupuesto}, está listo para retirar en local`
                      : `Hola ${pedido.cliente.nombre}, queremos avisarte que tu pedido está listo y podemos comenzar a coordinar el día de colocación.`;
                    
                    // Formatear el número de teléfono (eliminar espacios, guiones y asegurarse que empiece con el código de país)
                    const telefono = pedido.cliente.telefono
                      .replace(/\D/g, '') // Eliminar todo lo que no sea número
                      .replace(/^0/, '') // Eliminar el 0 inicial si existe
                      .replace(/^15/, '') // Eliminar el 15 inicial si existe
                      .replace(/^54/, ''); // Eliminar el 54 inicial si existe
                    
                    window.open(`https://wa.me/54${telefono}?text=${encodeURIComponent(mensaje)}`, '_blank');
                  }}
                >
                  <DropdownItem key="retiro">
                    Avisar para retiro en local
                  </DropdownItem>
                  <DropdownItem key="colocacion">
                    Coordinar colocación
                  </DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </>
          )}
          <Button 
            color="primary" 
            variant="light" 
            onPress={handlePrintPDF}
            className="w-full md:w-auto"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="mr-2 w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" />
            </svg>
            Imprimir PDF
          </Button>
          {pedido.estado === PedidoEstado.LISTO_ENTREGA && (
            <Button 
              color="success" 
              className="w-full md:w-auto"
              onPress={() => onMarcarComoEntregado(pedido)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="mr-2 w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
              Marcar como Entregado
            </Button>
          )}
          <Button 
            color="danger" 
            variant="light" 
            onPress={onClose}
            className="w-full md:w-auto"
          >
            Cerrar
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

// Función optimizada para confección - solo muestra detalles relevantes y no vacíos
const formatearDetallesSegunSistema = (detalles: any) => {
  // Validar que detalles no sea undefined o null
  if (!detalles) {
    return { '❌ Error': 'Detalles no disponibles' };
  }
  
  const sistema = detalles.sistema?.toLowerCase() || '';
  const info: { [key: string]: any } = {};
  
  // Función auxiliar para validar si un valor es relevante
  const esValorRelevante = (valor: any): boolean => {
    if (valor === null || valor === undefined) return false;
    if (typeof valor === 'string') return valor.trim() !== '';
    if (typeof valor === 'number') return valor > 0;
    if (typeof valor === 'boolean') return valor === true;
    if (Array.isArray(valor)) return valor.length > 0;
    return true;
  };
  
  // 📐 MEDIDAS (Prioritario para producción)
  if (esValorRelevante(detalles.ancho) && esValorRelevante(detalles.alto)) {
    info['📐 Medidas'] = `${detalles.ancho} × ${detalles.alto} cm`;
  } else if (esValorRelevante(detalles.ancho)) {
    info['📐 Ancho'] = `${detalles.ancho} cm`;
  } else if (esValorRelevante(detalles.alto)) {
    info['📐 Alto'] = `${detalles.alto} cm`;
  }
  
  // 🏷️ SISTEMA (solo si no es vacío)
  if (esValorRelevante(detalles.sistema)) {
    info['🏷️ Sistema'] = detalles.sistema;
  }
  
  // 🧵 TELA/MATERIAL
  if (esValorRelevante(detalles.tipoTela)) {
    info['🧵 Tela'] = detalles.tipoTela;
    
    // Mostrar información específica de tela tradicional si está disponible
    if (esValorRelevante(detalles.multiplicadorTela) && esValorRelevante(detalles.metrosTotalesTela)) {
      info['📏 Multiplicador de tela'] = `x${detalles.multiplicadorTela}`;
      info['📐 Metros totales de tela'] = `${detalles.metrosTotalesTela.toFixed(2)} metros`;
    }
  }
  
  // ⚙️ CONFIGURACIÓN ESPECÍFICA POR SISTEMA
  if (sistema.includes('roller')) {
    // === CORTINA ROLLER ===
    if (esValorRelevante(detalles.colorSistema)) {
      info['🎨 Color sistema'] = detalles.colorSistema;
    }
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
    if (esValorRelevante(detalles.caidaPorDelante) && detalles.caidaPorDelante !== 'No') {
      info['📍 Caída por delante'] = `✅ ${detalles.caidaPorDelante}`;
    }
    if (detalles.soporteIntermedio === true) {
      info['🔧 Soporte intermedio'] = '✅ SÍ';
    }
    if (detalles.soporteDoble === true) {
      info['🔧 Soporte doble'] = '✅ SÍ';
    }
    
  } else if (sistema.includes('tradicional') || sistema.includes('propios')) {
    // === CORTINA TRADICIONAL ===
    
    // Detectar tipo de confección por los accesorios
    if (esValorRelevante(detalles.accesoriosAdicionales)) {
      const tieneRiel = detalles.accesoriosAdicionales.some((acc: any) => 
        acc.nombreProducto?.toLowerCase().includes('riel')
      );
      const tieneBarral = detalles.accesoriosAdicionales.some((acc: any) => 
        acc.nombreProducto?.toLowerCase().includes('barral')
      );
      
      if (tieneRiel) {
        info['🔨 Confección'] = '🚇 CON RIEL';
      } else if (tieneBarral) {
        info['🔨 Confección'] = '🥢 CON BARRAL';
      } else {
        info['🔨 Confección'] = '📐 SIN SISTEMA';
      }
    }
    
    // Información de caída por delante
    if (esValorRelevante(detalles.caidaPorDelante) && detalles.caidaPorDelante !== 'No') {
      info['📍 Caída por delante'] = `✅ ${detalles.caidaPorDelante}`;
    }
    
  } else if (sistema.includes('barcelona') || sistema.includes('bandas')) {
    // === BANDAS VERTICALES ===
    if (esValorRelevante(detalles.colorSistema)) {
      info['🎨 Color sistema'] = detalles.colorSistema;
    }
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
    
  } else if (sistema.includes('dubai')) {
    // === DUBAI ===
    if (esValorRelevante(detalles.colorSistema)) {
      info['🎨 Color sistema'] = detalles.colorSistema;
    }
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
    if (esValorRelevante(detalles.caidaPorDelante) && detalles.caidaPorDelante !== 'No') {
      info['📍 Caída por delante'] = `✅ ${detalles.caidaPorDelante}`;
    }
    if (detalles.soporteIntermedio === true) {
      info['🔧 Soporte intermedio'] = '✅ SÍ';
    }
    
  } else if (sistema.includes('dunes')) {
    // === DUNES ===
    // Tipo de apertura (prioritario para Dunes)
    if (esValorRelevante(detalles.tipoApertura)) {
      if (detalles.tipoApertura === 'cadena_cordon') {
        info['🔧 Tipo de Apertura'] = 'Apertura con Cadena y Cordón';
      } else if (detalles.tipoApertura === 'baston') {
        info['🔧 Tipo de Apertura'] = 'Apertura con Bastón';
      }
    }
    
    // También verificar por el nombre del producto si no está el tipoApertura
    if (esValorRelevante(detalles.productoDunes?.nombreProducto)) {
      if (detalles.productoDunes.nombreProducto.toLowerCase().includes('cadena')) {
        info['🔧 Tipo de Apertura'] = 'Apertura con Cadena y Cordón';
      } else if (detalles.productoDunes.nombreProducto.toLowerCase().includes('baston')) {
        info['🔧 Tipo de Apertura'] = 'Apertura con Bastón';
      }
    }
    
    if (esValorRelevante(detalles.colorSistema)) {
      info['🎨 Color sistema'] = detalles.colorSistema;
    }
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
    if (esValorRelevante(detalles.ladoApertura)) {
      info['🎛️ Lado Apertura'] = `Lado ${detalles.ladoApertura}`;
    }
    
  } else if (sistema.includes('romana')) {
    // === ROMANA ===
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
    
  } else {
    // === OTROS SISTEMAS (Fit, Venecianas, etc.) ===
    if (esValorRelevante(detalles.colorSistema)) {
      info['🎨 Color'] = detalles.colorSistema;
    }
    if (esValorRelevante(detalles.ladoComando)) {
      info['🎛️ Comando'] = `Lado ${detalles.ladoComando}`;
    }
  }
  
  // 🛠️ ACCESORIOS INCLUIDOS
  if (esValorRelevante(detalles.accesorios)) {
    info['🛠️ Accesorios incluidos'] = detalles.accesorios.join(', ');
  }
  
  // 🛠️ ACCESORIOS ADICIONALES (con cantidades, sin precios)
  if (esValorRelevante(detalles.accesoriosAdicionales)) {
    const accesoriosDetallados = detalles.accesoriosAdicionales.map((acc: any) => {
      if (typeof acc === 'string') {
        return acc;
      }
      
      const cantidad = acc.cantidad || acc._cantidad || 1;
      return `${acc.nombreProducto} (x${cantidad})`;
    });
    
    info['🛠️ Accesorios adicionales'] = accesoriosDetallados.join(', ');
  }

  if (esValorRelevante(detalles.itemsManuales)) {
    const itemsManualesDetallados = detalles.itemsManuales.map((item: any) => {
      if (typeof item === 'string') return item;
      return item.nombre;
    }).filter(Boolean);
    if (itemsManualesDetallados.length > 0) {
      info['🧾 Ítems manuales'] = itemsManualesDetallados.join(', ');
    }
  }
  
  // 📝 DETALLES E INSTRUCCIONES ESPECIALES
  if (esValorRelevante(detalles.detalle)) {
    info['📝 Observaciones'] = detalles.detalle;
  }
  
  // 🏗️ INFORMACIÓN DE COLOCACIÓN
  if (detalles.incluirColocacion === true || detalles.incluirColocacion === 'true') {
    info['🏗️ Colocación'] = '✅ Incluida';
  } else if (esValorRelevante(detalles.colocacion) && detalles.colocacion !== 'false' && detalles.colocacion !== false) {
    info['🏗️ Colocación'] = detalles.colocacion;
  }
  
  return info;
};

const SearchIcon = () => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    fill="none" 
    viewBox="0 0 24 24" 
    strokeWidth="1.5" 
    stroke="currentColor" 
    className="w-4 h-4"
  >
    <path 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" 
    />
  </svg>
);

function PedidosPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pedidoQuery = Number(searchParams.get('pedido')) || 0;
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterValue, setFilterValue] = useState("");
  const [selectedEstado, setSelectedEstado] = useState<string>("todos");
  const [selectedPedido, setSelectedPedido] = useState<Pedido | null>(null);
  const [isProduccionModalOpen, setIsProduccionModalOpen] = useState(false);
  const [isDetalleModalOpen, setIsDetalleModalOpen] = useState(false);
  const [selectedPedidoDetalle, setSelectedPedidoDetalle] = useState<Pedido | null>(null);
  const [notificationDismissed, setNotificationDismissed] = useState(false);

  useEffect(() => {
    const fetchPedidos = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos`);
        if (!response.ok) throw new Error('Error al cargar pedidos');
        
        const data = await response.json();
        const pedidosData = data.data || [];
        setPedidos(pedidosData);
      } catch (error) {
        console.error("Error fetching pedidos:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPedidos();
  }, []);

  useEffect(() => {
    if (!pedidoQuery || !pedidos.length) return;
    const detalle = pedidos.find((p) => p.id === pedidoQuery);
    if (detalle) {
      setSelectedPedidoDetalle(detalle);
      setIsDetalleModalOpen(true);
    }
  }, [pedidoQuery, pedidos]);

  const cerrarDetalle = () => {
    setIsDetalleModalOpen(false);
    setSelectedPedidoDetalle(null);
    if (pedidoQuery) router.replace('/pedidos');
  };

  // Calcular pedidos atrasados y nuevos
  const pedidosAtrasados = pedidos.filter(pedido => {
    if (pedido.estado === PedidoEstado.EN_PRODUCCION && pedido.fecha_entrega) {
      const fechaEntrega = new Date(pedido.fecha_entrega);
      const hoy = new Date();
      return fechaEntrega < hoy;
    }
    return false;
  }).length;

  const pedidosNuevos = pedidos.filter(pedido => 
    pedido.estado === PedidoEstado.CONFIRMADO
  ).length;

  const filteredPedidos = pedidos.filter((pedido) => {
    const searchTerm = filterValue.toLowerCase();
    const sistema = pedido.pedido_json.productos[0]?.detalles?.sistema;
    
    const matchesSearch = 
      pedido.pedido_json.numeroPresupuesto.toLowerCase().includes(searchTerm) ||
      pedido.cliente.nombre.toLowerCase().includes(searchTerm) ||
      (sistema && sistema.toLowerCase().includes(searchTerm));
    
    const matchesEstado = selectedEstado === "todos" || pedido.estado === selectedEstado;
    
    return matchesSearch && matchesEstado;
  });

  const handleLlevarAProduccion = async (fechaEntrega: Date) => {
    if (!selectedPedido) return;

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos/${selectedPedido.presupuesto_id}/estado-entrega`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          estado: PedidoEstado.EN_PRODUCCION,
          fechaEntrega: fechaEntrega.toISOString().split('T')[0]
        }),
      });

      if (!response.ok) throw new Error('Error al actualizar el pedido');

      const data = await response.json();
      
      if (data.success) {
        // Actualizar la lista de pedidos
        setPedidos(prev => prev.map(pedido =>
          pedido.id === selectedPedido.id 
            ? { ...pedido, estado: PedidoEstado.EN_PRODUCCION, fecha_entrega: fechaEntrega.toISOString() }
            : pedido
        ));

        setIsProduccionModalOpen(false);
        setSelectedPedido(null);
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleMarcarComoListo = async (pedido: Pedido) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos/${pedido.presupuesto_id}/estado-entrega`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          estado: PedidoEstado.LISTO_ENTREGA,
          fechaEntrega: pedido.fecha_entrega
        }),
      });

      if (!response.ok) throw new Error('Error al actualizar el pedido');

      const data = await response.json();
      
      if (data.success) {
        // Actualizar la lista de pedidos
        setPedidos(prev => prev.map(p =>
          p.id === pedido.id 
            ? { ...p, estado: PedidoEstado.LISTO_ENTREGA }
            : p
        ));
        
        cerrarDetalle();
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  const handleMarcarComoEntregado = async (pedido: Pedido) => {
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/pedidos/${pedido.presupuesto_id}/estado-entrega`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          estado: PedidoEstado.ENTREGADO,
          fechaEntrega: pedido.fecha_entrega
        }),
      });

      if (!response.ok) throw new Error('Error al actualizar el pedido');

      const data = await response.json();
      
      if (data.success) {
        // Actualizar la lista de pedidos
        setPedidos(prev => prev.map(p =>
          p.id === pedido.id 
            ? { ...p, estado: PedidoEstado.ENTREGADO }
            : p
        ));
        
        cerrarDetalle();
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <div>Cargando...</div>;

  return (
    <div className="p-4 z-[20]">
      {/* Notificación de alertas */}
      {!notificationDismissed && (
        <Notification
          pedidosAtrasados={pedidosAtrasados}
          pedidosNuevos={pedidosNuevos}
          onDismiss={() => setNotificationDismissed(true)}
        />
      )}
             <div className="flex items-center justify-between mb-6">
         <h1 className="text-2xl font-bold">Pedidos</h1>
         <a href="/pedidos/cuentas" className="text-primary underline">Cuentas corrientes</a>
         {(pedidosAtrasados > 0 || pedidosNuevos > 0) && (
           <div className="flex items-center space-x-4">
             {pedidosAtrasados > 0 && (
               <div className="flex items-center space-x-2 px-3 py-1 bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-400 rounded-full">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                   <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                 </svg>
                 <span className="text-sm font-medium">{pedidosAtrasados} atrasado{pedidosAtrasados > 1 ? 's' : ''}</span>
               </div>
             )}
             {pedidosNuevos > 0 && (
               <div className="flex items-center space-x-2 px-3 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-400 rounded-full">
                 <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                   <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                 </svg>
                 <span className="text-sm font-medium">{pedidosNuevos} nuevo{pedidosNuevos > 1 ? 's' : ''}</span>
               </div>
             )}
           </div>
         )}
       </div>
             <div className="p-4 mb-4 bg-white dark:bg-dark-card rounded-lg shadow-sm">
        <div className="flex gap-4 justify-between items-center">
           {/* Botón para reactivar notificaciones */}
           {(pedidosAtrasados > 0 || pedidosNuevos > 0) && notificationDismissed && (
             <Button
               color="warning"
               variant="flat"
               size="sm"
               onPress={() => setNotificationDismissed(false)}
               className="flex items-center space-x-2"
             >
               <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-5 5v-5zM4.19 4.19A4 4 0 0 0 4 6v6a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V6a4 4 0 0 0-4-4H6a4 4 0 0 0-2.81 1.19z" />
               </svg>
               <span>
                 {pedidosAtrasados > 0 && `${pedidosAtrasados} atrasado${pedidosAtrasados > 1 ? 's' : ''}`}
                 {pedidosAtrasados > 0 && pedidosNuevos > 0 && ' • '}
                 {pedidosNuevos > 0 && `${pedidosNuevos} nuevo${pedidosNuevos > 1 ? 's' : ''}`}
               </span>
             </Button>
           )}
          <div className="w-96">
            <Input
              isClearable
              className="w-full"
              placeholder="Buscar por N° pedido, cliente, sistema..."
              startContent={<SearchIcon />}
              value={filterValue}
              onValueChange={setFilterValue}
            />
          </div>
          
          <Dropdown>
            <DropdownTrigger>
              <Button 
                variant="flat" 
                className="capitalize"
              >
                Estado: {selectedEstado === "todos" ? "Todos" : selectedEstado}
              </Button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label="Filtrar por estado"
              onAction={(key) => setSelectedEstado(key as string)}
              selectedKeys={new Set([selectedEstado])}
            >
              <>
                <DropdownItem key="todos">Todos</DropdownItem>
                {Object.values(PedidoEstado).map((estado) => (
                  <DropdownItem key={estado} textValue={estado}>
                    {estado}
                  </DropdownItem>
                ))}
              </>
            </DropdownMenu>
          </Dropdown>
        </div>
      </div>
      <Table aria-label="Tabla de pedidos">
        <TableHeader>
          <TableColumn>N° PEDIDO</TableColumn>
          <TableColumn>FECHA</TableColumn>
          <TableColumn>FECHA ENTREGA</TableColumn>
          <TableColumn>CLIENTE</TableColumn>
          <TableColumn>SISTEMA</TableColumn>
          <TableColumn>NOTIFICACIÓN</TableColumn>
          <TableColumn>ESTADO</TableColumn>
          <TableColumn>OPCIONES</TableColumn>
        </TableHeader>
        <TableBody emptyContent="No hay pedidos que coincidan con la búsqueda">
          {filteredPedidos.map((pedido) => (
            <TableRow key={pedido.id}>
              <TableCell>
                {pedido.pedido_json.numeroPresupuesto}
                {pedido.pedido_json.saldo != null && <p className="text-xs">
                  {estadoFinanciero(pedido.pedido_json.saldo,pedido.pedido_json.pagado ?? 0)}
                  {pedido.pedido_json.saldo > 0 && ' · Saldo ' + pesos(pedido.pedido_json.saldo)}
                </p>}
              </TableCell>
              <TableCell>
                {new Date(pedido.fecha_pedido).toLocaleDateString('es-AR')}
              </TableCell>
              <TableCell>
                 <div className="flex items-center space-x-2">
                   <span>
                {pedido.fecha_entrega 
                  ? new Date(pedido.fecha_entrega).toLocaleDateString('es-AR')
                  : new Date(new Date(pedido.fecha_pedido).getTime() + (15 * 24 * 60 * 60 * 1000)).toLocaleDateString('es-AR')
                }
                   </span>
                   {pedido.estado === PedidoEstado.EN_PRODUCCION && pedido.fecha_entrega && new Date(pedido.fecha_entrega) < new Date() && (
                     <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-red-800 bg-red-100 dark:text-red-400 dark:bg-red-900/30 rounded-full">
                       <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
                         <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                       </svg>
                       Atrasado
                     </span>
                   )}
                 </div>
              </TableCell>
              <TableCell>{pedido.cliente.nombre}</TableCell>
              <TableCell>
                 {pedido.pedido_json.productos[0]?.detalles?.sistema || 'N/A'}
              </TableCell>
              <TableCell>
                {pedido.estado === PedidoEstado.CONFIRMADO && (
                   <div className="px-3 py-2 text-sm text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 rounded-md">
                    ¡Tenés un pedido pendiente de producción!
                  </div>
                )}
              </TableCell>
              <TableCell>
                <Chip
                  color={estadoColors[pedido.estado as PedidoEstado] as "danger" | "default" | "primary" | "secondary" | "success" | "warning" | undefined}
                  variant="flat"
                  size="sm"
                >
                  {pedido.estado}
                </Chip>
              </TableCell>
              <TableCell>
                <div className="flex gap-2">
                  {pedido.estado === PedidoEstado.EN_PRODUCCION && (
                    <Tooltip content="Marcar como listo para entrega">
                      <Button
                        isIconOnly
                        size="sm"
                        color="success"
                        variant="light"
                        onPress={() => handleMarcarComoListo(pedido)}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />
                        </svg>
                      </Button>
                    </Tooltip>
                  )}
                  {pedido.estado === PedidoEstado.LISTO_ENTREGA ? (
                    <>
                      <Dropdown>
                        <DropdownTrigger>
                          <Button
                            isIconOnly
                            size="sm"
                            color="success"
                            variant="light"
                          >
                            <svg height="20" width="20" version="1.1" id="Capa_1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 58 58">
                              <g>
                                <path fill="#2CB742" d="M0,58l4.988-14.963C2.457,38.78,1,33.812,1,28.5C1,12.76,13.76,0,29.5,0S58,12.76,58,28.5
                                  S45.24,57,29.5,57c-4.789,0-9.299-1.187-13.26-3.273L0,58z"/>
                                <path fill="#FFFFFF" d="M47.683,37.985c-1.316-2.487-6.169-5.331-6.169-5.331c-1.098-0.626-2.423-0.696-3.049,0.42
                                  c0,0-1.577,1.891-1.978,2.163c-1.832,1.241-3.529,1.193-5.242-0.52l-3.981-3.981l-3.981-3.981c-1.713-1.713-1.761-3.41-0.52-5.242
                                  c0.272-0.401,2.163-1.978,2.163-1.978c1.116-0.627,1.046-1.951,0.42-3.049c0,0-2.844-4.853-5.331-6.169
                                  c-1.058-0.56-2.357-0.364-3.203,0.482l-1.758,1.758c-5.577,5.577-2.831,11.873,2.746,17.45l5.097,5.097l5.097,5.097
                                  c5.577,5.577,11.873,8.323,17.45,2.746l1.758-1.758C48.048,40.341,48.243,39.042,47.683,37.985z"/>
                              </g>
                            </svg>
                          </Button>
                        </DropdownTrigger>
                        <DropdownMenu 
                          aria-label="Opciones de WhatsApp"
                          onAction={(key) => {
                            const mensaje = key === "retiro" 
                              ? `Hola ${pedido.cliente.nombre}! Queremos avisarte que tu pedido N° ${pedido.pedido_json.numeroPresupuesto}, está listo para retirar en local`
                              : `Hola ${pedido.cliente.nombre}, queremos avisarte que tu pedido está listo y podemos comenzar a coordinar el día de colocación.`;
                            
                            // Formatear el número de teléfono (eliminar espacios, guiones y asegurarse que empiece con el código de país)
                            const telefono = pedido.cliente.telefono
                              .replace(/\D/g, '') // Eliminar todo lo que no sea número
                              .replace(/^0/, '') // Eliminar el 0 inicial si existe
                              .replace(/^15/, '') // Eliminar el 15 inicial si existe
                              .replace(/^54/, ''); // Eliminar el 54 inicial si existe
                            
                            window.open(`https://wa.me/54${telefono}?text=${encodeURIComponent(mensaje)}`, '_blank');
                          }}
                        >
                          <DropdownItem key="retiro">
                            Avisar para retiro en local
                          </DropdownItem>
                          <DropdownItem key="colocacion">
                            Coordinar colocación
                          </DropdownItem>
                        </DropdownMenu>
                      </Dropdown>
                    </>
                  ) : pedido.estado === PedidoEstado.CONFIRMADO && (
                    <Tooltip content="Llevar a producción">
                      <Button
                        isIconOnly
                        size="sm"
                        color="secondary"
                        variant="light"
                        onPress={() => {
                          setSelectedPedido(pedido);
                          setIsProduccionModalOpen(true);
                        }}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                        </svg>
                      </Button>
                    </Tooltip>
                  )}
                  <Tooltip content="Ver detalles y pagos">
                    <Button 
                      isIconOnly 
                      size="sm" 
                      variant="light" 
                      onPress={() => {
                        setSelectedPedidoDetalle(pedido);
                        setIsDetalleModalOpen(true);
                      }}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                      </svg>
                    </Button>
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {selectedPedido && (
        <ProduccionModal
          isOpen={isProduccionModalOpen}
          onClose={() => {
            setIsProduccionModalOpen(false);
            setSelectedPedido(null);
          }}
          pedido={selectedPedido}
          onConfirm={handleLlevarAProduccion}
        />
      )}
      {selectedPedidoDetalle && isDetalleModalOpen && (
        <DetalleModal
          isOpen={isDetalleModalOpen}
          onClose={cerrarDetalle}
          pedido={selectedPedidoDetalle}
          actualizarPago={datos => {
            const aplicar = (p: Pedido) => p.id === selectedPedidoDetalle.id
              ? { ...p, pedido_json: datos } : p;
            setPedidos(prev => prev.map(aplicar));
            setSelectedPedidoDetalle(prev => prev && aplicar(prev));
          }}
          onMarcarComoListo={handleMarcarComoListo}
          onMarcarComoEntregado={handleMarcarComoEntregado}
        />
      )}
    </div>
  );
}

export default function PedidosRoute() {
  return (
    <Suspense fallback={<div>Cargando...</div>}>
      <PedidosPage />
    </Suspense>
  );
}