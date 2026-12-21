-- ============================================================
-- CLAP - Base de Facturación y Cartera Comercial
-- ============================================================
-- Esta migración versiona la estructura financiera existente:
--   commercial_order_invoices
--   commercial_invoice_payments
--   commercial_invoice_documents
--   register_commercial_invoice_payment(...)
--   bucket commercial-financial-documents
--
-- La función register_commercial_invoice(...) queda definida
-- posteriormente en:
-- 20261221142000_limite_facturacion_pedido.sql
--
-- No elimina ni recrea datos existentes.
-- ============================================================


-- ============================================================
-- 1. FACTURAS
-- ============================================================

DO $$
BEGIN
    IF to_regclass('public.commercial_order_invoices') IS NULL THEN
        EXECUTE $ddl$
            CREATE TABLE public.commercial_order_invoices (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

                order_id uuid NOT NULL,

                invoice_number text NOT NULL,
                invoice_date date NOT NULL,
                due_date date,

                subtotal numeric NOT NULL,
                tax_amount numeric NOT NULL DEFAULT 0,

                total numeric
                    GENERATED ALWAYS AS (
                        subtotal + tax_amount
                    ) STORED,

                observations text,

                created_by uuid NOT NULL,
                created_at timestamptz NOT NULL DEFAULT now(),

                CONSTRAINT commercial_order_invoices_amount_check
                    CHECK (
                        subtotal >= 0
                        AND tax_amount >= 0
                        AND subtotal + tax_amount > 0
                    ),

                CONSTRAINT commercial_order_invoices_dates_check
                    CHECK (
                        due_date IS NULL
                        OR due_date >= invoice_date
                    ),

                CONSTRAINT commercial_order_invoices_number_check
                    CHECK (
                        length(btrim(invoice_number))
                        BETWEEN 1 AND 100
                    ),

                CONSTRAINT commercial_order_invoices_order_id_fkey
                    FOREIGN KEY (order_id)
                    REFERENCES public.orders(id)
                    ON DELETE RESTRICT,

                CONSTRAINT commercial_order_invoices_order_pair
                    UNIQUE (id, order_id)
            )
        $ddl$;
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS
commercial_order_invoices_number_unique
ON public.commercial_order_invoices (
    lower(btrim(invoice_number))
);

CREATE INDEX IF NOT EXISTS
commercial_order_invoices_order_idx
ON public.commercial_order_invoices (
    order_id
);

ALTER TABLE public.commercial_order_invoices
ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 2. PAGOS / ABONOS
-- ============================================================

DO $$
BEGIN
    IF to_regclass('public.commercial_invoice_payments') IS NULL THEN
        EXECUTE $ddl$
            CREATE TABLE public.commercial_invoice_payments (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

                invoice_id uuid NOT NULL,

                payment_date date NOT NULL,
                amount numeric NOT NULL,

                payment_reference text,
                observations text,

                created_by uuid NOT NULL,
                created_at timestamptz NOT NULL DEFAULT now(),

                CONSTRAINT commercial_invoice_payments_amount_check
                    CHECK (amount > 0),

                CONSTRAINT commercial_invoice_payments_invoice_id_fkey
                    FOREIGN KEY (invoice_id)
                    REFERENCES public.commercial_order_invoices(id)
                    ON DELETE RESTRICT
            )
        $ddl$;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS
commercial_invoice_payments_invoice_idx
ON public.commercial_invoice_payments (
    invoice_id
);

ALTER TABLE public.commercial_invoice_payments
ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 3. DOCUMENTOS DE FACTURA / REMISIÓN
-- ============================================================

DO $$
BEGIN
    IF to_regclass('public.commercial_invoice_documents') IS NULL THEN
        EXECUTE $ddl$
            CREATE TABLE public.commercial_invoice_documents (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

                order_id uuid NOT NULL,
                invoice_id uuid NOT NULL,

                document_type text NOT NULL,
                file_name text NOT NULL,
                storage_path text NOT NULL,

                content_type text NOT NULL
                    DEFAULT 'application/pdf',

                created_by uuid NOT NULL,
                created_at timestamptz NOT NULL DEFAULT now(),

                CONSTRAINT commercial_invoice_documents_document_type_check
                    CHECK (
                        document_type = ANY (
                            ARRAY['FACTURA'::text, 'REMISION'::text]
                        )
                    ),

                CONSTRAINT commercial_invoice_documents_invoice_fk
                    FOREIGN KEY (invoice_id, order_id)
                    REFERENCES public.commercial_order_invoices(
                        id,
                        order_id
                    )
                    ON DELETE RESTRICT,

                CONSTRAINT commercial_invoice_documents_storage_path_key
                    UNIQUE (storage_path)
            )
        $ddl$;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS
commercial_invoice_documents_invoice_idx
ON public.commercial_invoice_documents (
    invoice_id
);

ALTER TABLE public.commercial_invoice_documents
ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 4. PERMISOS DE TABLAS
-- ============================================================
-- La aplicación accede mediante APIs protegidas y service_role.
-- No existe acceso directo para anon/authenticated.

REVOKE ALL
ON TABLE
    public.commercial_order_invoices,
    public.commercial_invoice_payments,
    public.commercial_invoice_documents
FROM PUBLIC, anon, authenticated, service_role;

GRANT ALL PRIVILEGES
ON TABLE
    public.commercial_order_invoices,
    public.commercial_invoice_payments,
    public.commercial_invoice_documents
TO service_role;


-- ============================================================
-- 5. RPC: REGISTRAR PAGO / ABONO
-- ============================================================

CREATE OR REPLACE FUNCTION
public.register_commercial_invoice_payment(
    p_invoice_id uuid,
    p_payment_date date,
    p_amount numeric,
    p_payment_reference text,
    p_observations text,
    p_created_by uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_invoice public.commercial_order_invoices%ROWTYPE;
    v_paid numeric;
    v_payment_id uuid;
BEGIN
    IF p_created_by IS NULL
       OR p_payment_date IS NULL
       OR p_amount IS NULL
       OR p_amount <= 0
       OR p_amount <> round(p_amount, 2) THEN
        RAISE EXCEPTION 'Datos del pago inválidos.';
    END IF;

    IF length(coalesce(p_payment_reference, '')) > 200
       OR length(coalesce(p_observations, '')) > 2000 THEN
        RAISE EXCEPTION
            'Información del pago demasiado extensa.';
    END IF;

    SELECT *
    INTO v_invoice
    FROM public.commercial_order_invoices
    WHERE id = p_invoice_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La factura no existe.';
    END IF;

    IF p_payment_date < v_invoice.invoice_date THEN
        RAISE EXCEPTION
            'El pago no puede ser anterior a la fecha de factura.';
    END IF;

    SELECT coalesce(sum(amount), 0)
    INTO v_paid
    FROM public.commercial_invoice_payments
    WHERE invoice_id = p_invoice_id;

    IF v_paid + p_amount > v_invoice.total THEN
        RAISE EXCEPTION
            'El abono supera el saldo. Total: %, pagado: %, nuevo abono: %.',
            v_invoice.total,
            v_paid,
            p_amount;
    END IF;

    INSERT INTO public.commercial_invoice_payments (
        invoice_id,
        payment_date,
        amount,
        payment_reference,
        observations,
        created_by
    )
    VALUES (
        p_invoice_id,
        p_payment_date,
        p_amount,
        nullif(btrim(p_payment_reference), ''),
        nullif(btrim(p_observations), ''),
        p_created_by
    )
    RETURNING id INTO v_payment_id;

    RETURN jsonb_build_object(
        'payment_id', v_payment_id,
        'invoice_id', p_invoice_id,
        'total', v_invoice.total,
        'paid', v_paid + p_amount,
        'pending', v_invoice.total - v_paid - p_amount
    );
END;
$function$;

REVOKE ALL
ON FUNCTION public.register_commercial_invoice_payment(
    uuid, date, numeric, text, text, uuid
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.register_commercial_invoice_payment(
    uuid, date, numeric, text, text, uuid
)
TO service_role;


-- ============================================================
-- 6. BUCKET PRIVADO DE DOCUMENTOS FINANCIEROS
-- ============================================================

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'commercial-financial-documents',
    'commercial-financial-documents',
    false,
    15728640,
    ARRAY['application/pdf']::text[]
)
ON CONFLICT (id)
DO UPDATE SET
    name = EXCLUDED.name,
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- No se crean políticas sobre storage.objects.
-- La carga/descarga se realiza desde el backend mediante service_role.
