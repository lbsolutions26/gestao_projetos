-- Desfaz só o que supabase/schema.sql criou.
-- Rode no SQL Editor do MESMO projeto em que o schema foi executado.
-- Não apaga usuários de Authentication nem outras tabelas.

drop trigger if exists criar_perfil_ao_cadastrar on auth.users;

do $$
begin
  alter publication supabase_realtime drop table public.avisos;
exception
  when undefined_object then null;
  when undefined_table then null;
end $$;

drop policy if exists entregaveis_ler on storage.objects;
drop policy if exists entregaveis_gravar on storage.objects;
drop policy if exists entregaveis_atualizar on storage.objects;
drop policy if exists entregaveis_apagar on storage.objects;

-- O bucket entregaveis não sai por SQL. Apague em Armazenamento, no menu do projeto.

drop trigger if exists projetos_cliente_dono_trg on public.projetos;
drop function if exists public.projetos_cliente_dono();
drop table if exists public.gestao_cliente_passos;
drop table if exists public.gestao_clientes cascade;
drop table if exists public.projeto_tags cascade;
drop table if exists public.tags cascade;
drop table if exists public.projeto_convites cascade;
drop table if exists public.avisos cascade;
drop table if exists public.projeto_modelos cascade;
drop table if exists public.projeto_comentarios cascade;
drop table if exists public.projeto_entregaveis cascade;
drop table if exists public.projeto_registros cascade;
drop table if exists public.projeto_equipe cascade;
drop table if exists public.projeto_acoes cascade;
drop table if exists public.projetos cascade;
drop trigger if exists gravar_usuario_cofelma on public.perfis;
drop table if exists public.perfis cascade;

drop function if exists public.avisar_bases_projeto(bigint, text, text);
drop function if exists public.enviar_aviso_base(text, text, text, bigint);
drop table if exists public.integracao_base;
drop function if exists public.definir_bases_conta(text, bigint[]);
drop function if exists public.criar_diretorio(text);
drop function if exists public.minhas_pessoas_base();
drop function if exists public.canonizar_login(text, text[]);
drop table if exists public.perfil_diretorios;
drop table if exists public.diretorio_pessoas;
drop table if exists public.diretorios;
drop function if exists public.painel_assinaturas();
drop function if exists public.sou_gestor();
drop table if exists public.gestores;
drop function if exists public.revogar_convite(bigint);
drop function if exists public.aceitar_convites_pendentes();
drop function if exists public.aceitar_convite(text);
drop function if exists public.convidar_projeto(bigint, text);
drop function if exists public.ver_convite(text);
drop function if exists public.membro_do_projeto(bigint);
drop function if exists public.definir_usuario_cofelma(text);
drop function if exists public.gravar_usuario_cofelma();
drop function if exists public.salvar_projeto(jsonb);
drop function if exists public.perfil_tem_login(text, text, text);
drop function if exists public.limite_comentarios();
drop function if exists public.criar_perfil();
drop function if exists public.usuario_disponivel(text);
drop function if exists public.resolver_login_cadastro(text);
