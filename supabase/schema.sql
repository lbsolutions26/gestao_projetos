-- Gestão de projetos, independente do SGC.
-- Rode este arquivo inteiro no SQL Editor do projeto
-- https://ozbmqyehblqznnbmzgib.supabase.co
-- Só quem entrou na conta lê ou grava. A chave anon sozinha não abre as tabelas.

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  usuario text not null unique,
  etapas jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now()
);

alter table public.perfis add column if not exists etapas jsonb not null default '[]'::jsonb;
alter table public.perfis add column if not exists tipos_passo jsonb not null default '[]'::jsonb;
alter table public.perfis add column if not exists usuario_cofelma text;
alter table public.perfis drop constraint if exists perfis_usuario_cofelma_ck;
alter table public.perfis add constraint perfis_usuario_cofelma_ck
  check (usuario_cofelma is null or char_length(usuario_cofelma) <= 80);
create unique index if not exists perfis_usuario_cofelma_idx
  on public.perfis (lower(usuario_cofelma))
  where usuario_cofelma is not null;

create table if not exists public.projetos (
  id bigint generated always as identity primary key,
  nome text not null check (char_length(nome) <= 160),
  descricao text,
  responsavel text,
  responsavel_usuario text,
  prazo date,
  data_cadastro date,
  data_inicio date,
  status text not null default 'A FAZER',
  prioridade_alta boolean not null default false,
  atrasado boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por text,
  criado_por_id uuid references auth.users (id),
  atualizado_em timestamptz,
  constraint projetos_status_ck check (status in ('A FAZER', 'EM ANDAMENTO', 'CONCLUIDO', 'PAUSADO', 'CANCELADO'))
);

alter table public.projetos add column if not exists criado_por_id uuid references auth.users (id);

create index if not exists projetos_status_idx on public.projetos (status, ordem, id);

create table if not exists public.projeto_acoes (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  texto text not null check (char_length(texto) <= 300),
  nivel smallint not null default 1 check (nivel between 1 and 3),
  feito boolean not null default false,
  situacao text not null default 'nao_iniciada',
  prioridade_alta boolean not null default false,
  atrasado boolean not null default false,
  ordem integer not null default 0,
  responsavel text,
  responsavel_usuario text
);

alter table public.projeto_acoes add column if not exists responsavel text;
alter table public.projeto_acoes add column if not exists responsavel_usuario text;
alter table public.projeto_acoes add column if not exists situacao text;
update public.projeto_acoes
set situacao = case when feito then 'finalizada' else 'nao_iniciada' end
where situacao is null or situacao not in ('nao_iniciada', 'iniciada', 'finalizada');
alter table public.projeto_acoes alter column situacao set default 'nao_iniciada';
alter table public.projeto_acoes alter column situacao set not null;
alter table public.projeto_acoes drop constraint if exists projeto_acoes_situacao_chk;
alter table public.projeto_acoes add constraint projeto_acoes_situacao_chk
  check (situacao in ('nao_iniciada', 'iniciada', 'finalizada'));

create index if not exists projeto_acoes_idx on public.projeto_acoes (projeto_id, ordem, id);

create table if not exists public.projeto_equipe (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  nome text not null check (char_length(nome) <= 120),
  usuario text,
  ordem integer not null default 0
);

create index if not exists projeto_equipe_idx on public.projeto_equipe (projeto_id, ordem, id);

create table if not exists public.projeto_registros (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  data date not null,
  etapa text not null check (etapa in ('pesquisa', 'faca', 'modelagem', 'arte', 'ajuste', 'grafica', 'outro')),
  rotulo text,
  titulo text not null check (char_length(titulo) <= 120),
  texto text,
  cor text,
  ordem integer not null default 0
);

create index if not exists projeto_registros_idx on public.projeto_registros (projeto_id, data, ordem, id);

create table if not exists public.projeto_entregaveis (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  tipo text not null check (tipo in ('PDF', 'IMAGEM', 'LINK')),
  nome_arquivo text not null,
  mime text not null,
  tamanho integer not null default 0,
  url text,
  caminho text,
  criado_em timestamptz not null default now(),
  criado_por text
);

create index if not exists projeto_entregaveis_idx on public.projeto_entregaveis (projeto_id, id);

create table if not exists public.projeto_comentarios (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  texto text not null check (char_length(texto) <= 1000),
  criado_em timestamptz not null default now(),
  criado_por text,
  usuario text
);

create index if not exists projeto_comentarios_idx on public.projeto_comentarios (projeto_id, criado_em, id);

create table if not exists public.projeto_modelos (
  id bigint generated always as identity primary key,
  projeto_id bigint unique references public.projetos (id) on delete cascade,
  nome text not null check (char_length(nome) <= 160),
  itens jsonb not null,
  criado_em timestamptz not null default now(),
  criado_por text
);

create table if not exists public.projeto_convites (
  id bigint generated always as identity primary key,
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  email text not null check (char_length(email) <= 200),
  token text not null unique,
  aceito_em timestamptz,
  criado_em timestamptz not null default now(),
  convidado_por text,
  unique (projeto_id, email)
);

create index if not exists projeto_convites_email_idx on public.projeto_convites (email);

create table if not exists public.tags (
  id bigint generated always as identity primary key,
  dono uuid not null references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 40),
  cor text not null default '#5c6bc0',
  criado_em timestamptz not null default now()
);

create unique index if not exists tags_dono_nome_uidx on public.tags (dono, lower(nome));

create table if not exists public.gestao_clientes (
  id bigint generated always as identity primary key,
  dono_id uuid not null references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 160),
  contato text check (contato is null or char_length(contato) <= 160),
  nota text check (nota is null or char_length(nota) <= 2000),
  criado_em timestamptz not null default now()
);

create index if not exists clientes_dono_idx on public.gestao_clientes (dono_id, nome);

create table if not exists public.gestao_cliente_passos (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references public.gestao_clientes (id) on delete cascade,
  tipo text not null check (char_length(tipo) between 1 and 40),
  texto text not null check (char_length(texto) between 1 and 300),
  data date not null,
  feito boolean not null default false,
  ordem integer not null default 0
);

create index if not exists cliente_passos_idx on public.gestao_cliente_passos (cliente_id, feito, data, ordem, id);

alter table public.projetos add column if not exists cliente_id bigint references public.gestao_clientes (id) on delete set null;
create index if not exists projetos_cliente_idx on public.projetos (cliente_id);

create or replace function public.projetos_cliente_dono()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.cliente_id is not null
     and (tg_op = 'INSERT' or new.cliente_id is distinct from old.cliente_id)
     and not exists (
       select 1 from public.gestao_clientes c
       where c.id = new.cliente_id and c.dono_id = auth.uid()
     ) then
    raise exception 'Este cliente é de outra conta.';
  end if;
  return new;
end;
$$;

drop trigger if exists projetos_cliente_dono_trg on public.projetos;
create trigger projetos_cliente_dono_trg
  before insert or update of cliente_id on public.projetos
  for each row execute function public.projetos_cliente_dono();

create table if not exists public.projeto_tags (
  projeto_id bigint not null references public.projetos (id) on delete cascade,
  tag_id bigint not null references public.tags (id) on delete cascade,
  primary key (projeto_id, tag_id)
);

create table if not exists public.avisos (
  id bigint generated always as identity primary key,
  destinatario text not null,
  projeto_id bigint references public.projetos (id) on delete cascade,
  mensagem text not null,
  detalhe text,
  lido boolean not null default false,
  criado_em timestamptz not null default now()
);

