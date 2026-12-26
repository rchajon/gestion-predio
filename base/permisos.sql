-- La API entra con el usuario «api», que solo puede ejecutar las funciones que reciben una sesión, el catálogo público y las tareas de la noche.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'api') then create role api login; end if;
end $$;
revoke all on schema app from public;
grant usage on schema app to api;
revoke all on all tables in schema app from public, api;
revoke all on all functions in schema app from public, api;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prosecdef and (pg_get_function_identity_arguments(p.oid) in ('p_sesion text, p jsonb', 'p_token text, p jsonb') or p.proname in ('catalogo_publico', 'copia', 'avanzar_ejemplo', 'fotos_sobrantes', 'olvidar_fotos'))
  loop execute format('grant execute on function %s to api', f.firma); end loop;
end $$;
