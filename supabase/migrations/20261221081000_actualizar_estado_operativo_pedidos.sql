-- CLAP: actualización automática del estado operativo.
-- Requiere la migración 20261221080000.
-- Instalación y funcionamiento validados en Production.

CREATE OR REPLACE FUNCTION public.refresh_commercial_order_status(
    p_order_id uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_status text;
BEGIN
    IF p_order_id IS NULL THEN
        RETURN;
    END IF;

    -- Serializar cambios de estado del mismo pedido.
    PERFORM 1
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_status :=
        public.calculate_commercial_order_status(p_order_id);

    UPDATE public.orders
    SET status = v_status
    WHERE id = p_order_id
      AND status NOT IN (
          'Borrador',
          'Cancelado',
          'En revisión'
      )
      AND status IS DISTINCT FROM v_status;
END;
$$;

REVOKE ALL
ON FUNCTION public.refresh_commercial_order_status(uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.refresh_commercial_order_status(uuid)
TO service_role;


CREATE OR REPLACE FUNCTION public.trg_refresh_commercial_order_status()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_old_order_id uuid;
    v_new_order_id uuid;
BEGIN
    IF TG_TABLE_NAME = 'commercial_order_item_plans' THEN

        IF TG_OP <> 'INSERT' THEN
            SELECT order_id
            INTO v_old_order_id
            FROM public.order_items
            WHERE id = OLD.order_item_id;
        END IF;

        IF TG_OP <> 'DELETE' THEN
            SELECT order_id
            INTO v_new_order_id
            FROM public.order_items
            WHERE id = NEW.order_item_id;
        END IF;

    ELSIF TG_TABLE_NAME = 'commercial_dispatches'
       OR TG_TABLE_NAME = 'commercial_dispatch_items'
       OR TG_TABLE_NAME = 'order_items' THEN

        IF TG_OP <> 'INSERT' THEN
            v_old_order_id := OLD.order_id;
        END IF;

        IF TG_OP <> 'DELETE' THEN
            v_new_order_id := NEW.order_id;
        END IF;

    END IF;

    IF v_old_order_id IS NOT NULL THEN
        PERFORM public.refresh_commercial_order_status(
            v_old_order_id
        );
    END IF;

    IF v_new_order_id IS NOT NULL
       AND v_new_order_id IS DISTINCT FROM v_old_order_id THEN
        PERFORM public.refresh_commercial_order_status(
            v_new_order_id
        );
    END IF;

    RETURN NULL;
END;
$$;

REVOKE ALL
ON FUNCTION public.trg_refresh_commercial_order_status()
FROM PUBLIC, anon, authenticated;

-- Planeación
CREATE TRIGGER clap_order_status_plans
AFTER INSERT OR UPDATE OR DELETE
ON public.commercial_order_item_plans
FOR EACH ROW
EXECUTE FUNCTION public.trg_refresh_commercial_order_status();

-- Confirmaciones y cambios de despacho
CREATE TRIGGER clap_order_status_dispatches
AFTER INSERT OR UPDATE OR DELETE
ON public.commercial_dispatches
FOR EACH ROW
EXECUTE FUNCTION public.trg_refresh_commercial_order_status();

-- Cantidades despachadas y recibidas
CREATE TRIGGER clap_order_status_dispatch_items
AFTER INSERT OR UPDATE OR DELETE
ON public.commercial_dispatch_items
FOR EACH ROW
EXECUTE FUNCTION public.trg_refresh_commercial_order_status();

-- Cambios de cantidades solicitadas
CREATE TRIGGER clap_order_status_items
AFTER INSERT OR UPDATE OF quantity, order_id OR DELETE
ON public.order_items
FOR EACH ROW
EXECUTE FUNCTION public.trg_refresh_commercial_order_status();