create index if not exists avisos_dest_idx on public.avisos (destinatario, lido, criado_em desc);

create or replace function public.resolver_login_cadastro(p_login text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_bruto text := nullif(trim(coalesce(p_login, '')), '');
begin
  if v_bruto is null then
    return null;
  end if;
  return nullif(left(regexp_replace(lower(ltrim(v_bruto, '@')), '[^a-z0-9._-]', '', 'g'), 80), '');
end;
$$;

revoke all on function public.resolver_login_cadastro(text) from public, anon, authenticated;
grant execute on function public.resolver_login_cadastro(text) to anon, authenticated;

create or replace function public.usuario_disponivel(p_login text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from (select public.resolver_login_cadastro(p_login) as login) r
    where r.login is not null
      and not exists (
        select 1 from public.perfis p
        where lower(p.usuario) = r.login
           or lower(coalesce(p.usuario_cofelma, '')) = r.login
      )
  );
$$;

revoke all on function public.usuario_disponivel(text) from public, anon, authenticated;
grant execute on function public.usuario_disponivel(text) to anon, authenticated;

create or replace function public.criar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
  v_dir text;
  v_base text;
  v_usuario text;
  v_cofelma text;
  v_informado text;
  n integer := 0;
begin
  v_informado := nullif(trim(coalesce(new.raw_user_meta_data->>'usuario', '')), '');
  if v_informado is not null then
    v_usuario := public.resolver_login_cadastro(v_informado);
    if v_usuario is null then
      raise exception 'Informe um usuário com letras ou números.';
    end if;
    if exists (
      select 1 from public.perfis
      where lower(usuario) = v_usuario
         or lower(coalesce(usuario_cofelma, '')) = v_usuario
    ) then
      raise exception 'Este usuário já está em outra conta.';
    end if;
  else
    v_base := coalesce(
      public.resolver_login_cadastro(split_part(coalesce(new.email, 'usuario'), '@', 1)),
      'usuario'
    );
    v_usuario := v_base;
    while exists (
      select 1 from public.perfis
      where lower(usuario) = v_usuario
         or lower(coalesce(usuario_cofelma, '')) = v_usuario
    ) loop
      n := n + 1;
      v_usuario := left(v_base, 70) || n::text;
    end loop;
  end if;
  v_cofelma := public.resolver_login_cadastro(new.raw_user_meta_data->>'usuario_cofelma');
  if v_cofelma is not distinct from v_usuario then
    v_cofelma := null;
  end if;
  v_nome := nullif(trim(coalesce(new.raw_user_meta_data->>'nome', '')), '');
  select min(dp.nome) into v_dir
  from public.diretorio_pessoas dp
  where dp.ativo and lower(dp.usuario) = v_usuario;
  if v_dir is not null and (v_nome is null or lower(trim(v_nome)) = v_usuario) then
    v_nome := v_dir;
  end if;
  if v_nome is null then
    v_nome := split_part(coalesce(new.email, v_usuario), '@', 1);
  end if;
  insert into public.perfis (id, nome, usuario, usuario_cofelma)
  values (new.id, left(v_nome, 100), left(v_usuario, 80), v_cofelma)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists criar_perfil_ao_cadastrar on auth.users;
create trigger criar_perfil_ao_cadastrar
  after insert on auth.users
  for each row execute function public.criar_perfil();

create or replace function public.perfil_tem_login(p_usuario text, p_cofelma text, p_login text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_login, '') <> ''
    and (
      lower(p_login) = lower(coalesce(p_usuario, ''))
      or (
        coalesce(p_cofelma, '') <> ''
        and lower(p_login) = lower(p_cofelma)
      )
    );
$$;

revoke all on function public.perfil_tem_login(text, text, text) from public, anon;
grant execute on function public.perfil_tem_login(text, text, text) to authenticated;

create or replace function public.gravar_usuario_cofelma()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_login text;
begin
  if tg_op = 'UPDATE' and new.usuario_cofelma is not distinct from old.usuario_cofelma then
    return new;
  end if;
  v_login := public.resolver_login_cadastro(new.usuario_cofelma);
  if v_login is null or v_login = lower(coalesce(new.usuario, '')) then
    new.usuario_cofelma := null;
    return new;
  end if;
  if not exists (
    select 1 from public.diretorio_pessoas dp
    where dp.ativo and lower(dp.usuario) = v_login
  ) then
    raise exception 'Esse usuário não está numa base, como a Cofelma.';
  end if;
  if exists (
    select 1 from public.perfis p
    where p.id <> new.id
      and (
        lower(p.usuario) = v_login
        or lower(coalesce(p.usuario_cofelma, '')) = v_login
      )
  ) then
    raise exception 'Esse usuário da Cofelma já está em outra conta.';
  end if;
  new.usuario_cofelma := v_login;
  return new;
end;
$$;

drop trigger if exists gravar_usuario_cofelma on public.perfis;
create trigger gravar_usuario_cofelma
  before insert or update of usuario_cofelma on public.perfis
  for each row execute function public.gravar_usuario_cofelma();

create or replace function public.definir_usuario_cofelma(p_login text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_login text;
begin
  if auth.uid() is null then
    raise exception 'Faça login.';
  end if;
  update public.perfis
  set usuario_cofelma = nullif(trim(coalesce(p_login, '')), '')
  where id = auth.uid()
  returning usuario_cofelma into v_login;
  return v_login;
end;
$$;

revoke all on function public.definir_usuario_cofelma(text) from public, anon;
grant execute on function public.definir_usuario_cofelma(text) to authenticated;

create or replace function public.membro_do_projeto(p_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projetos pr
    left join public.perfis p on p.id = auth.uid()
    where pr.id = p_id
      and (
        pr.criado_por_id is null
        or pr.criado_por_id = auth.uid()
        or public.perfil_tem_login(p.usuario, p.usuario_cofelma, pr.responsavel_usuario)
        or public.perfil_tem_login(p.usuario, p.usuario_cofelma, pr.criado_por)
        or lower(coalesce(pr.criado_por, '')) = lower(coalesce(p.nome, ''))
        or exists (
          select 1 from public.projeto_equipe e
          where e.projeto_id = pr.id
            and public.perfil_tem_login(p.usuario, p.usuario_cofelma, e.usuario)
        )
        or exists (
          select 1 from public.projeto_acoes a
          where a.projeto_id = pr.id
            and public.perfil_tem_login(p.usuario, p.usuario_cofelma, a.responsavel_usuario)
        )
        or exists (
          select 1 from public.projeto_convites c
          where c.projeto_id = pr.id
            and c.aceito_em is not null
            and lower(c.email) = lower(coalesce(auth.jwt()->>'email', ''))
        )
      )
  );
$$;

revoke all on function public.membro_do_projeto(bigint) from public;
grant execute on function public.membro_do_projeto(bigint) to authenticated;

create table if not exists public.diretorios (
  id bigint generated always as identity primary key,
  nome text not null check (char_length(nome) <= 80),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create unique index if not exists diretorios_nome_idx on public.diretorios (lower(nome));

create table if not exists public.diretorio_pessoas (
  id bigint generated always as identity primary key,
  diretorio_id bigint not null references public.diretorios (id) on delete cascade,
  usuario text not null check (char_length(usuario) <= 100),
  nome text not null check (char_length(nome) <= 120),
  ativo boolean not null default true,
  unique (diretorio_id, usuario)
);

create index if not exists diretorio_pessoas_idx on public.diretorio_pessoas (diretorio_id, nome);

create table if not exists public.perfil_diretorios (
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  diretorio_id bigint not null references public.diretorios (id) on delete cascade,
  primary key (perfil_id, diretorio_id)
);

alter table public.diretorios enable row level security;
alter table public.diretorio_pessoas enable row level security;
alter table public.perfil_diretorios enable row level security;
revoke all on public.diretorios, public.diretorio_pessoas, public.perfil_diretorios from public, anon, authenticated;

insert into public.diretorios (nome)
select 'Cofelma'
where not exists (select 1 from public.diretorios where lower(nome) = 'cofelma');

create or replace function public.canonizar_login(p_login text, p_antigos text[])
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v text := nullif(left(trim(coalesce(p_login, '')), 100), '');
  v_out text;
begin
  if v is null or auth.uid() is null then
    return null;
  end if;
  select usuario into v_out from public.perfis where lower(usuario) = lower(v) limit 1;
  if v_out is not null then
    return v_out;
  end if;
  select dp.usuario into v_out
  from public.diretorio_pessoas dp
  join public.diretorios d on d.id = dp.diretorio_id and d.ativo
  join public.perfil_diretorios pd on pd.diretorio_id = d.id and pd.perfil_id = auth.uid()
  where dp.ativo and lower(dp.usuario) = lower(v)
  limit 1;
  if v_out is not null then
    return v_out;
  end if;
  if p_antigos is not null and lower(v) = any (p_antigos) then
    select dp.usuario into v_out
    from public.diretorio_pessoas dp
    join public.diretorios d on d.id = dp.diretorio_id and d.ativo
    where dp.ativo and lower(dp.usuario) = lower(v)
    limit 1;
    return coalesce(v_out, v);
  end if;
  return null;
end;
$$;

revoke all on function public.canonizar_login(text, text[]) from public, anon;
grant execute on function public.canonizar_login(text, text[]) to authenticated;

create or replace function public.minhas_pessoas_base()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'nome', x.nome,
    'usuario', x.usuario,
    'base', x.base
  ) order by x.base, x.nome), '[]'::jsonb)
  from (
    select
      min(dp.nome) as nome,
      dp.usuario,
      string_agg(distinct d.nome, ', ' order by d.nome) as base
    from public.diretorio_pessoas dp
    join public.diretorios d on d.id = dp.diretorio_id and d.ativo
    join public.perfil_diretorios pd on pd.diretorio_id = d.id and pd.perfil_id = auth.uid()
    where dp.ativo and auth.uid() is not null
    group by dp.usuario
  ) x;
