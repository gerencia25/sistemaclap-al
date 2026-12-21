-- CLAP: cálculo central del estado operativo.
-- Esta función NO modifica pedidos ni movimientos.
-- No incorpora todavía triggers de actualización automática.

CREATE OR REPLACE FUNCTION public.calculate_commercial_order_status(
    p_order_id uuid
)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_current_status text;
    v_items bigint;
    v_all_dispatched boolean;
    v_all_received boolean;
    v_any_dispatched boolean;
    v_planned boolean;
BEGIN
    SELECT o.status
    INTO v_current_status
    FROM public.orders o
    WHERE o.id = p_order_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Estados excepcionales: no se sobrescriben.
    IF v_current_status IN ('Borrador', 'Cancelado', 'En revisión') THEN
        RETURN v_current_status;
    END IF;

    WITH item_totals AS (
        SELECT
            oi.id,
            oi.quantity AS requested,
            COALESCE(
                SUM(
                    CASE
                        WHEN d.status = 'Confirmado'
                        THEN di.quantity
                        ELSE 0
                    END
                ), 0
            ) AS dispatched,
            COALESCE(
                SUM(
                    CASE
                        WHEN d.status = 'Confirmado'
                        THEN di.received_quantity
                        ELSE 0
                    END
                ), 0
            ) AS received
        FROM public.order_items oi
        LEFT JOIN public.commercial_dispatch_items di
            ON di.order_item_id = oi.id
           AND di.order_id = oi.order_id
        LEFT JOIN public.commercial_dispatches d
            ON d.id = di.dispatch_id
           AND d.order_id = oi.order_id
        WHERE oi.order_id = p_order_id
        GROUP BY oi.id, oi.quantity
    )
    SELECT
        COUNT(*),
        COALESCE(
            BOOL_AND(
                requested > 0
                AND dispatched >= requested
            ), false
        ),
        COALESCE(
            BOOL_AND(
                requested > 0
                AND received >= requested
            ), false
        ),
        COALESCE(
            BOOL_OR(dispatched > 0), false
        )
    INTO
        v_items,
        v_all_dispatched,
        v_all_received,
        v_any_dispatched
    FROM item_totals;

    SELECT EXISTS (
        SELECT 1
        FROM public.commercial_order_item_plans p
        JOIN public.order_items oi
          ON oi.id = p.order_item_id
        WHERE oi.order_id = p_order_id
          AND p.estimated_dispatch_date IS NOT NULL
    )
    INTO v_planned;

    IF v_items > 0 AND v_all_received THEN
        RETURN 'Entregado';
    END IF;

    IF v_items > 0 AND v_all_dispatched THEN
        RETURN 'Despachado';
    END IF;

    IF v_any_dispatched THEN
        RETURN 'Despachado parcialmente';
    END IF;

    IF v_planned THEN
        RETURN 'En planeación';
    END IF;

    RETURN 'Registrado';
END;
$$;

-- Restringir la ejecución directa de esta función.
REVOKE ALL
ON FUNCTION public.calculate_commercial_order_status(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.calculate_commercial_order_status(uuid)
TO service_role;
