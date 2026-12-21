-- CLAP: impedir sobrefacturación comercial de un pedido.
-- orders.total representa el subtotal comercial antes de impuestos.
-- El límite se controla contra la suma de subtotales de las facturas.

CREATE OR REPLACE FUNCTION public.register_commercial_invoice(
    p_order_id uuid,
    p_invoice_number text,
    p_invoice_date date,
    p_due_date date,
    p_subtotal numeric,
    p_tax_amount numeric,
    p_observations text,
    p_created_by uuid
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_id uuid;
    v_order_total numeric;
    v_invoiced_subtotal numeric;
BEGIN
    IF p_created_by IS NULL
       OR p_invoice_date IS NULL
       OR p_invoice_number IS NULL
       OR length(btrim(p_invoice_number)) NOT BETWEEN 1 AND 100
       OR p_subtotal IS NULL
       OR p_tax_amount IS NULL
       OR p_subtotal < 0
       OR p_tax_amount < 0
       OR p_subtotal + p_tax_amount <= 0 THEN
        RAISE EXCEPTION 'Datos de factura inválidos.';
    END IF;

    IF p_due_date IS NOT NULL
       AND p_due_date < p_invoice_date THEN
        RAISE EXCEPTION
            'El vencimiento no puede ser anterior a la factura.';
    END IF;

    -- Bloquea el pedido mientras se valida e inserta la factura.
    -- Así dos facturas simultáneas no pueden superar el total.
    SELECT total
    INTO v_order_total
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido no existe.';
    END IF;

    SELECT coalesce(sum(subtotal), 0)
    INTO v_invoiced_subtotal
    FROM public.commercial_order_invoices
    WHERE order_id = p_order_id;

    IF v_invoiced_subtotal + p_subtotal > v_order_total THEN
        RAISE EXCEPTION
            'El subtotal de la factura supera el saldo por facturar. Pedido: %, ya facturado: %, nueva factura: %, disponible: %.',
            v_order_total,
            v_invoiced_subtotal,
            p_subtotal,
            greatest(v_order_total - v_invoiced_subtotal, 0);
    END IF;

    INSERT INTO public.commercial_order_invoices (
        order_id,
        invoice_number,
        invoice_date,
        due_date,
        subtotal,
        tax_amount,
        observations,
        created_by
    )
    VALUES (
        p_order_id,
        btrim(p_invoice_number),
        p_invoice_date,
        p_due_date,
        p_subtotal,
        p_tax_amount,
        nullif(btrim(p_observations), ''),
        p_created_by
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

REVOKE ALL
ON FUNCTION public.register_commercial_invoice(
    uuid, text, date, date, numeric, numeric, text, uuid
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.register_commercial_invoice(
    uuid, text, date, date, numeric, numeric, text, uuid
)
TO service_role;