$$;

revoke all on function public.minhas_pessoas_base() from public, anon;
grant execute on function public.minhas_pessoas_base() to authenticated;

create or replace function public.criar_diretorio(p_nome text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text := left(trim(coalesce(p_nome, '')), 80);
  v_id bigint;
begin
  if auth.uid() is null or not exists (select 1 from public.gestores where id = auth.uid()) then
    raise exception 'Sem permissão.';
  end if;
  if v_nome = '' then
    raise exception 'Informe o nome da base.';
  end if;
  select id into v_id from public.diretorios where lower(nome) = lower(v_nome) limit 1;
  if v_id is null then
    insert into public.diretorios (nome) values (v_nome) returning id into v_id;
  else
    update public.diretorios set ativo = true, nome = v_nome where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'nome', v_nome);
end;
$$;

revoke all on function public.criar_diretorio(text) from public, anon;
grant execute on function public.criar_diretorio(text) to authenticated;

create or replace function public.definir_bases_conta(p_usuario text, p_ids bigint[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_perfil uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.gestores where id = auth.uid()) then
    raise exception 'Sem permissão.';
  end if;
  select id into v_perfil from public.perfis where lower(usuario) = lower(trim(coalesce(p_usuario, ''))) limit 1;
  if v_perfil is null then
    raise exception 'Esta conta ainda não tem usuário.';
  end if;
  delete from public.perfil_diretorios where perfil_id = v_perfil;
  insert into public.perfil_diretorios (perfil_id, diretorio_id)
  select v_perfil, d.id
  from public.diretorios d
  where d.ativo and d.id = any (coalesce(p_ids, array[]::bigint[]));
end;
$$;

revoke all on function public.definir_bases_conta(text, bigint[]) from public, anon;
grant execute on function public.definir_bases_conta(text, bigint[]) to authenticated;

create extension if not exists pg_net;

create table if not exists public.integracao_base (
  diretorio_id bigint primary key references public.diretorios (id) on delete cascade,
  supabase_url text not null,
  chave text not null,
  link_base text not null,
  ativo boolean not null default true
);

alter table public.integracao_base enable row level security;
revoke all on public.integracao_base from public, anon, authenticated;

create or replace function public.enviar_aviso_base(
  p_usuario text,
  p_titulo text,
  p_preview text,
  p_projeto bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_preview text;
  v_sem_conta boolean;
begin
  if coalesce(trim(p_usuario), '') = '' or coalesce(trim(p_titulo), '') = '' then
    return;
  end if;
  v_sem_conta := not exists (
    select 1 from public.perfis p
    where public.perfil_tem_login(p.usuario, p.usuario_cofelma, trim(p_usuario))
  );
  for r in
    select dp.usuario, i.supabase_url, i.chave, i.link_base
    from public.diretorio_pessoas dp
    join public.diretorios d on d.id = dp.diretorio_id and d.ativo
    join public.integracao_base i on i.diretorio_id = d.id and i.ativo
    where dp.ativo and lower(dp.usuario) = lower(trim(p_usuario))
  loop
    v_preview := left(trim(coalesce(p_preview, '')), 280);
    if v_sem_conta then
      v_preview := left('Crie a conta no site com o usuário ' || r.usuario || '. ' || v_preview, 280);
    end if;
    begin
      perform net.http_post(
        url := rtrim(r.supabase_url, '/') || '/rest/v1/comunicacao_notificacoes',
        body := jsonb_build_object(
          'usuario', r.usuario,
          'tipo', 'mencao',
          'titulo', left(trim(p_titulo), 180),
          'preview', v_preview,
          'link', rtrim(r.link_base, '/') || '/?projeto=' || coalesce(p_projeto::text, '') || '&usuario=' || r.usuario
        ),
        params := '{}'::jsonb,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', r.chave,
          'Authorization', 'Bearer ' || r.chave,
          'Prefer', 'return=minimal'
        ),
        timeout_milliseconds := 5000
      );
    exception when others then
      null;
    end;
  end loop;
end;
$$;

revoke all on function public.enviar_aviso_base(text, text, text, bigint) from public, anon, authenticated;

create or replace function public.avisar_bases_projeto(p_id bigint, p_mensagem text, p_detalhe text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_eu text;
  v_eu_cof text;
  v_msg text := left(trim(coalesce(p_mensagem, '')), 500);
  v_det text := left(trim(coalesce(p_detalhe, '')), 500);
  r record;
begin
  if auth.uid() is null or p_id is null or not public.membro_do_projeto(p_id) then
    return;
  end if;
  if v_msg = '' then
    return;
  end if;
  select usuario, usuario_cofelma into v_eu, v_eu_cof from public.perfis where id = auth.uid();
  for r in
    select distinct x.usuario
    from (
      select pr.responsavel_usuario as usuario from public.projetos pr where pr.id = p_id
      union all
      select e.usuario from public.projeto_equipe e where e.projeto_id = p_id
      union all
      select a.responsavel_usuario from public.projeto_acoes a where a.projeto_id = p_id
    ) x
    where coalesce(x.usuario, '') <> ''
      and not public.perfil_tem_login(v_eu, v_eu_cof, x.usuario)
  loop
    perform public.enviar_aviso_base(r.usuario, v_msg, v_det, p_id);
  end loop;
end;
$$;

revoke all on function public.avisar_bases_projeto(bigint, text, text) from public, anon;
grant execute on function public.avisar_bases_projeto(bigint, text, text) to authenticated;

create or replace function public.salvar_projeto(payload jsonb)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_eu text;
  v_eu_cof text;
  v_eu_nome text;
  v_id bigint;
  v_nome text;
  v_desc text;
  v_resp text;
  v_resp_usuario text;
  v_resp_antigo text := '';
  v_logins_antigos text[] := array[]::text[];
  r_aviso record;
  v_status text;
  v_pri boolean;
  v_cadastro date;
  v_inicio date;
  v_fim date;
  v_ordem integer;
  v_antiga text[] := array[]::text[];
  v_detalhe text;
  v_rotulo text;
  v_itens jsonb;
  v_modelo boolean;
  v_cliente bigint;
  v_tem_cliente boolean := false;
  v_qtd integer;
  item jsonb;
  v_login text;
  v_pessoa_nome text;
  v_pessoa_login text;
  v_eq_nome text;
  v_n integer := 0;
  v_reg_data date;
  v_reg_etapa text;
  v_reg_titulo text;
  v_reg_rotulo text;
  v_reg_texto text;
  v_reg_cor text;
  v_acao_resp text;
  v_acao_login text;
  v_acao_sit text;
begin
  if v_uid is null then
    raise exception 'Faça login.';
  end if;
  select usuario, usuario_cofelma, nome into v_eu, v_eu_cof, v_eu_nome from public.perfis where id = v_uid;
  if v_eu is null then
    raise exception 'Perfil não encontrado.';
  end if;

  v_nome := left(trim(coalesce(payload->>'nome', '')), 160);
  if v_nome = '' then
    raise exception 'Informe o nome do projeto.';
  end if;
  v_status := upper(trim(coalesce(payload->>'status', 'A FAZER')));
  if v_status = 'CONCLUÍDO' or v_status = 'FEITO' then v_status := 'CONCLUIDO'; end if;
  if v_status = 'FAZENDO' or v_status = 'ANDAMENTO' then v_status := 'EM ANDAMENTO'; end if;
  if v_status = 'AFAZER' or v_status = 'TODO' then v_status := 'A FAZER'; end if;
  if v_status = 'PAUSA' or v_status = 'PAUSADA' then v_status := 'PAUSADO'; end if;
  if v_status = 'CANCELADA' or v_status = 'CANCELAR' then v_status := 'CANCELADO'; end if;
  if v_status not in ('A FAZER', 'EM ANDAMENTO', 'CONCLUIDO', 'PAUSADO', 'CANCELADO') then
    raise exception 'Status inválido.';
  end if;

  if coalesce(payload->>'cadastro', '') <> '' and payload->>'cadastro' !~ '^\d{4}-\d{2}-\d{2}' then
    raise exception 'Data de cadastro inválida.';
  end if;
  if coalesce(payload->>'inicio', '') <> '' and payload->>'inicio' !~ '^\d{4}-\d{2}-\d{2}' then
    raise exception 'Data de início inválida.';
  end if;
  if coalesce(payload->>'fim', '') <> '' and payload->>'fim' !~ '^\d{4}-\d{2}-\d{2}' then
    raise exception 'Data de fim inválida.';
  end if;
  v_cadastro := nullif(left(coalesce(payload->>'cadastro', ''), 10), '')::date;
  v_inicio := nullif(left(coalesce(payload->>'inicio', ''), 10), '')::date;
  v_fim := nullif(left(coalesce(payload->>'fim', ''), 10), '')::date;
  if v_inicio is not null and v_fim is not null and v_inicio > v_fim then
    raise exception 'A data de início é maior que a de fim.';
  end if;

  if jsonb_typeof(payload->'acoes') = 'array' and jsonb_array_length(payload->'acoes') > 40 then
    raise exception 'No máximo 40 ações por projeto.';
  end if;
  if jsonb_typeof(payload->'equipe') = 'array' and jsonb_array_length(payload->'equipe') > 20 then
    raise exception 'No máximo 20 pessoas na equipe de apoio.';
  end if;
  if jsonb_typeof(payload->'registros') = 'array' and jsonb_array_length(payload->'registros') > 80 then
    raise exception 'No máximo 80 registros por projeto.';
  end if;

  v_desc := nullif(left(trim(coalesce(payload->>'descricao', '')), 1000), '');
  v_resp := nullif(left(trim(coalesce(payload->>'responsavel', '')), 100), '');
  v_resp_usuario := nullif(left(trim(coalesce(payload->>'responsavelUsuario', '')), 100), '');
  v_pri := coalesce((payload->>'prioridadeAlta')::boolean, false);

  if coalesce(payload->>'id', '') ~ '^[0-9]+$' then
    v_id := (payload->>'id')::bigint;
  end if;
  if v_id is not null and not public.membro_do_projeto(v_id) then
    raise exception 'Projeto não encontrado.';
  end if;

  v_tem_cliente := payload ? 'clienteId';
  if v_tem_cliente and coalesce(payload->>'clienteId', '') ~ '^[0-9]+$' then
    v_cliente := (payload->>'clienteId')::bigint;
    if not exists (
      select 1 from public.gestao_clientes c
      where c.id = v_cliente and c.dono_id = v_uid
    ) then
      raise exception 'Este cliente é de outra conta.';
    end if;
  end if;

  create temporary table if not exists pg_aviso_tmp (
    usuario text primary key,
    mensagem text not null
  ) on commit drop;
  delete from pg_aviso_tmp where usuario is not null;

  create temporary table if not exists pg_acao_resp_tmp (
    usuario text not null,
    texto text not null,
    primary key (usuario, texto)
  ) on commit drop;
  delete from pg_acao_resp_tmp where usuario is not null;

  if v_id is not null then
    select coalesce(array_agg(distinct lower(s.x)), array[]::text[])
    into v_logins_antigos
    from (
      select pr.responsavel_usuario as x from public.projetos pr where pr.id = v_id
      union all
      select e.usuario from public.projeto_equipe e where e.projeto_id = v_id
      union all
      select a.responsavel_usuario from public.projeto_acoes a where a.projeto_id = v_id
    ) s
    where coalesce(s.x, '') <> '';
  end if;
  v_resp_usuario := public.canonizar_login(v_resp_usuario, v_logins_antigos);
  if v_resp_usuario is not null and v_resp is null then
    select coalesce(
      (select nome from public.perfis where lower(usuario) = lower(v_resp_usuario) limit 1),
      (select nome from public.diretorio_pessoas where ativo and lower(usuario) = lower(v_resp_usuario) limit 1)
    ) into v_pessoa_nome;
    if v_pessoa_nome is not null then v_resp := left(v_pessoa_nome, 100); end if;
  end if;

  if v_id is null then
    select coalesce(max(ordem), -1) + 1 into v_ordem from public.projetos where status = v_status;
    insert into public.projetos (
      nome, descricao, responsavel, responsavel_usuario, prazo, data_cadastro, data_inicio,
      status, prioridade_alta, ordem, criado_por, criado_por_id, cliente_id
    ) values (
      v_nome, v_desc, v_resp, v_resp_usuario, v_fim, coalesce(v_cadastro, current_date), v_inicio,
      v_status, v_pri, v_ordem, v_eu, v_uid, v_cliente
    ) returning id into v_id;
  else
    select coalesce(responsavel_usuario, '') into v_resp_antigo
    from public.projetos where id = v_id;
    if not found then
      raise exception 'Projeto não encontrado.';
    end if;
    select coalesce(array_agg(lower(usuario)), array[]::text[]) into v_antiga
    from public.projeto_equipe
    where projeto_id = v_id and coalesce(usuario, '') <> '';

    update public.projetos set
      nome = v_nome,
      descricao = v_desc,
      responsavel = v_resp,
      responsavel_usuario = v_resp_usuario,
      prazo = v_fim,
      data_cadastro = v_cadastro,
      data_inicio = v_inicio,
      status = v_status,
      prioridade_alta = v_pri,
      cliente_id = case when v_tem_cliente then v_cliente else cliente_id end,
      atualizado_em = now()
    where id = v_id;

    insert into pg_acao_resp_tmp (usuario, texto)
    select lower(responsavel_usuario), lower(left(trim(texto), 300))
    from public.projeto_acoes
    where projeto_id = v_id and coalesce(responsavel_usuario, '') <> ''
    on conflict do nothing;

    delete from public.projeto_acoes where projeto_id = v_id;
    delete from public.projeto_equipe where projeto_id = v_id;
    delete from public.projeto_registros where projeto_id = v_id;
  end if;

  v_n := 0;
  if jsonb_typeof(payload->'acoes') = 'array' then
    for item in select value from jsonb_array_elements(payload->'acoes') loop
      if length(trim(coalesce(item->>'texto', ''))) = 0 then continue; end if;
      v_acao_resp := nullif(left(trim(coalesce(item->>'responsavel', '')), 100), '');
      v_acao_login := public.canonizar_login(item->>'responsavelUsuario', v_logins_antigos);
      if v_acao_login is not null and v_acao_resp is null then
        select coalesce(
          (select nome from public.perfis where lower(usuario) = lower(v_acao_login) limit 1),
          (select nome from public.diretorio_pessoas where ativo and lower(usuario) = lower(v_acao_login) limit 1)
        ) into v_pessoa_nome;
        if v_pessoa_nome is not null then v_acao_resp := left(v_pessoa_nome, 100); end if;
      end if;
      v_acao_sit := lower(trim(coalesce(item->>'situacao', '')));
      if v_acao_sit not in ('nao_iniciada', 'iniciada', 'finalizada') then
        v_acao_sit := case
          when coalesce((item->>'feito')::boolean, false) then 'finalizada'
          else 'nao_iniciada'
        end;
      end if;
      insert into public.projeto_acoes (
        projeto_id, texto, nivel, feito, situacao, prioridade_alta, atrasado, ordem, responsavel, responsavel_usuario
      )
      values (
        v_id,
        left(trim(item->>'texto'), 300),
        least(3, greatest(1, coalesce((item->>'nivel')::int, 1))),
        v_acao_sit = 'finalizada',
        v_acao_sit,
        coalesce((item->>'prioridadeAlta')::boolean, false),
        coalesce((item->>'atrasado')::boolean, false),
        v_n,
        v_acao_resp,
        v_acao_login
      );
      v_n := v_n + 1;
    end loop;
  end if;

  v_n := 0;
  if jsonb_typeof(payload->'equipe') = 'array' then
    for item in select value from jsonb_array_elements(payload->'equipe') loop
      v_eq_nome := left(trim(coalesce(item->>'nome', '')), 120);
      v_login := public.canonizar_login(item->>'usuario', v_logins_antigos);
      if v_eq_nome = '' and v_login is null then continue; end if;
      if v_login is not null and v_eq_nome = '' then
        select coalesce(
          (select nome from public.perfis where lower(usuario) = lower(v_login) limit 1),
          (select nome from public.diretorio_pessoas where ativo and lower(usuario) = lower(v_login) limit 1)
        ) into v_pessoa_nome;
        if v_pessoa_nome is not null then v_eq_nome := left(v_pessoa_nome, 120); end if;
      end if;
      if v_eq_nome = '' then continue; end if;
      if v_login is not null and exists (
        select 1 from public.projeto_equipe where projeto_id = v_id and lower(usuario) = lower(v_login)
      ) then
        continue;
      end if;
      if v_n >= 20 then
        raise exception 'No máximo 20 pessoas na equipe de apoio.';
      end if;
      insert into public.projeto_equipe (projeto_id, nome, usuario, ordem)
      values (v_id, v_eq_nome, v_login, v_n);
      v_n := v_n + 1;
    end loop;
  end if;

  v_n := 0;
  if jsonb_typeof(payload->'registros') = 'array' then
    for item in select value from jsonb_array_elements(payload->'registros') loop
      v_reg_titulo := left(trim(coalesce(item->>'titulo', '')), 120);
      v_reg_etapa := trim(coalesce(item->>'etapa', ''));
      v_reg_texto := nullif(left(trim(coalesce(item->>'texto', '')), 500), '');
      v_reg_rotulo := nullif(left(trim(coalesce(item->>'rotulo', '')), 80), '');
      if coalesce(item->>'data', '') !~ '^\d{4}-\d{2}-\d{2}' then
        if v_reg_titulo = '' and v_reg_texto is null then continue; end if;
        raise exception 'Informe a data do registro.';
      end if;
      if v_reg_titulo = '' then
        raise exception 'Informe o título do registro.';
      end if;
      if v_reg_etapa not in ('pesquisa', 'faca', 'modelagem', 'arte', 'ajuste', 'grafica', 'outro') then
        raise exception 'Etapa do registro inválida.';
      end if;
      if v_reg_etapa = 'outro' and v_reg_rotulo is null then
        raise exception 'Informe o nome da etapa.';
      end if;
      v_reg_data := left(item->>'data', 10)::date;
      v_reg_cor := null;
      if v_reg_etapa = 'outro' and coalesce(item->>'cor', '') ~ '^#[0-9a-fA-F]{6}$' then
        v_reg_cor := lower(item->>'cor');
      end if;
      if v_reg_etapa <> 'outro' then
        v_reg_rotulo := null;
      end if;
      insert into public.projeto_registros (projeto_id, data, etapa, rotulo, titulo, texto, cor, ordem)
      values (v_id, v_reg_data, v_reg_etapa, v_reg_rotulo, v_reg_titulo, v_reg_texto, v_reg_cor, v_n);
      v_n := v_n + 1;
    end loop;
  end if;

  if payload ? 'modelo' then
    v_modelo := coalesce((payload->>'modelo')::boolean, false);
    if v_modelo then
      select count(*) into v_qtd from public.projeto_modelos where projeto_id is distinct from v_id;
      if v_qtd >= 20 and not exists (select 1 from public.projeto_modelos where projeto_id = v_id) then
        raise exception 'No máximo 20 modelos.';
      end if;
      select jsonb_build_object(
        'nome', v_nome,
        'descricao', coalesce(v_desc, ''),
        'responsavel', coalesce(v_resp, ''),
        'responsavelUsuario', coalesce(v_resp_usuario, ''),
        'prioridadeAlta', v_pri,
        'status', v_status,
        'equipe', coalesce((
          select jsonb_agg(jsonb_build_object('nome', nome, 'usuario', coalesce(usuario, '')) order by ordem)
          from public.projeto_equipe where projeto_id = v_id
        ), '[]'::jsonb),
        'acoes', coalesce((
          select jsonb_agg(jsonb_build_object(
            'texto', texto,
            'nivel', nivel,
            'prioridadeAlta', prioridade_alta,
            'atrasado', atrasado,
            'responsavel', coalesce(responsavel, ''),
            'responsavelUsuario', coalesce(responsavel_usuario, '')
          ) order by ordem)
          from public.projeto_acoes where projeto_id = v_id
        ), '[]'::jsonb)
      ) into v_itens;
      insert into public.projeto_modelos (projeto_id, nome, itens, criado_por)
      values (v_id, v_nome, v_itens, v_eu)
      on conflict (projeto_id) do update
        set nome = excluded.nome, itens = excluded.itens, criado_por = excluded.criado_por;
    else
      delete from public.projeto_modelos where projeto_id = v_id;
    end if;
  end if;

  v_rotulo := case v_status
    when 'A FAZER' then 'A fazer'
    when 'EM ANDAMENTO' then 'Em andamento'
    when 'CONCLUIDO' then 'Concluído'
    when 'PAUSADO' then 'Pausado'
    when 'CANCELADO' then 'Cancelado'
    else v_status
  end;
  v_detalhe := left('Por ' || v_eu_nome || '. Status: ' || v_rotulo || '.', 500);

  insert into pg_aviso_tmp (usuario, mensagem)
  select a.responsavel_usuario,
    case
      when count(*) = 1 then left('Você é o responsável da ação "' || left(min(a.texto), 80) || '" no projeto ' || v_nome || '.', 500)
      else left('Você é o responsável de ' || count(*)::text || ' ações no projeto ' || v_nome || '.', 500)
    end
  from public.projeto_acoes a
  where a.projeto_id = v_id
    and coalesce(a.responsavel_usuario, '') <> ''
    and not exists (
      select 1 from pg_acao_resp_tmp t
      where t.usuario = lower(a.responsavel_usuario)
        and t.texto = lower(left(trim(a.texto), 300))
    )
  group by a.responsavel_usuario
  on conflict (usuario) do update set mensagem = excluded.mensagem;

  if coalesce(v_resp_usuario, '') <> '' and lower(v_resp_usuario) <> lower(v_resp_antigo) then
    insert into pg_aviso_tmp (usuario, mensagem)
    values (v_resp_usuario, left('Você é o responsável do projeto ' || v_nome || '.', 500))
    on conflict (usuario) do update set mensagem = excluded.mensagem;
  end if;

  insert into pg_aviso_tmp (usuario, mensagem)
  select e.usuario, left('Você entrou na equipe de apoio do projeto ' || v_nome || '.', 500)
  from public.projeto_equipe e
  where e.projeto_id = v_id
    and coalesce(e.usuario, '') <> ''
    and not (lower(e.usuario) = any (v_antiga))
  on conflict (usuario) do nothing;

  insert into pg_aviso_tmp (usuario, mensagem)
  select e.usuario, left('O projeto ' || v_nome || ' foi atualizado.', 500)
  from public.projeto_equipe e
  where e.projeto_id = v_id
    and coalesce(e.usuario, '') <> ''
    and lower(e.usuario) = any (v_antiga)
  on conflict (usuario) do nothing;

  if coalesce(v_resp_usuario, '') <> '' and lower(v_resp_usuario) = lower(v_resp_antigo) then
    insert into pg_aviso_tmp (usuario, mensagem)
    values (v_resp_usuario, left('O projeto ' || v_nome || ' foi atualizado.', 500))
    on conflict (usuario) do nothing;
  end if;

  insert into pg_aviso_tmp (usuario, mensagem)
  select distinct a.responsavel_usuario, left('O projeto ' || v_nome || ' foi atualizado.', 500)
  from public.projeto_acoes a
  where a.projeto_id = v_id
    and coalesce(a.responsavel_usuario, '') <> ''
  on conflict (usuario) do nothing;

  insert into public.avisos (destinatario, projeto_id, mensagem, detalhe)
  select t.usuario, v_id, t.mensagem, v_detalhe
  from pg_aviso_tmp t
  where t.mensagem <> ''
    and not public.perfil_tem_login(v_eu, v_eu_cof, t.usuario)
    and exists (
      select 1 from public.perfis p
      where public.perfil_tem_login(p.usuario, p.usuario_cofelma, t.usuario)
    );

  for r_aviso in
    select t.usuario, t.mensagem
    from pg_aviso_tmp t
    where t.mensagem <> ''
      and not public.perfil_tem_login(v_eu, v_eu_cof, t.usuario)
  loop
    perform public.enviar_aviso_base(r_aviso.usuario, r_aviso.mensagem, v_detalhe, v_id);
  end loop;

  return v_id;
end;
$$;

revoke all on function public.salvar_projeto(jsonb) from public;
grant execute on function public.salvar_projeto(jsonb) to authenticated;

create or replace function public.ver_convite(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('email', c.email, 'projeto', pr.nome)
  from public.projeto_convites c
  join public.projetos pr on pr.id = c.projeto_id
  where c.token = left(coalesce(p_token, ''), 80)
  limit 1;
$$;

revoke all on function public.ver_convite(text) from public;
grant execute on function public.ver_convite(text) to anon, authenticated;

create or replace function public.convidar_projeto(p_id bigint, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_token text;
  v_uid uuid := auth.uid();
  v_eu text;
  v_nome text;
  v_user uuid;
  v_aceito timestamptz;
  v_ja_aceito boolean := false;
  v_qtd integer;
begin
  if v_uid is null then
    raise exception 'Faça login.';
  end if;
  if not public.membro_do_projeto(p_id) then
    raise exception 'Salve o projeto antes de convidar.';
  end if;
  v_email := lower(trim(coalesce(p_email, '')));
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'Informe um e-mail válido.';
  end if;
  if v_email = lower(coalesce(auth.jwt()->>'email', '')) then
    raise exception 'Você já participa deste projeto.';
  end if;
  select nome into v_nome from public.projetos where id = p_id;
  select usuario into v_eu from public.perfis where id = v_uid;
  select id into v_user from auth.users where lower(email) = v_email limit 1;
  select token, aceito_em is not null into v_token, v_ja_aceito
  from public.projeto_convites
  where projeto_id = p_id and email = v_email;
  if not found then
    v_ja_aceito := false;
    select count(*) into v_qtd from public.projeto_convites where projeto_id = p_id;
    if v_qtd >= 30 then
      raise exception 'No máximo 30 convites neste projeto.';
    end if;
    v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    v_aceito := case when v_user is not null then now() else null end;
    insert into public.projeto_convites (projeto_id, email, token, aceito_em, convidado_por)
    values (p_id, v_email, v_token, v_aceito, left(coalesce(v_eu, ''), 100));
  else
    v_ja_aceito := coalesce(v_ja_aceito, false);
    v_aceito := case when v_user is not null then now() else null end;
    update public.projeto_convites
    set aceito_em = coalesce(aceito_em, v_aceito)
    where projeto_id = p_id and email = v_email
    returning aceito_em into v_aceito;
  end if;
  if v_user is not null and not v_ja_aceito then
    insert into public.avisos (destinatario, projeto_id, mensagem, detalhe)
    select p.usuario, p_id,
      left('Você foi convidado para o projeto ' || coalesce(v_nome, '') || '.', 500),
      left('Por ' || coalesce((select nome from public.perfis where id = v_uid), '') || '.', 500)
    from public.perfis p
    where p.id = v_user
      and lower(p.usuario) <> lower(coalesce(v_eu, ''));
  end if;
  return jsonb_build_object(
    'email', v_email,
    'token', v_token,
    'cadastrado', v_user is not null,
    'aceito', v_aceito is not null
  );
end;
$$;

revoke all on function public.convidar_projeto(bigint, text) from public;
grant execute on function public.convidar_projeto(bigint, text) to authenticated;

create or replace function public.aceitar_convite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_email text;
  v_projeto bigint;
begin
  if auth.uid() is null then
    raise exception 'Faça login.';
  end if;
  select id, email, projeto_id into v_id, v_email, v_projeto
  from public.projeto_convites
  where token = left(coalesce(p_token, ''), 80);
  if v_id is null then
    raise exception 'Convite não encontrado.';
  end if;
  if lower(v_email) <> lower(coalesce(auth.jwt()->>'email', '')) then
    raise exception 'Este convite é para outro e-mail.';
  end if;
  update public.projeto_convites
  set aceito_em = coalesce(aceito_em, now())
  where id = v_id;
  return jsonb_build_object('projetoId', v_projeto, 'email', v_email);
end;
$$;

revoke all on function public.aceitar_convite(text) from public;
grant execute on function public.aceitar_convite(text) to authenticated;

create or replace function public.aceitar_convites_pendentes()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ids jsonb;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;
  with upd as (
    update public.projeto_convites
    set aceito_em = now()
    where aceito_em is null
      and lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
    returning projeto_id
  )
  select coalesce(jsonb_agg(projeto_id), '[]'::jsonb) into v_ids from upd;
  return coalesce(v_ids, '[]'::jsonb);
end;
$$;

revoke all on function public.aceitar_convites_pendentes() from public;
grant execute on function public.aceitar_convites_pendentes() to authenticated;

create or replace function public.revogar_convite(p_convite bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_projeto bigint;
begin
  if auth.uid() is null then
    raise exception 'Faça login.';
  end if;
  select projeto_id into v_projeto from public.projeto_convites where id = p_convite;
  if v_projeto is null or not public.membro_do_projeto(v_projeto) then
    raise exception 'Convite não encontrado.';
  end if;
  delete from public.projeto_convites where id = p_convite;
end;
$$;

revoke all on function public.revogar_convite(bigint) from public;
grant execute on function public.revogar_convite(bigint) to authenticated;

create table if not exists public.gestores (
  id uuid primary key references auth.users (id) on delete cascade
);

alter table public.gestores enable row level security;
revoke all on public.gestores from public, anon, authenticated;

insert into public.gestores (id)
select id from auth.users where lower(email) = 'rodrigo.lara@rede.ulbra.br'
on conflict (id) do nothing;

create or replace function public.sou_gestor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.gestores where id = auth.uid());
$$;

revoke all on function public.sou_gestor() from public, anon;
grant execute on function public.sou_gestor() to authenticated;

create or replace function public.painel_assinaturas()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_json jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.gestores where id = auth.uid()) then
    raise exception 'Sem permissão.';
  end if;
  select jsonb_build_object(
    'contas', (select count(*) from auth.users),
    'projetos', (select count(*) from public.projetos),
    'acessos7', (select count(*) from auth.users where last_sign_in_at >= now() - interval '7 days'),
    'convitesPendentes', (select count(*) from public.projeto_convites where aceito_em is null),
    'diretorios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'nome', d.nome,
        'pessoas', (select count(*) from public.diretorio_pessoas dp where dp.diretorio_id = d.id and dp.ativo)
      ) order by d.nome)
      from public.diretorios d
      where d.ativo
    ), '[]'::jsonb),
    'pessoas', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.ultimo_acesso desc nulls last, x.cadastro desc)
      from (
        select
          coalesce(p.nome, split_part(u.email, '@', 1)) as nome,
          u.email,
          coalesce(p.usuario, '') as usuario,
          coalesce(p.usuario_cofelma, '') as usuario_cofelma,
          coalesce((
            select jsonb_agg(pd.diretorio_id order by pd.diretorio_id)
            from public.perfil_diretorios pd
            where pd.perfil_id = p.id
          ), '[]'::jsonb) as bases,
          u.created_at as cadastro,
          u.last_sign_in_at as ultimo_acesso,
          (select count(*) from public.projetos pr where pr.criado_por_id = u.id) as criou,
          coalesce(part.qtd, 0) as participa,
          coalesce(part.lista, '[]'::jsonb) as projetos
        from auth.users u
        left join public.perfis p on p.id = u.id
        left join lateral (
          select
            count(*)::int as qtd,
            jsonb_agg(
              jsonb_build_object(
                'id', pr.id,
                'nome', pr.nome,
                'status', pr.status,
                'papel', coalesce((
                  select string_agg(papel, ', ' order by ordem)
                  from (
                    select 1 as ordem, 'Criou' as papel where pr.criado_por_id = u.id
                    union all
                    select 2, 'Responsável'
                    where public.perfil_tem_login(p.usuario, p.usuario_cofelma, pr.responsavel_usuario)
                    union all
                    select 3, 'Equipe'
                    where exists (
                      select 1 from public.projeto_equipe e
                      where e.projeto_id = pr.id
                        and public.perfil_tem_login(p.usuario, p.usuario_cofelma, e.usuario)
                    )
                    union all
                    select 4, 'Ação'
                    where exists (
                      select 1 from public.projeto_acoes a
                      where a.projeto_id = pr.id
                        and public.perfil_tem_login(p.usuario, p.usuario_cofelma, a.responsavel_usuario)
                    )
                    union all
                    select 5, 'Convite'
                    where exists (
                      select 1 from public.projeto_convites c
                      where c.projeto_id = pr.id
                        and c.aceito_em is not null
                        and coalesce(u.email, '') <> ''
                        and lower(c.email) = lower(u.email)
                    )
                  ) papeis
                ), '')
              )
              order by pr.nome
            ) as lista
          from public.projetos pr
          where pr.criado_por_id = u.id
            or public.perfil_tem_login(p.usuario, p.usuario_cofelma, pr.responsavel_usuario)
            or exists (
              select 1 from public.projeto_equipe e
              where e.projeto_id = pr.id
                and public.perfil_tem_login(p.usuario, p.usuario_cofelma, e.usuario)
            )
            or exists (
              select 1 from public.projeto_acoes a
              where a.projeto_id = pr.id
                and public.perfil_tem_login(p.usuario, p.usuario_cofelma, a.responsavel_usuario)
            )
            or exists (
              select 1 from public.projeto_convites c
              where c.projeto_id = pr.id
                and c.aceito_em is not null
                and coalesce(u.email, '') <> ''
                and lower(c.email) = lower(u.email)
            )
        ) part on true
      ) x
    ), '[]'::jsonb)
  ) into v_json;
  return v_json;
