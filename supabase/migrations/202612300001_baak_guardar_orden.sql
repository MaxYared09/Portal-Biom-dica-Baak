create or replace function public.baak_guardar_orden(p_asset text,p_doc jsonb,p_pdf text) returns void language plpgsql security invoker set search_path='' as $$
declare state_doc jsonb; asset_index integer; docs jsonb; file_size integer;
begin
 if not exists(select 1 from public.portal_admin where user_id=(select auth.uid())) then raise exception 'Se requiere administrador'; end if;
 if p_doc->>'type' is distinct from 'Orden de servicio' or nullif(trim(p_doc->>'reference'),'') is null or (p_doc->>'id')::uuid is null then raise exception 'Orden incompleta'; end if;
 select payload into strict state_doc from public.portal_state where id=1 for update;
 select (n-1)::integer,coalesce(a->'docs','[]'::jsonb) into strict asset_index,docs from jsonb_array_elements(state_doc->'inventory') with ordinality x(a,n) where a->>'id'=p_asset;
 if exists(select 1 from jsonb_array_elements(docs) d where d->>'id'=p_doc->>'id') then return; end if;
 if p_pdf is null or left(p_pdf,8)<>'JVBERi0x' then raise exception 'PDF inválido'; end if;
 file_size:=octet_length(decode(p_pdf,'base64'));
 if file_size>20971520 then raise exception 'El PDF supera 20 MB'; end if;
 insert into public.portal_files(id,name,mime_type,size,data_url) values (p_doc->>'id',p_doc->>'name','application/pdf',file_size,'data:application/pdf;base64,'||p_pdf);
 update public.portal_state set payload=jsonb_set(state_doc,array['inventory',asset_index::text,'docs'],docs||jsonb_build_array(p_doc)),revision=revision+1 where id=1;
 if not found then raise exception 'No se pudo guardar'; end if;
end $$;
revoke all on function public.baak_guardar_orden(text,jsonb,text) from public,anon;
grant execute on function public.baak_guardar_orden(text,jsonb,text) to authenticated;