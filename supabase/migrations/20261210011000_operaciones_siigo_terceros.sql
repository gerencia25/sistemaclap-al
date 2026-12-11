-- Control independiente de creaciones SIIGO por tercero y rol.
-- No ejecutar hasta conectar y probar el motor de integración.

create table if not exists public.third_party_siigo_operations (
  id uuid primary key default gen_random_uuid(),

  third_party_id uuid not null
    references public.third_parties(id),

  role text not null
    check (role in ('Customer', 'Supplier')),

  operation text not null default 'create'
    check (operation in ('create')),

  status text not null default 'En proceso'
    check (
      status in (
        'En proceso',
        'Confirmada',
        'Error',
        'Revisión requerida'
      )
    ),

  siigo_id text,
  error_message text,

  started_at timestamptz not null default now(),
  finished_at timestamptz,

  unique (third_party_id, role)
);

create index if not exists
  third_party_siigo_operations_status_idx
on public.third_party_siigo_operations(status);

alter table public.third_party_siigo_operations
  enable row level security;

revoke all on public.third_party_siigo_operations
  from public, anon, authenticated;

grant select, insert, update
  on public.third_party_siigo_operations
  to service_role;

-- Una sola solicitud puede obtener la reserva.
-- No se reciclan automáticamente reservas anteriores.
create or replace function
  public.reserve_third_party_siigo_creation(
    p_third_party_id uuid,
    p_role text
  )
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reserved_id uuid;
begin
  if p_role not in ('Customer', 'Supplier')
     or p_role is null then
    raise exception 'Rol SIIGO no válido.';
  end if;

  if not exists (
    select 1
    from public.third_parties
    where id = p_third_party_id
  ) then
    raise exception 'El tercero no existe.';
  end if;

  insert into public.third_party_siigo_operations (
    third_party_id,
    role,
    operation,
    status
  )
  values (
    p_third_party_id,
    p_role,
    'create',
    'En proceso'
  )
  on conflict (third_party_id, role)
  do nothing
  returning id into v_reserved_id;

  return v_reserved_id is not null;
end;
$$;

revoke all on function
  public.reserve_third_party_siigo_creation(uuid, text)
  from public, anon, authenticated;

grant execute on function
  public.reserve_third_party_siigo_creation(uuid, text)
  to service_role;