end;
$$;

revoke all on function public.painel_assinaturas() from public, anon;
grant execute on function public.painel_assinaturas() to authenticated;

alter table public.perfis enable row level security;
alter table public.projetos enable row level security;
alter table public.projeto_acoes enable row level security;
alter table public.projeto_equipe enable row level security;
alter table public.projeto_registros enable row level security;
alter table public.projeto_entregaveis enable row level security;
alter table public.projeto_comentarios enable row level security;
alter table public.projeto_modelos enable row level security;
alter table public.avisos enable row level security;

drop policy if exists perfis_ler on public.perfis;
create policy perfis_ler on public.perfis for select to authenticated using (true);
drop policy if exists perfis_atualizar on public.perfis;
create policy perfis_atualizar on public.perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists projetos_membros on public.projetos;
create policy projetos_membros on public.projetos for all to authenticated
  using (public.membro_do_projeto(id)) with check (public.membro_do_projeto(id));
drop policy if exists acoes_membros on public.projeto_acoes;
create policy acoes_membros on public.projeto_acoes for all to authenticated
  using (public.membro_do_projeto(projeto_id)) with check (public.membro_do_projeto(projeto_id));
drop policy if exists equipe_membros on public.projeto_equipe;
create policy equipe_membros on public.projeto_equipe for all to authenticated
  using (public.membro_do_projeto(projeto_id)) with check (public.membro_do_projeto(projeto_id));
