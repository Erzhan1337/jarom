-- Выполняется один раз в SQL Editor проекта Neon. Повторный запуск данные не трогает.

-- Единственная строка: чьё это хранилище и номер последнего изменения.
create table if not exists space (
  one        boolean primary key default true check (one),
  id         uuid not null default gen_random_uuid(),
  salt       text,
  token_hash text,
  rev        bigint not null default 0
);
insert into space default values on conflict do nothing;

-- data: текст, зашифрованный в браузере. null: запись удалена, строка остаётся, чтобы об этом узнали все устройства.
create table if not exists records (
  kind text not null,
  id   text not null,
  rev  bigint not null unique,
  data text,
  primary key (kind, id)
);

-- Занимает пустой сервер. Второй раз не сработает.
create or replace function jarom_claim(p_salt text, p_hash text) returns boolean
language plpgsql as $$
begin
  update space set salt = p_salt, token_hash = p_hash where token_hash is null;
  return found;
end $$;

-- Изменения после номера p_since, не больше 500 записей и примерно 2 МБ за раз. null: чужой запрос.
create or replace function jarom_changes(p_hash text, p_since bigint) returns text
language sql stable as $$
  select json_build_object(
    'space', s.id,
    'rev', s.rev,
    'items', coalesce((
      select json_agg(json_build_object('kind', page.kind, 'id', page.id, 'rev', page.rev, 'data', page.data) order by page.rev)
      from (
        select r.*, sum(coalesce(length(r.data), 0)) over (order by r.rev) - coalesce(length(r.data), 0) as before
        from (select * from records where rev > p_since order by rev limit 500) r
      ) page
      -- Первая запись проходит всегда, какой бы большой она ни была.
      where page.before < 2000000
    ), '[]'::json)
  )::text
  from space s where s.token_hash = p_hash
$$;

-- Записывает изменения. Запись принимается, только если браузер видел её последнюю версию (base),
-- иначе он сначала заберёт чужую правку и объединит её со своей.
create or replace function jarom_push(p_hash text, p_items jsonb) returns text
language plpgsql as $$
declare
  v_prev bigint;
  v_rev bigint;
  v_done jsonb := '[]';
  v_item record;
begin
  -- Блокировка строки ставит одновременные отправки в очередь: номера идут подряд и без пропусков.
  select rev into v_prev from space where token_hash = p_hash for update;
  if not found then return null; end if;
  v_rev := v_prev;

  for v_item in select * from jsonb_to_recordset(p_items) as i(kind text, id text, base bigint, data text) loop
    insert into records as r (kind, id, rev, data)
    values (v_item.kind, v_item.id, v_rev + 1, v_item.data)
    on conflict (kind, id) do update set rev = excluded.rev, data = excluded.data where r.rev = v_item.base;
    if found then
      v_rev := v_rev + 1;
      v_done := v_done || jsonb_build_object('kind', v_item.kind, 'id', v_item.id, 'rev', v_rev);
    end if;
  end loop;

  update space set rev = v_rev;
  return json_build_object('prev', v_prev, 'rev', v_rev, 'done', v_done)::text;
end $$;
