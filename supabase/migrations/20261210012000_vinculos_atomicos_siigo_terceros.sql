-- Guardado atómico por rol de identificadores SIIGO.
-- Requiere revisión y aplicación controlada antes del despliegue.

create or replace function
  public.save_third_party_siigo_role_link(
    p_third_party_id uuid,
    p_role text,
    p_siigo_id text
  )
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_id uuid;
begin
  if p_role is null
     or p_role not in ('Customer', 'Supplier') then
    raise exception 'Rol SIIGO no válido.';
  end if;

  if nullif(trim(p_siigo_id), '') is null then
    raise exception 'Identificador SIIGO vacío.';
  end if;

  update public.third_parties
  set
    siigo_customer_id =
      case
        when p_role = 'Customer'
          then trim(p_siigo_id)
        else siigo_customer_id
      end,

    siigo_supplier_id =
      case
        when p_role = 'Supplier'
          then trim(p_siigo_id)
        else siigo_supplier_id
      end,

    siigo_third_party_id =
      coalesce(
        siigo_third_party_id,
        trim(p_siigo_id)
      ),

    siigo_last_sync_at = now()

  where id = p_third_party_id
    and (
      (
        p_role = 'Customer'
        and (
          siigo_customer_id is null
          or siigo_customer_id = trim(p_siigo_id)
        )
      )
      or
      (
        p_role = 'Supplier'
        and (
          siigo_supplier_id is null
          or siigo_supplier_id = trim(p_siigo_id)
        )
      )
    )
  returning id into v_updated_id;

  if v_updated_id is null then
    raise exception
      'El tercero no existe o ya tiene otro ID SIIGO para este rol. Requiere revisión.';
  end if;
end;
$$;

revoke all on function
  public.save_third_party_siigo_role_link(uuid, text, text)
  from public, anon, authenticated;

grant execute on function
  public.save_third_party_siigo_role_link(uuid, text, text)
  to service_role;