drop policy if exists registros_membros on public.projeto_registros;
create policy registros_membros on public.projeto_registros for all to authenticated
  using (public.membro_do_projeto(projeto_id)) with check (public.membro_do_projeto(projeto_id));
drop policy if exists entregaveis_membros on public.projeto_entregaveis;
create policy entregaveis_membros on public.projeto_entregaveis for all to authenticated
  using (public.membro_do_projeto(projeto_id)) with check (public.membro_do_projeto(projeto_id));
drop policy if exists modelos_membros on public.projeto_modelos;
create policy modelos_membros on public.projeto_modelos for all to authenticated
  using (projeto_id is null or public.membro_do_projeto(projeto_id))
  with check (projeto_id is null or public.membro_do_projeto(projeto_id));
drop policy if exists convites_ler on public.projeto_convites;
create policy convites_ler on public.projeto_convites for select to authenticated
  using (
    public.membro_do_projeto(projeto_id)
    or lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
  );

alter table public.projeto_convites enable row level security;
alter table public.tags enable row level security;
alter table public.projeto_tags enable row level security;

drop policy if exists tags_minhas on public.tags;
create policy tags_minhas on public.tags for all to authenticated
  using (dono = auth.uid()) with check (dono = auth.uid());
drop policy if exists projeto_tags_minhas on public.projeto_tags;
create policy projeto_tags_minhas on public.projeto_tags for all to authenticated
  using (
    public.membro_do_projeto(projeto_id)
    and exists (select 1 from public.tags t where t.id = tag_id and t.dono = auth.uid())
  )
  with check (
    public.membro_do_projeto(projeto_id)
    and exists (select 1 from public.tags t where t.id = tag_id and t.dono = auth.uid())
  );

