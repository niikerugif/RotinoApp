-- Rotino: tabela de dados por usuário.
-- Cole este arquivo inteiro em Supabase > SQL Editor > New query > Run.

create table if not exists public.rotino_data (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Cada pessoa só enxerga e altera a própria linha.
alter table public.rotino_data enable row level security;

drop policy if exists "rotino_select_own" on public.rotino_data;
drop policy if exists "rotino_insert_own" on public.rotino_data;
drop policy if exists "rotino_update_own" on public.rotino_data;
drop policy if exists "rotino_delete_own" on public.rotino_data;

create policy "rotino_select_own" on public.rotino_data for select to authenticated using (auth.uid() = user_id);
create policy "rotino_insert_own" on public.rotino_data for insert to authenticated with check (auth.uid() = user_id);
create policy "rotino_update_own" on public.rotino_data for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "rotino_delete_own" on public.rotino_data for delete to authenticated using (auth.uid() = user_id);

-- Mantém updated_at com a hora do servidor.
create or replace function public.rotino_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists rotino_touch on public.rotino_data;
create trigger rotino_touch before insert or update on public.rotino_data
for each row execute function public.rotino_touch();
