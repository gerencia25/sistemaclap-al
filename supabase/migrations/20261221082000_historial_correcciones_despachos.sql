-- CLAP: historial de correcciones administrativas de despachos.
-- No modifica registros actuales.
-- Instalación y pruebas validadas en Supabase.

DO $$
BEGIN
    IF to_regclass(
        'public.commercial_dispatch_correction_history'
    ) IS NULL THEN
        EXECUTE $ddl$
            CREATE TABLE public.commercial_dispatch_correction_history (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

                dispatch_id uuid NOT NULL
                    REFERENCES public.commercial_dispatches(id),

                order_id uuid NOT NULL
                    REFERENCES public.orders(id),

                previous_values jsonb NOT NULL,
                new_values jsonb NOT NULL,

                change_reason text NOT NULL
                    CHECK (
                        length(trim(change_reason)) BETWEEN 1 AND 2000
                    ),

                changed_by uuid NOT NULL,

                changed_at timestamptz NOT NULL DEFAULT now()
            )
        $ddl$;
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS
idx_commercial_dispatch_corrections_dispatch
ON public.commercial_dispatch_correction_history (
    dispatch_id,
    changed_at DESC
);

ALTER TABLE public.commercial_dispatch_correction_history
ENABLE ROW LEVEL SECURITY;

-- La consulta y escritura se harán desde APIs autorizadas
-- mediante el cliente administrativo o funciones controladas.

REVOKE ALL
ON public.commercial_dispatch_correction_history
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT
ON public.commercial_dispatch_correction_history
TO service_role;


CREATE OR REPLACE FUNCTION
public.correct_commercial_dispatch_details(
    p_dispatch_id uuid,
    p_dispatch_date date,
    p_carrier text,
    p_tracking_number text,
    p_destination text,
    p_observations text,
    p_change_reason text,
    p_changed_by uuid,
    p_expected_updated_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_dispatch public.commercial_dispatches%ROWTYPE;
    v_previous jsonb;
    v_new jsonb;
BEGIN
    IF p_dispatch_id IS NULL
       OR p_dispatch_date IS NULL
       OR p_changed_by IS NULL
       OR length(trim(coalesce(p_change_reason, '')))
          NOT BETWEEN 1 AND 2000
       OR length(coalesce(p_carrier, '')) > 300
       OR length(coalesce(p_tracking_number, '')) > 200
       OR length(coalesce(p_destination, '')) > 500
       OR length(coalesce(p_observations, '')) > 2000
    THEN
        RAISE EXCEPTION 'Datos de corrección inválidos.';
    END IF;

    SELECT *
    INTO v_dispatch
    FROM public.commercial_dispatches
    WHERE id = p_dispatch_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Despacho no encontrado.';
    END IF;

    IF p_expected_updated_at IS NULL
       OR v_dispatch.updated_at IS DISTINCT FROM p_expected_updated_at
    THEN
        RAISE EXCEPTION
            'El despacho fue modificado por otro usuario. Recarga los datos.';
    END IF;

    IF v_dispatch.status NOT IN ('Borrador', 'Confirmado') THEN
        RAISE EXCEPTION 'Estado no permite corrección.';
    END IF;

    -- Una fecha corregida no puede ser posterior a
    -- una recepción que ya fue confirmada.
    IF EXISTS (
        SELECT 1
        FROM public.commercial_dispatch_receipts r
        WHERE r.dispatch_id = p_dispatch_id
          AND r.receipt_date < p_dispatch_date
    ) THEN
        RAISE EXCEPTION
            'La nueva fecha supera una recepción registrada.';
    END IF;

    v_previous := jsonb_build_object(
        'dispatch_date', v_dispatch.dispatch_date,
        'carrier', v_dispatch.carrier,
        'tracking_number', v_dispatch.tracking_number,
        'destination', v_dispatch.destination,
        'observations', v_dispatch.observations
    );

    v_new := jsonb_build_object(
        'dispatch_date', p_dispatch_date,
        'carrier', nullif(trim(coalesce(p_carrier, '')), ''),
        'tracking_number',
            nullif(trim(coalesce(p_tracking_number, '')), ''),
        'destination',
            nullif(trim(coalesce(p_destination, '')), ''),
        'observations',
            nullif(trim(coalesce(p_observations, '')), '')
    );

    IF v_previous = v_new THEN
        RETURN false;
    END IF;

    UPDATE public.commercial_dispatches
    SET
        dispatch_date = p_dispatch_date,
        carrier = v_new->>'carrier',
        tracking_number = v_new->>'tracking_number',
        destination = v_new->>'destination',
        observations = v_new->>'observations',
        updated_at = GREATEST(
            clock_timestamp(),
            v_dispatch.updated_at + interval '1 microsecond'
        )
    WHERE id = p_dispatch_id;

    INSERT INTO public.commercial_dispatch_correction_history (
        dispatch_id,
        order_id,
        previous_values,
        new_values,
        change_reason,
        changed_by
    )
    VALUES (
        p_dispatch_id,
        v_dispatch.order_id,
        v_previous,
        v_new,
        trim(p_change_reason),
        p_changed_by
    );

    RETURN true;
END;
$$;

REVOKE ALL
ON FUNCTION public.correct_commercial_dispatch_details(
    uuid, date, text, text, text, text, text, uuid, timestamptz
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.correct_commercial_dispatch_details(
    uuid, date, text, text, text, text, text, uuid, timestamptz
)
TO service_role;