drop policy if exists comentarios_ler on public.projeto_comentarios;
create policy comentarios_ler on public.projeto_comentarios for select to authenticated
  using (public.membro_do_projeto(projeto_id));
drop policy if exists comentarios_gravar on public.projeto_comentarios;
create policy comentarios_gravar on public.projeto_comentarios for insert to authenticated
  with check (public.membro_do_projeto(projeto_id));
drop policy if exists comentarios_apagar on public.projeto_comentarios;
create policy comentarios_apagar on public.projeto_comentarios for delete to authenticated
  using (
    public.membro_do_projeto(projeto_id)
    and (
      lower(coalesce(usuario, '')) = (select lower(usuario) from public.perfis where id = auth.uid())
      or lower(coalesce(criado_por, '')) = (select lower(nome) from public.perfis where id = auth.uid())
      or lower(coalesce(criado_por, '')) = (select lower(usuario) from public.perfis where id = auth.uid())
    )
  );

drop policy if exists avisos_ler on public.avisos;
create policy avisos_ler on public.avisos for select to authenticated
  using (exists (
    select 1 from public.perfis p
    where p.id = auth.uid()
      and public.perfil_tem_login(p.usuario, p.usuario_cofelma, destinatario)
  ));
drop policy if exists avisos_atualizar on public.avisos;
create policy avisos_atualizar on public.avisos for update to authenticated
  using (exists (
    select 1 from public.perfis p
    where p.id = auth.uid()
      and public.perfil_tem_login(p.usuario, p.usuario_cofelma, destinatario)
  ))
  with check (exists (
    select 1 from public.perfis p
    where p.id = auth.uid()
      and public.perfil_tem_login(p.usuario, p.usuario_cofelma, destinatario)
  ));
