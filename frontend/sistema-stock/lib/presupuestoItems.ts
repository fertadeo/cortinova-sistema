type TelaLike = {
  nombreProducto?: string;
  nombre?: string;
} | string | null | undefined;

export const nombreTela = (tela: TelaLike): string => {
  if (!tela) return "";
  if (typeof tela === "string") return tela.trim();
  return String(tela.nombreProducto || tela.nombre || "").trim();
};

export const sistemaAdmiteTela2 = (
  sistema?: string | null,
  soporteDoble?: boolean
): boolean => {
  const sistemaLower = (sistema || "").toLowerCase();
  if (!sistemaLower) return false;
  if (sistemaLower.includes("tradicional") || sistemaLower.includes("propios")) {
    return true;
  }
  return sistemaLower.includes("roller") && Boolean(soporteDoble);
};

const CAMPOS_SNAPSHOT_PRODUCTO = [
  "id",
  "nombre",
  "descripcion",
  "precioUnitario",
  "subtotal",
  "espacio",
  "esManual",
] as const;

export const flattenDetalles = (detalles: unknown): Record<string, any> => {
  if (!detalles || typeof detalles !== "object" || Array.isArray(detalles)) {
    return {};
  }

  const actual = detalles as Record<string, any>;
  const nested =
    actual.detalles && typeof actual.detalles === "object" && !Array.isArray(actual.detalles)
      ? flattenDetalles(actual.detalles)
      : {};

  const merged: Record<string, any> = { ...nested, ...actual };
  delete merged.detalles;

  for (const campo of CAMPOS_SNAPSHOT_PRODUCTO) {
    delete merged[campo];
  }

  return merged;
};

const nombresItemsManuales = (detalles: Record<string, any>): string[] =>
  (Array.isArray(detalles.itemsManuales) ? detalles.itemsManuales : [])
    .map((item: { nombre?: string } | string) =>
      typeof item === "string" ? item : item?.nombre
    )
    .filter(Boolean) as string[];

export const construirDescripcionItem = (params: {
  sistema?: string | null;
  detalles?: Record<string, any> | null;
  tela?: TelaLike;
  descripcionActual?: string;
}): string => {
  const detalles = params.detalles || {};
  const sistema = params.sistema || detalles.sistema || "";
  const itemsManuales = nombresItemsManuales(detalles);
  const withManualItems = (base: string) =>
    itemsManuales.length > 0
      ? [base, ...itemsManuales].filter(Boolean).join(" + ")
      : base;

  if (sistema.toLowerCase().includes("dunes")) {
    const productoDunes = detalles.productoDunes;
    const telaDunes = detalles.telaDunes || detalles.tela || params.tela;
    const nombreProducto = nombreTela(productoDunes);
    const nombreTelaDunes = nombreTela(telaDunes);
    if (nombreProducto && nombreTelaDunes) {
      return withManualItems(`${nombreProducto} + ${nombreTelaDunes}`);
    }
  }

  const telaPrincipal =
    nombreTela(detalles.tela) ||
    nombreTela(params.tela) ||
    String(detalles.tipoTela || "").trim();
  const admiteTela2 = sistemaAdmiteTela2(sistema, Boolean(detalles.soporteDoble));
  const telaSecundaria = admiteTela2 ? nombreTela(detalles.tela2) : "";

  if (telaPrincipal && telaSecundaria) {
    return withManualItems(`${telaPrincipal} + ${telaSecundaria}`);
  }
  if (telaPrincipal) {
    return withManualItems(telaPrincipal);
  }

  return params.descripcionActual || "";
};

export const sanitizarDetallesItem = (
  detalles: unknown,
  sistema?: string | null
): Record<string, any> => {
  const flattened = flattenDetalles(detalles);
  const sistemaActual = sistema || flattened.sistema || "";
  const admiteTela2 = sistemaAdmiteTela2(
    sistemaActual,
    Boolean(flattened.soporteDoble)
  );

  if (!admiteTela2) {
    flattened.tela2 = null;
    flattened.multiplicadorTela2 = null;
    flattened.cantidadTelaManual2 = null;
    flattened.selectedSegundoCabezal = null;
    flattened.selectedSegundoCabezalId = null;
  }

  return flattened;
};

export const sanitizarItemTabla = <T extends {
  name?: string;
  description?: string;
  esManual?: boolean;
  detalles?: Record<string, any>;
}>(item: T): T => {
  const esManual = Boolean(item.esManual || item.detalles?.esManual);
  const sistema = item.detalles?.sistema || "";
  const detalles = sanitizarDetallesItem(item.detalles, sistema);

  if (esManual) {
    return {
      ...item,
      detalles,
    };
  }

  return {
    ...item,
    description: construirDescripcionItem({
      sistema,
      detalles,
      descripcionActual: item.description,
    }),
    detalles,
  };
};

export const leerMensajeErrorApi = async (response: Response): Promise<string> => {
  const texto = await response.text();

  if (response.status === 413 || /payload too large/i.test(texto)) {
    return "Los datos del presupuesto son demasiado grandes para actualizarlos.";
  }

  try {
    const json = JSON.parse(texto);
    const detalle = json?.error || json?.message || json?.details;
    if (typeof detalle === "string" && detalle.trim()) {
      return detalle.trim();
    }
  } catch {
    // El backend a veces responde HTML o texto plano.
  }

  const textoLimpio = texto.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (textoLimpio) {
    return textoLimpio.slice(0, 280);
  }

  return `Error HTTP ${response.status}`;
};
