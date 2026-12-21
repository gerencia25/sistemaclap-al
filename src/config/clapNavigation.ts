export type DepartmentCode =
  | "JD"
  | "SC"
  | "DF"
  | "DC"
  | "DD"
  | "DT"
  | "DO"
  | "AL"
  | "TH"
  | "CO";

export type NavigationItemType =
  | "home"
  | "department"
  | "section"
  | "page";

export type NavigationStatus = "active" | "construction";

export type ClapNavigationItem = {
  id: string;
  code: string;
  label: string;
  shortLabel?: string;
  href: string;
  parentId: string | null;

  departmentCode: DepartmentCode | null;

  type: NavigationItemType;
  status: NavigationStatus;

  permission?: string;
  description?: string;
};

export const CLAP_NAVIGATION: ClapNavigationItem[] = [
  {
    id: "inicio",
    code: "INICIO",
    label: "Inicio",
    href: "/",
    parentId: null,
    departmentCode: null,
    type: "home",
    status: "active",
  },

  {
    id: "jd",
    code: "JD",
    label: "Junta Directiva",
    href: "/junta-directiva",
    parentId: "inicio",
    departmentCode: "JD",
    type: "department",
    status: "construction",
    permission: "JD_VIEW",
    description:
      "Gestión de solicitudes y procesos correspondientes a Junta Directiva.",
  },

  {
    id: "sc",
    code: "SC",
    label: "Sistema de Gestión de la Calidad",
    shortLabel: "Calidad",
    href: "/sistema-gestion-calidad",
    parentId: "inicio",
    departmentCode: "SC",
    type: "department",
    status: "active",
    permission: "SC_VIEW",
    description:
      "Gestión documental, codificación y administración del Sistema de Gestión de la Calidad.",
  },

  {
    id: "sc-caracterizacion-procedimiento",
    code: "CP",
    label: "Caracterización y procedimiento",
    href: "/sistema-gestion-calidad/caracterizacion-procedimiento",
    parentId: "sc",
    departmentCode: "SC",
    type: "page",
    status: "active",
    permission: "SC_VIEW",
    description:
      "Documentos oficiales de caracterización y procedimiento del Sistema de Gestión de la Calidad.",
  },

  {
    id: "sc-codificacion",
    code: "COD",
    label: "Codificación",
    href: "/sistema-gestion-calidad/codificacion",
    parentId: "sc",
    departmentCode: "SC",
    type: "page",
    status: "active",
    permission: "CODIFICACION_VIEW",
    description:
      "Gestión de solicitudes de código, creación y administración del maestro de productos.",
  },

  {
    id: "sc-mapa-maestro-codificacion",
    code: "MC",
    label: "Mapa maestro de codificación",
    href: "/sistema-gestion-calidad/mapa-maestro-codificacion",
    parentId: "sc",
    departmentCode: "SC",
    type: "page",
    status: "active",
    permission: "CODIFICACION_VIEW",
    description:
      "Consulta oficial de categorías, grupos, subgrupos, clasificaciones y estructuras de código vigentes en CLAP.",
  },


  {
    id: "sc-codificacion-maestro-productos",
    code: "MP",
    label: "Maestro de productos",
    href: "/sistema-gestion-calidad/codificacion/maestro-productos",
    parentId: "sc-codificacion",
    departmentCode: "SC",
    type: "page",
    status: "active",
    permission: "CODIFICACION_VIEW",
    description:
      "Consulta del maestro oficial de productos creados mediante el proceso de codificación.",
  },

  {
    id: "sc-codificacion-crear-codigo",
    code: "CC",
    label: "Crear código",
    href: "/sistema-gestion-calidad/codificacion/crear-codigo",
    parentId: "sc-codificacion",
    departmentCode: "SC",
    type: "page",
    status: "active",
    permission: "CODIFICACION_CREATE_PRODUCT",
    description:
      "Atención de solicitudes aprobadas para creación segura de códigos y productos.",
  },

  {
    id: "df",
    code: "DF",
    label: "Dirección Financiera",
    href: "/direccion-financiera",
    parentId: "inicio",
    departmentCode: "DF",
    type: "department",
    status: "active",
    permission: "FINANCIERA_VIEW",
    description:
      "Gestión financiera, aprobaciones y procesos administrativos.",
  },

  {
    id: "df-facturacion-cartera",
    code: "FC",
    label: "Facturación y cartera",
    href: "/direccion-financiera/facturacion",
    parentId: "df",
    departmentCode: "DF",
    type: "page",
    status: "active",
    permission: "FINANCIERA_VIEW",
    description: "Consulta de facturas, recaudos y saldos de pedidos comerciales.",
  },
  {
    id: "df-solicitud-personal",
    code: "SP",
    label: "Solicitud de personal",
    href: "/direccion-financiera/solicitud-personal",
    parentId: "df",
    departmentCode: "DF",
    type: "page",
    status: "active",
    permission: "FINANCIERA_VIEW",
    description:
      "Solicitud de necesidades de personal dirigida a Talento Humano.",
  },

  {
  id: "df-terceros",
  code: "TER",
  label: "Terceros",
  href: "/direccion-financiera/terceros",
  parentId: "df",
  departmentCode: "DF",
  type: "page",
  status: "active",
  permission: "TERCEROS_VIEW",
  description:
    "Administración, creación y consulta del maestro de clientes, proveedores y otros terceros.",
},
{
  id: "df-caracterizacion-procedimiento",
  code: "CP",
  label: "Caracterización y procedimiento",
  href: "/direccion-financiera/caracterizacion-procedimiento",
  parentId: "df",
  departmentCode: "DF",
  type: "page",
  status: "active",
  permission: "FINANCIERA_VIEW",
  description:
    "Documentos oficiales de caracterización y procedimiento de la Dirección Financiera.",
},
  {
    id: "dc",
    code: "DC",
    label: "Dirección Comercial",
    href: "/comercial",
    parentId: "inicio",
    departmentCode: "DC",
    type: "department",
    status: "active",
    permission: "DC_VIEW",
    description:
      "Cotizaciones, pedidos, clientes y procesos comerciales.",
  },

    {
    id: "dc-viabilidad-producto",
    code: "VP",
    label: "Viabilidad de producto",
    href: "/comercial/viabilidad-producto",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "construction",
    permission: "DC_VIABILIDAD_VIEW",
    description:
      "Solicitud de análisis de viabilidad para nuevos productos dirigida a Diseño y Desarrollo.",
  },

  {
    id: "dc-solicitud-terceros",
    code: "ST",
    label: "Solicitud de terceros",
    href: "/comercial/solicitud-terceros",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "active",
    permission: "DC_TERCEROS_VIEW",
    description:
      "Solicitud de creación o revisión de terceros requerida por el proceso comercial.",
  },


  {
    id: "dc-solicitud-codigo",
    code: "SC",
    label: "Solicitud de código",
    href: "/comercial/solicitud-codigo",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "active",
    permission: "CODIFICACION_REQUEST",
    description:
      "Solicita códigos para productos nuevos requeridos durante el proceso comercial.",
  },

  {
  id: "dc-solicitud-personal",
  code: "SP",
  label: "Solicitud de personal",
  href: "/comercial/solicitud-personal",
  parentId: "dc",
  departmentCode: "DC",
  type: "page",
  status: "active",
  permission: "COMERCIAL_VIEW",
  description:
    "Solicitud de necesidades de personal dirigida a Talento Humano.",
},

  {
    id: "dc-cotizaciones",
    code: "COT",
    label: "Cotizaciones",
    href: "/comercial/cotizaciones",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "active",
    permission: "DC_COTIZACIONES_VIEW",
    description:
      "Creación, consulta y seguimiento de cotizaciones comerciales.",
  },
{
  id: "dc-cotizaciones-nueva",
  code: "NC",
  label: "Nueva cotización",
  href: "/comercial/cotizaciones/nueva",
  parentId: "dc-cotizaciones",
  departmentCode: "DC",
  type: "page",
  status: "active",
  permission: "DC_COTIZACIONES_VIEW",
  description: "Inicio del proceso de creación de una nueva cotización.",
},
{
  id: "dc-cotizaciones-nueva-producto-linea",
  code: "PL",
  label: "Producto de línea",
  href: "/comercial/cotizaciones/nueva/producto-linea",
  parentId: "dc-cotizaciones-nueva",
  departmentCode: "DC",
  type: "page",
  status: "active",
  permission: "DC_COTIZACIONES_VIEW",
  description: "Creación de cotización para productos de línea.",
},
  {
    id: "dc-pedidos",
    code: "PED",
    label: "Toma de pedido",
    href: "/comercial/pedidos",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "active",
    permission: "DC_PEDIDOS_VIEW",
    description:
      "Registro y seguimiento de pedidos comerciales con su respectivo soporte documental.",
  },

  {
    id: "dc-devoluciones",
    code: "DEV",
    label: "Devolución de mercancía",
    href: "/comercial/devoluciones",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "construction",
    permission: "DC_DEVOLUCIONES_VIEW",
    description:
      "Proceso comercial relacionado con devoluciones de mercancía.",
  },

  {
    id: "dc-quejas-reclamos",
    code: "PQR",
    label: "Quejas y reclamos",
    href: "/comercial/quejas-reclamos",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "construction",
    permission: "DC_PQR_VIEW",
    description:
      "Gestión de quejas y reclamos recibidos desde el proceso comercial.",
  },

  {
    id: "dc-satisfaccion-cliente",
    code: "SAT",
    label: "Satisfacción del cliente",
    href: "/comercial/satisfaccion-cliente",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "construction",
    permission: "DC_SATISFACCION_VIEW",
    description:
      "Proceso de seguimiento a la satisfacción de los clientes.",
  },

  {
    id: "dc-caracterizacion",
    code: "CP",
    label: "Caracterización y procedimiento",
    href: "/comercial/caracterizacion-procedimiento",
    parentId: "dc",
    departmentCode: "DC",
    type: "page",
    status: "construction",
    permission: "DC_CARACTERIZACION_VIEW",
    description:
      "Documentación vigente de caracterización y procedimientos de Dirección Comercial.",
  },
  
  {
    id: "dd",
    code: "DD",
    label: "Dirección Diseño y Desarrollo",
    href: "/diseno-desarrollo",
    parentId: "inicio",
    departmentCode: "DD",
    type: "department",
    status: "construction",
    permission: "DD_VIEW",
    description:
      "Diseño, desarrollo, viabilidad y solicitudes asociadas a nuevos productos.",
  },

  {
    id: "dd-solicitud-personal",
    code: "SP",
    label: "Solicitud de personal",
    href: "/diseno-desarrollo/solicitud-personal",
    parentId: "dd",
    departmentCode: "DD",
    type: "page",
    status: "active",
    permission: "DD_VIEW",
    description:
      "Solicitud de necesidades de personal dirigida a Talento Humano.",
  },

  {
    id: "dt",
    code: "DT",
    label: "Dirección Técnica",
    href: "/direccion-tecnica",
    parentId: "inicio",
    departmentCode: "DT",
    type: "department",
    status: "construction",
    permission: "DT_VIEW",
    description:
      "Aseguramiento de calidad, fichas técnicas e inspecciones.",
  },

  {
    id: "dt-solicitud-personal",
    code: "SP",
    label: "Solicitud de personal",
    href: "/direccion-tecnica/solicitud-personal",
    parentId: "dt",
    departmentCode: "DT",
    type: "page",
    status: "active",
    permission: "DT_VIEW",
    description:
      "Solicitud de necesidades de personal dirigida a Talento Humano.",
  },

  {
    id: "do",
    code: "DO",
    label: "Dirección Operaciones",
    href: "/operaciones",
    parentId: "inicio",
    departmentCode: "DO",
    type: "department",
    status: "construction",
    permission: "DO_VIEW",
    description:
      "Planeación y gestión de los procesos productivos.",
  },

  {
    id: "do-solicitud-personal",
    code: "SP",
    label: "Solicitud de personal",
    href: "/operaciones/solicitud-personal",
    parentId: "do",
    departmentCode: "DO",
    type: "page",
    status: "active",
    permission: "DO_VIEW",
    description:
      "Solicitud de necesidades de personal dirigida a Talento Humano.",
  },

    {
    id: "do-pl",
    code: "PL",
    label: "Planeación",
    href: "/operaciones/planeacion",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_PL_VIEW",
    description:
      "Recepción de pedidos, planeación de necesidades y programación de producción.",
  },

  {
    id: "do-pl-seguimiento-fechas",
    code: "SEG",
    label: "Seguimiento de pedidos y fechas",
    href: "/operaciones/planeacion/seguimiento-fechas",
    parentId: "do-pl",
    departmentCode: "DO",
    type: "page",
    status: "active",
    permission: "DC_PEDIDOS_VIEW",
    description:
      "Consulta de pedidos y registro de fechas estimadas y reportadas.",
  },

    {
    id: "do-pl-recepcion-pedidos",
    code: "PED",
    label: "Recepción de pedidos",
    href: "/operaciones/planeacion/recepcion-pedidos",
    parentId: "do-pl",
    departmentCode: "DO",
    type: "page",
    status: "construction",
    permission: "DO_PL_PEDIDOS_VIEW",
    description:
      "Recepción y revisión de pedidos comerciales para su posterior planeación.",
  },

  {
    id: "do-pl-solicitud-produccion",
    code: "SPROD",
    label: "Solicitud de producción",
    href: "/operaciones/planeacion/solicitud-produccion",
    parentId: "do-pl",
    departmentCode: "DO",
    type: "page",
    status: "construction",
    permission: "DO_PL_SOLICITUD_PRODUCCION_VIEW",
    description:
      "Generación y seguimiento de solicitudes hacia los procesos productivos.",
  },

  {
    id: "do-pl-procesos-complementarios",
    code: "SPC",
    label: "Solicitud de procesos complementarios",
    shortLabel: "Procesos complementarios",
    href: "/operaciones/planeacion/procesos-complementarios",
    parentId: "do-pl",
    departmentCode: "DO",
    type: "page",
    status: "construction",
    permission: "DO_PL_PROCESOS_COMPLEMENTARIOS_VIEW",
    description:
      "Solicitudes de marca, mezcla, empaque, conteo y ensamble requeridas para completar los pedidos.",
  },

  {
    id: "do-pl-cronograma-produccion",
    code: "CRONO",
    label: "Cronograma de producción",
    href: "/operaciones/planeacion/cronograma-produccion",
    parentId: "do-pl",
    departmentCode: "DO",
    type: "page",
    status: "construction",
    permission: "DO_PL_CRONOGRAMA_VIEW",
    description:
      "Programación de órdenes y actividades productivas previamente generadas.",
  },



  {
    id: "do-in",
    code: "IN",
    label: "Inyección",
    href: "/operaciones/inyeccion",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_IN_VIEW",
    description:
      "Ejecución y seguimiento de órdenes del proceso de inyección.",
  },

  {
    id: "do-ex",
    code: "EX",
    label: "Extrusión",
    href: "/operaciones/extrusion",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_EX_VIEW",
    description:
      "Ejecución y seguimiento de órdenes del proceso de extrusión.",
  },

  {
    id: "do-sp",
    code: "SP",
    label: "Soplado",
    href: "/operaciones/soplado",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_SP_VIEW",
    description:
      "Ejecución y seguimiento de órdenes del proceso de soplado.",
  },

  {
    id: "do-me",
    code: "ME",
    label: "Marca y Ensamble",
    href: "/operaciones/marca-ensamble",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_ME_VIEW",
    description:
      "Marca, empaque, conteo, ensamble y demás operaciones asociadas.",
  },


  {
    id: "do-ml",
    code: "ML",
    label: "Molino",
    href: "/operaciones/molino",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_ML_VIEW",
    description:
      "Gestión del proceso de molino y material recuperado.",
  },

  {
    id: "do-mt",
    code: "MT",
    label: "Mantenimiento & IT",
    href: "/operaciones/mantenimiento",
    parentId: "do",
    departmentCode: "DO",
    type: "section",
    status: "construction",
    permission: "DO_MT_VIEW",
    description:
      "Mantenimiento de máquinas, infraestructura tecnológica y procesos asociados.",
  },

  {
    id: "al",
    code: "AL",
    label: "Dirección Abastecimiento y Logística",
    href: "/abastecimiento-logistica",
    parentId: "inicio",
    departmentCode: "AL",
    type: "department",
    status: "construction",
    permission: "ABASTECIMIENTO_LOGISTICA_VIEW",
    description:
      "Gestión de abastecimiento, almacenes e inventarios, logística y mezclas.",
  },

  {
    id: "al-solicitud-personal",
    code: "SP",
    label: "Solicitud de personal",
    href: "/abastecimiento-logistica/solicitud-personal",
    parentId: "al",
    departmentCode: "AL",
    type: "page",
    status: "construction",
    permission: "ABASTECIMIENTO_LOGISTICA_VIEW",
    description:
      "Solicitud de necesidades de personal dirigida a Talento Humano.",
  },

  {
    id: "al-ab",
    code: "AB",
    label: "Abastecimiento",
    href: "/abastecimiento-logistica/abastecimiento",
    parentId: "al",
    departmentCode: "AL",
    type: "section",
    status: "active",
    permission: "ABASTECIMIENTO_VIEW",
    description:
      "Compras y aprovisionamiento de materias primas, insumos y demás requerimientos.",
  },

  {
    id: "al-ab-solicitud-codigo",
    code: "SC",
    label: "Solicitud de código",
    href: "/abastecimiento-logistica/abastecimiento/solicitud-codigo",
    parentId: "al-ab",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "CODIFICACION_REQUEST",
    description:
      "Solicita la creación o desactivación de códigos para materias primas, insumos, productos y demás elementos del maestro oficial.",
  },

  {
    id: "al-ab-solicitud-terceros",
    code: "ST",
    label: "Solicitud de terceros",
    href: "/abastecimiento-logistica/abastecimiento/solicitud-terceros",
    parentId: "al-ab",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ABASTECIMIENTO_VIEW",
    description:
      "Solicita a Dirección Financiera la creación o revisión de proveedores y demás terceros requeridos por Abastecimiento.",
  },

  {
    id: "al-ab-compras",
    code: "CO",
    label: "Compras",
    href: "/abastecimiento-logistica/compras",
    parentId: "al-ab",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ABASTECIMIENTO_VIEW",
    description:
      "Gestión de órdenes de compra de materias primas, insumos, repuestos y demás requerimientos.",
  },

  {
    id: "al-ai",
    code: "AI",
    label: "Almacenes e Inventarios",
    href: "/abastecimiento-logistica/almacenes-inventarios",
    parentId: "al",
    departmentCode: "AL",
    type: "section",
    status: "active",
    permission: "ALMACEN_INVENTARIOS_VIEW",
    description:
      "Existencias, entradas, salidas, kardex, ajustes, ubicaciones y lotes.",
  },

  {
    id: "al-ai-existencias",
    code: "EX",
    label: "Existencias",
    href: "/abastecimiento-logistica/almacenes-inventarios/existencias",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_INVENTARIOS_VIEW",
    description:
      "Consulta de existencias por producto, almacén, lote, reservado y disponible.",
  },

  {
    id: "al-ai-entradas",
    code: "EN",
    label: "Entradas / recepción",
    href: "/abastecimiento-logistica/recepciones",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_RECEIVE",
    description:
      "Registro de recepciones y demás movimientos que aumentan las existencias.",
  },

  {
    id: "al-ai-salidas",
    code: "SA",
    label: "Salidas",
    href: "/abastecimiento-logistica/almacenes-inventarios/salidas",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_DISPATCH",
    description:
      "Registro controlado de salidas de materiales y productos del almacén.",
  },

  {
    id: "al-ai-traslados",
    code: "TR",
    label: "Traslados",
    href: "/abastecimiento-logistica/almacenes-inventarios/traslados",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_DISPATCH",
    description:
      "Traslados controlados entre almacenes conservando lote y trazabilidad.",
  },

  {
    id: "al-ai-kardex",
    code: "KD",
    label: "Kardex",
    href: "/abastecimiento-logistica/almacenes-inventarios/kardex",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_INVENTARIOS_VIEW",
    description:
      "Historial cronológico de movimientos, saldos y documentos de referencia.",
  },

  {
    id: "al-ai-ajustes",
    code: "AJ",
    label: "Ajustes",
    href: "/abastecimiento-logistica/almacenes-inventarios/ajustes",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_ADJUST",
    description:
      "Ajustes autorizados de inventario con motivo, responsable y trazabilidad.",
  },

  {
    id: "al-ai-ubicaciones-lotes",
    code: "UL",
    label: "Almacenes / lotes",
    href: "/abastecimiento-logistica/almacenes-inventarios/ubicaciones-lotes",
    parentId: "al-ai",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "ALMACEN_INVENTARIOS_VIEW",
    description:
      "Administración de almacenes y consulta de lotes internos de inventario.",
  },

  {
    id: "al-lg",
    code: "LG",
    label: "Logística",
    href: "/abastecimiento-logistica/logistica",
    parentId: "al",
    departmentCode: "AL",
    type: "section",
    status: "active",
    permission: "LOGISTICA_VIEW",
    description:
      "Programación, preparación y ejecución de despachos y entregas.",
  },

  {
    id: "al-lg-despachos-comerciales",
    code: "DES",
    label: "Despachos comerciales",
    href: "/abastecimiento-logistica/logistica/despachos",
    parentId: "al-lg",
    departmentCode: "AL",
    type: "page",
    status: "active",
    permission: "DC_PEDIDOS_VIEW",
    description:
      "Seguimiento de despachos parciales, saldos y documentos de pedidos.",
  },

  {
    id: "al-mz",
    code: "MZ",
    label: "Mezclas",
    href: "/abastecimiento-logistica/mezclas",
    parentId: "al",
    departmentCode: "AL",
    type: "section",
    status: "construction",
    permission: "MEZCLAS_VIEW",
    description:
      "Preparación y control de mezclas requeridas por los procesos productivos.",
  },

  {
    id: "th",
    code: "TH",
    label: "Talento Humano",
    href: "/talento-humano",
    parentId: "inicio",
    departmentCode: "TH",
    type: "department",
    status: "active",
    permission: "GESTION_HUMANA_VIEW",
    description:
      "Gestión de personal y procesos relacionados con Talento Humano.",
  },

  {
  id: "th-caracterizacion-procedimiento",
  code: "CP",
  label: "Caracterización y procedimiento",
  href: "/talento-humano/caracterizacion-procedimiento",
  parentId: "th",
  departmentCode: "TH",
  type: "page",
  status: "active",
  permission: "GESTION_HUMANA_VIEW",
  description:
    "Documentos oficiales de caracterización y procedimiento de Talento Humano.",
},
{
  id: "th-solicitudes-personal",
  code: "SP",
  label: "Solicitudes de personal",
  href: "/talento-humano/solicitudes-personal",
  parentId: "th",
  departmentCode: "TH",
  type: "page",
  status: "active",
  permission: "PERSONAL_VIEW",
  description:
    "Bandeja de solicitudes de creación y gestión de personal recibidas por Talento Humano.",
},
{
  id: "th-personal",
  code: "PER",
  label: "Personal",
  href: "/talento-humano/personal",
  parentId: "th",
  departmentCode: "TH",
  type: "page",
  status: "active",
  permission: "PERSONAL_VIEW",
  description:
    "Administración del maestro de empleados de la organización.",
},

{
  id: "th-personal-base-datos",
  code: "BD",
  label: "Base de datos de personal",
  href: "/talento-humano/personal/base-datos",
  parentId: "th-personal",
  departmentCode: "TH",
  type: "page",
  status: "active",
  permission: "PERSONAL_VIEW",
  description:
    "Consulta, creación y actualización de empleados, cargos y datos laborales.",
},

{
  id: "th-estructura-organizacional",
  code: "EO",
  label: "Estructura organizacional",
  href: "/talento-humano/estructura-organizacional",
  parentId: "th",
  departmentCode: "TH",
  type: "page",
  status: "active",
  permission: "AREAS_CARGOS_MANAGE",
  description:
    "Administración de áreas, cargos, niveles jerárquicos y relaciones de reporte.",
},

  {
    id: "co",
    code: "CO",
    label: "Configuración",
    href: "/configuracion",
    parentId: "inicio",
    departmentCode: "CO",
    type: "department",
    status: "active",
    permission: "CO_VIEW",
    description:
      "Administración de usuarios, permisos y parámetros generales de CLAP.",
  },

  {
    id: "co-listas-parametros",
    code: "LP",
    label: "Listas y parámetros",
    href: "/configuracion/listas-parametros",
    parentId: "co",
    departmentCode: "CO",
    type: "page",
    status: "active",
    permission: "LISTAS_PARAMETROS_MANAGE",
    description:
      "Administra listas desplegables y parámetros utilizados por los módulos de CLAP.",
  },
  {
  id: "co-listas-parametros-lineas-negocio",
  code: "LN",
  label: "Líneas de negocio",
  href: "/configuracion/listas-parametros/lineas-negocio",
  parentId: "co-listas-parametros",
  departmentCode: "CO",
  type: "page",
  status: "active",
  permission: "LISTAS_PARAMETROS_MANAGE",
  description:
    "Administración de líneas de negocio utilizadas por CLAP.",
},
{
  id: "co-listas-parametros-segmentos-comerciales",
  code: "SC",
  label: "Segmentos comerciales",
  href: "/configuracion/listas-parametros/segmentos-comerciales",
  parentId: "co-listas-parametros",
  departmentCode: "CO",
  type: "page",
  status: "active",
  permission: "LISTAS_PARAMETROS_MANAGE",
  description:
    "Administración de segmentos comerciales utilizados por CLAP.",
},
{
  id: "co-listas-parametros-categorias-terceros",
  code: "CT",
  label: "Categorías de terceros",
  href: "/configuracion/listas-parametros/categorias-terceros",
  parentId: "co-listas-parametros",
  departmentCode: "CO",
  type: "page",
  status: "active",
  permission: "LISTAS_PARAMETROS_MANAGE",
  description:
    "Administración de categorías utilizadas para clientes, proveedores y otros terceros.",
},
];