drop policy if exists avisos_gravar on public.avisos;
create policy avisos_gravar on public.avisos for insert to authenticated with check (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.perfis, public.projetos, public.projeto_acoes, public.projeto_equipe,
  public.projeto_registros, public.projeto_entregaveis, public.projeto_comentarios,
  public.projeto_modelos, public.avisos, public.tags, public.projeto_tags,
  public.gestao_clientes, public.gestao_cliente_passos
to authenticated;
grant select on public.projeto_convites to authenticated;
revoke insert, update, delete on public.projeto_convites from authenticated, anon;
grant usage, select on all sequences in schema public to authenticated;
revoke all on
  public.perfis, public.projetos, public.projeto_acoes, public.projeto_equipe,
  public.projeto_registros, public.projeto_entregaveis, public.projeto_comentarios,
  public.projeto_modelos, public.avisos, public.projeto_convites,
  public.tags, public.projeto_tags, public.gestao_clientes, public.gestao_cliente_passos
from anon;

alter table public.gestao_clientes enable row level security;
alter table public.gestao_cliente_passos enable row level security;

drop policy if exists clientes_dono on public.gestao_clientes;
create policy clientes_dono on public.gestao_clientes for all to authenticated
  using (dono_id = auth.uid())
  with check (dono_id = auth.uid());
drop policy if exists clientes_ler_projeto on public.gestao_clientes;
create policy clientes_ler_projeto on public.gestao_clientes for select to authenticated
  using (exists (
    select 1 from public.projetos pr
    where pr.cliente_id = gestao_clientes.id and public.membro_do_projeto(pr.id)
  ));

drop policy if exists passos_dono on public.gestao_cliente_passos;
create policy passos_dono on public.gestao_cliente_passos for all to authenticated
  using (exists (
    select 1 from public.gestao_clientes c
    where c.id = gestao_cliente_passos.cliente_id and c.dono_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.gestao_clientes c
    where c.id = gestao_cliente_passos.cliente_id and c.dono_id = auth.uid()
  ));

insert into storage.buckets (id, name, public, file_size_limit)
values ('entregaveis', 'entregaveis', false, 3145728)
on conflict (id) do update set public = false, file_size_limit = 3145728;

drop policy if exists entregaveis_ler on storage.objects;
create policy entregaveis_ler on storage.objects for select to authenticated
  using (bucket_id = 'entregaveis');
drop policy if exists entregaveis_gravar on storage.objects;
create policy entregaveis_gravar on storage.objects for insert to authenticated
  with check (bucket_id = 'entregaveis');
drop policy if exists entregaveis_atualizar on storage.objects;
create policy entregaveis_atualizar on storage.objects for update to authenticated
  using (bucket_id = 'entregaveis') with check (bucket_id = 'entregaveis');
drop policy if exists entregaveis_apagar on storage.objects;
create policy entregaveis_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'entregaveis');

create or replace function public.limite_comentarios()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.projeto_comentarios where projeto_id = new.projeto_id) >= 200 then
    raise exception 'No máximo 200 comentários.';
  end if;
  return new;
end;
$$;

drop trigger if exists limite_comentarios on public.projeto_comentarios;
create trigger limite_comentarios
  before insert on public.projeto_comentarios
  for each row execute function public.limite_comentarios();

update public.projetos pr
set criado_por_id = (
  select p.id from public.perfis p
  where lower(coalesce(pr.criado_por, '')) in (lower(p.usuario), lower(p.nome))
  order by p.criado_em
  limit 1
)
where pr.criado_por_id is null
  and exists (
    select 1 from public.perfis p
    where lower(coalesce(pr.criado_por, '')) in (lower(p.usuario), lower(p.nome))
  );

do $$
begin
  alter publication supabase_realtime add table public.avisos;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
