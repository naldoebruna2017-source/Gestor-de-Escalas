-- =============================================================================
-- Migration 012 — notificações push (celular/computador) e tempo real.
--
-- push_subscriptions: um registro por aparelho/navegador que aceitou receber
-- notificações. Gravado SOMENTE pelas funções register/unregister abaixo
-- (o endpoint identifica o aparelho: se outro usuário entrar no mesmo
-- aparelho, o registro passa a ser dele). Cada usuário lê só os próprios.
--
-- notifications.push_sent_at: marca o envio do push (feito pela Edge Function
-- push-dispatch com a service_role). A API não pode alterar a coluna: o
-- privilégio de UPDATE de authenticated continua restrito a read_at.
--
-- Realtime: notifications entra na publicação supabase_realtime para o sino
-- atualizar na hora (a RLS de SELECT continua valendo para o tempo real).
-- =============================================================================

alter table public.notifications add column if not exists push_sent_at timestamptz;

create index if not exists notifications_push_pending_idx
  on public.notifications (created_at)
  where push_sent_at is null;

create table public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles (id) on delete cascade,
  endpoint      text not null unique
                check (endpoint ~ '^https://' and length(endpoint) <= 2048),
  p256dh        text not null check (length(p256dh) between 40 and 200),
  auth          text not null check (length(auth) between 10 and 100),
  user_agent    text check (length(user_agent) <= 500),
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

comment on table public.push_subscriptions is
  'Aparelhos/navegadores inscritos para receber notificações push. Escrita somente via register_push_subscription/unregister_push_subscription.';

create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from public, anon, authenticated;
grant select on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

create policy "push_subscriptions: dono lê"
  on public.push_subscriptions for select to authenticated
  using (profile_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Registro do aparelho (SECURITY DEFINER: o endpoint pode estar registrado
-- para outro usuário que usou o mesmo aparelho antes).
-- -----------------------------------------------------------------------------
create or replace function public.register_push_subscription(
  p_endpoint   text,
  p_p256dh     text,
  p_auth       text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not exists (
    select 1 from public.profiles where id = v_user and is_active
  ) then
    raise exception 'Usuário sem acesso ativo.' using errcode = '42501';
  end if;

  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2048
     or p_p256dh is null or length(p_p256dh) not between 40 and 200
     or p_auth is null or length(p_auth) not between 10 and 100 then
    raise exception 'Inscrição de notificação inválida.' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (profile_id, endpoint, p256dh, auth, user_agent)
  values (v_user, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 500))
  on conflict (endpoint) do update
     set profile_id   = excluded.profile_id,
         p256dh       = excluded.p256dh,
         auth         = excluded.auth,
         user_agent   = excluded.user_agent,
         last_seen_at = now();
end;
$$;

comment on function public.register_push_subscription(text, text, text, text) is
  'Inscreve o aparelho do usuário autenticado para notificações push (o aparelho passa a ser do último usuário que o registrou).';

-- Remove a inscrição do aparelho, se for do próprio usuário (ex.: ao sair).
create or replace function public.unregister_push_subscription(p_endpoint text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.push_subscriptions
   where endpoint = p_endpoint
     and profile_id = (select auth.uid());
$$;

-- A remoção usa a RLS do próprio usuário (SECURITY INVOKER).
grant delete on public.push_subscriptions to authenticated;
create policy "push_subscriptions: dono remove"
  on public.push_subscriptions for delete to authenticated
  using (profile_id = (select auth.uid()));

revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
revoke all on function public.unregister_push_subscription(text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated, service_role;
grant execute on function public.unregister_push_subscription(text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tempo real para o sino (somente onde a publicação do Supabase existe).
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;