export const CLAP_DEPARTMENTS = CLAP_NAVIGATION.filter(
  (item) => item.type === "department"
);

function normalizePath(path: string) {
  if (!path) return "/";

  const cleanPath = path.split("?")[0].split("#")[0];

  if (cleanPath === "/") return "/";

  return cleanPath.endsWith("/")
    ? cleanPath.slice(0, -1)
    : cleanPath;
}

export function getNavigationItemById(id: string) {
  return CLAP_NAVIGATION.find((item) => item.id === id);
}

export function getNavigationItemByHref(href: string) {
  const normalizedHref = normalizePath(href);

  return CLAP_NAVIGATION.find(
    (item) => normalizePath(item.href) === normalizedHref
  );
}

export function getDepartmentByCode(code: DepartmentCode) {
  return CLAP_DEPARTMENTS.find(
    (department) => department.departmentCode === code
  );
}

export function getNavigationChildren(parentId: string) {
  return CLAP_NAVIGATION.filter(
    (item) => item.parentId === parentId
  );
}

export function getNavigationParent(itemId: string) {
  const item = getNavigationItemById(itemId);

  if (!item?.parentId) return undefined;

  return getNavigationItemById(item.parentId);
}

export function getNavigationAncestors(itemId: string) {
  const ancestors: ClapNavigationItem[] = [];
  const visited = new Set<string>();

  let current = getNavigationItemById(itemId);

  while (current?.parentId) {
    if (visited.has(current.id)) {
      break;
    }

    visited.add(current.id);

    const parent = getNavigationItemById(current.parentId);

    if (!parent) {
      break;
    }

    ancestors.unshift(parent);
    current = parent;
  }

  return ancestors;
}

export function getBreadcrumbItems(itemId: string) {
  const current = getNavigationItemById(itemId);

  if (!current) return [];

  return [
    ...getNavigationAncestors(itemId),
    current,
  ];
}

export function getBestNavigationItemByPath(pathname: string) {
  const normalizedPath = normalizePath(pathname);

  const exactMatch = getNavigationItemByHref(normalizedPath);

  if (exactMatch) {
    return exactMatch;
  }

  return CLAP_NAVIGATION
    .filter((item) => item.href !== "/")
    .filter((item) => {
      const itemPath = normalizePath(item.href);

      return normalizedPath.startsWith(`${itemPath}/`);
    })
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function getBreadcrumbItemsByPath(pathname: string) {
  const item = getBestNavigationItemByPath(pathname);

  if (!item) return [];

  return getBreadcrumbItems(item.id);
}