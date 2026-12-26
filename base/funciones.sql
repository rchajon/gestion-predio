-- Todas las reglas del negocio. La API solo puede ejecutar estas funciones: no tiene permiso sobre las tablas.
-- Este archivo se vuelve a aplicar completo cada vez que cambia. Por eso empieza quitando las vistas y lo que depende de ellas.
drop view if exists app.v_autos, app.v_clientes cascade;

-- ------------------------------------------------------------------ Ayudas

create or replace function app.ms(t timestamptz) returns bigint language sql immutable as
  $$ select (extract(epoch from t) * 1000)::bigint $$;
create or replace function app.fecha(ms numeric) returns timestamptz language sql immutable as
  $$ select to_timestamp(ms / 1000.0) $$;
-- La hora de Guatemala: un mes empieza a medianoche de aquí, no a medianoche UTC.
create or replace function app.gt(t timestamptz) returns timestamp language sql stable as
  $$ select t at time zone 'America/Guatemala' $$;
create or replace function app.utc(t timestamp) returns timestamptz language sql stable as
  $$ select t at time zone 'America/Guatemala' $$;
-- El primer instante de mañana. Lo de hoy cuenta desde que se registra, aunque su hora guardada sea el mediodía.
create or replace function app.manana() returns timestamp language sql stable as
  $$ select date_trunc('day', app.gt(now())) + interval '1 day' $$;

create or replace function app.normal(t text) returns text language sql immutable as
  $$ select translate(lower(coalesce(t, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') $$;
create or replace function app.vid(i int) returns text language sql immutable as $$ select 'V-' || lpad(i::text, 5, '0') $$;
create or replace function app.cid(i int) returns text language sql immutable as $$ select 'C-' || lpad(i::text, 4, '0') $$;
create or replace function app.num(t text) returns int language sql immutable as
  $$ select case when t ~ '^([A-Z]-)?\d{1,9}$' then regexp_replace(t, '^[A-Z]-', '')::int end $$;
create or replace function app.quetzales(n numeric) returns text language sql immutable as
  $$ select 'Q' || to_char(n, 'FM999,999,990') $$;

create or replace function app.fallar(p_codigo text, p_mensaje text, p_campos jsonb default null) returns void language plpgsql as $$
begin
  raise exception using errcode = p_codigo, message = p_mensaje, detail = coalesce(p_campos::text, '');
end $$;

-- ------------------------------------------------------------------ Acceso

/* Quién hace la petición. Se consulta siempre, así desactivar a alguien tiene efecto inmediato. */
create or replace function app.exigir(p_sesion text, p_rol text default null) returns app.usuarios
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u app.usuarios;
begin
  select x.* into u from sesiones s join usuarios x on x.id = s.usuario_id
   where s.token = p_sesion and s.vence > now() and x.activo;
  if u.id is null then perform fallar('PA401', 'Tu sesión terminó. Entra otra vez.'); end if;
  if p_rol is not null and u.rol <> p_rol then perform fallar('PA403', 'Solo el dueño puede hacer esto.'); end if;
  -- Mientras se use, la sesión no vence. Se anota como mucho una vez por hora.
  update sesiones set vence = now() + interval '12 hours' where token = p_sesion and vence < now() + interval '11 hours';
  perform set_config('app.usuario', u.id::text, true);
  -- Desde aquí PostgreSQL rechaza cualquier escritura de una visita, venga de la función que venga.
  if u.visita then perform set_config('transaction_read_only', 'on', true); end if;
  return u;
end $$;

create or replace function app.como_json(u app.usuarios) returns jsonb language sql stable as
  $$ select jsonb_build_object('id', u.id, 'nombre', u.nombre, 'correo', u.correo, 'rol', u.rol, 'activo', u.activo, 'entra', u.clave is not null, 'visita', u.visita) $$;

create or replace function app.entrar(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  c text := lower(trim(p ->> 'correo'));
  u usuarios;
begin
  delete from intentos where fecha < now() - interval '15 minutes';
  if (select count(*) from intentos where correo = c) >= 8 then
    return jsonb_build_object('error', 'Demasiados intentos. Espera 15 minutos y vuelve a probar.');
  end if;
  select * into u from usuarios where correo = c and activo and clave is not null;
  -- Si la cuenta no existe se calcula igual una huella: tardar menos delataría qué correos están registrados.
  if u.id is null then perform crypt(coalesce(p ->> 'clave', ''), gen_salt('bf', 10)); end if;
  if u.id is null or u.clave <> crypt(coalesce(p ->> 'clave', ''), u.clave) then
    -- No se lanza un error: se desharía el registro del intento.
    insert into intentos (correo) values (coalesce(c, ''));
    return jsonb_build_object('error', 'El correo o la clave no son correctos.');
  end if;
  delete from intentos where correo = c;
  delete from sesiones where vence < now();
  insert into sesiones (token, usuario_id, vence) values (p_token, u.id, now() + interval '12 hours');
  return como_json(u);
end $$;

create or replace function app.salir(p_sesion text, p jsonb) returns jsonb
language sql security definer set search_path = app, public, pg_temp as
  $$ with x as (delete from sesiones where token = p_sesion returning 1) select jsonb_build_object('ok', true) $$;

create or replace function app.yo(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion);
begin
  return como_json(u) || (select jsonb_build_object('predio', nombre) from configuracion);
end $$;

create or replace function app.cambiar_clave(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion);
begin
  if u.clave <> crypt(coalesce(p ->> 'actual', ''), u.clave) then
    perform fallar('PA422', 'Revisa los datos marcados.', '{"actual": "Esta no es tu clave actual."}');
  end if;
  if length(coalesce(p ->> 'nueva', '')) < 8 then
    perform fallar('PA422', 'Revisa los datos marcados.', '{"nueva": "Usa al menos 8 caracteres."}');
  end if;
  update usuarios set clave = crypt(p ->> 'nueva', gen_salt('bf', 10)) where id = u.id;
  delete from sesiones where usuario_id = u.id and token <> p_sesion;
  return '{"ok": true}';
end $$;

-- ------------------------------------------------------------------ Vista base: cada carro con sus cuentas

create or replace view app.v_autos as
select v.*,
       case when s.id is not null then 'vendido' when v.fecha_disponible is not null then 'disponible' when v.en_reparacion then 'reparacion' else 'preparacion' end as fase,
       coalesce(g.total, 0) as total_gastos,
       v.precio_compra + coalesce(g.total, 0) as costo_total,
       -- Dinero que de verdad puso el predio: lo acordado en consignación no cuenta hasta que se paga.
       case when v.modalidad = 'propio' or s.id is not null then v.precio_compra else 0 end + coalesce(g.total, 0) as invertido,
       s.id as venta_id, s.fecha as venta_fecha, s.precio as venta_precio, s.forma_pago, s.comprador_id,
       s.vendedor_id, u.nombre as vendedor,
       s.precio - v.precio_compra - coalesce(g.total, 0) as ganancia,
       greatest(0, floor(extract(epoch from coalesce(s.fecha, now()) - v.fecha_compra) / 86400))::int as dias,
       -- Cuándo sale el dinero del carro: al comprarlo o, en consignación, al venderlo.
       case when v.modalidad = 'propio' then v.fecha_compra else s.fecha end as fecha_pago
  from app.vehiculos v
  left join app.ventas s on s.vehiculo_id = v.id and not s.anulada
  left join app.usuarios u on u.id = s.vendedor_id
  left join lateral (select sum(monto) as total from app.gastos where vehiculo_id = v.id and not anulado) g on true;

create or replace function app.nombre(v app.v_autos) returns text language sql immutable as
  $$ select v.marca || ' ' || v.modelo || case when v.version <> '' then ' ' || v.version else '' end || ' ' || v.anio $$;

/* La forma en que las pantallas reciben un carro. A un vendedor no le llegan costos, gastos ni ganancia. */
create or replace function app.como_json(v app.v_autos, p_costos boolean) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', app.vid(v.id), 'marca', v.marca, 'modelo', v.modelo, 'version', v.version, 'anio', v.anio, 'carroceria', v.carroceria, 'placa', v.placa,
    'modalidad', v.modalidad, 'fechaCompra', app.ms(v.fecha_compra), 'fechaDisponible', app.ms(v.fecha_disponible),
    'precioPedido', v.precio_pedido, 'fase', v.fase, 'dias', v.dias,
    'portada', (select coalesce(f.noche, f.id) from app.fotos f where f.vehiculo_id = v.id order by f.orden, f.creado limit 1),
    'ficha', jsonb_build_object('color', v.color, 'combustible', v.combustible, 'transmision', v.transmision, 'cuatroPorCuatro', v.cuatro_x_cuatro, 'motor', v.motor,
      'cilindros', v.cilindros, 'puertas', v.puertas, 'asientos', v.asientos, 'uso', v.uso, 'kilometraje', v.kilometraje, 'vin', v.vin, 'numeroMotor', v.numero_motor),
    'publicacion', jsonb_build_object('revision', v.revision, 'equipo', v.equipo, 'inactivo', v.inactivo, 'soloEfectivo', v.solo_efectivo, 'tiktok', v.tiktok,
      'destacado', v.destacado, 'descripcion', v.descripcion),
    'venta', case when v.venta_id is not null then jsonb_build_object('fecha', app.ms(v.venta_fecha), 'precio', v.venta_precio,
      'vendedor', v.vendedor, 'vendedorId', v.vendedor_id, 'formaPago', v.forma_pago, 'compradorId', app.cid(v.comprador_id)) end)
  || case when p_costos then jsonb_build_object('precioCompra', v.precio_compra, 'totalGastos', v.total_gastos, 'costoTotal', v.costo_total,
      'ganancia', v.ganancia, 'proveedorId', app.cid(v.proveedor_id)) else '{}'::jsonb end
$$;

create or replace function app.como_json(c app.clientes) returns jsonb language sql stable as $$
  select case when c.id is null then null else jsonb_build_object('id', app.cid(c.id), 'tipoDoc', c.tipo_doc, 'nombres', c.nombres,
    'apellidos', c.apellidos, 'documento', c.documento, 'nit', c.nit, 'telefono', c.telefono, 'correo', c.correo,
    'direccion', c.direccion, 'creado', app.ms(c.creado)) end
$$;

-- ------------------------------------------------------------------ Resumen y reportes

/* Lo que entró y salió entre dos fechas (la segunda no se incluye). */
create or replace function app.totales(p_desde timestamptz, p_hasta timestamptz) returns jsonb language sql stable as $$
  with a as (
    select count(*) filter (where venta_fecha >= p_desde and venta_fecha < p_hasta) as vendidos,
           coalesce(sum(venta_precio) filter (where venta_fecha >= p_desde and venta_fecha < p_hasta), 0) as ventas,
           coalesce(sum(ganancia) filter (where venta_fecha >= p_desde and venta_fecha < p_hasta), 0) as ganancia,
           coalesce(sum(costo_total) filter (where venta_fecha >= p_desde and venta_fecha < p_hasta), 0) as costo_vendidos,
           count(*) filter (where modalidad = 'propio' and fecha_compra >= p_desde and fecha_compra < p_hasta) as comprados,
           coalesce(sum(precio_compra) filter (where fecha_pago >= p_desde and fecha_pago < p_hasta), 0) as compras
      from app.v_autos
  ), g as (
    select coalesce(sum(monto), 0) as otros from app.gastos where not anulado and fecha >= p_desde and fecha < p_hasta
  )
  select jsonb_build_object('ventas', ventas, 'gastos', compras + otros, 'compras', compras, 'otrosGastos', otros, 'ganancia', ganancia,
    'vendidos', vendidos, 'costoVendidos', costo_vendidos, 'comprados', comprados) from a, g
$$;

create or replace function app.gastos_por_tipo(p_desde timestamptz, p_hasta timestamptz) returns table (tipo text, monto numeric)
language sql stable as $$
  select 'compra', sum(precio_compra) from app.v_autos where fecha_pago >= p_desde and fecha_pago < p_hasta having sum(precio_compra) > 0
  union all
  select g.tipo, sum(g.monto) from app.gastos g where not g.anulado and g.fecha >= p_desde and g.fecha < p_hasta group by g.tipo
$$;

create or replace function app.resumen(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  r text := coalesce(p ->> 'rango', 'mes');
  hoy timestamp := gt(now());
  fin timestamp := manana();
  mes timestamp := date_trunc('month', gt(now()));
  n int := case r when '3m' then 3 when '6m' then 6 else 12 end;
  d timestamp; h timestamp; ad timestamp; ah timestamp; comp text; n_meses int; total_meses int; ultimo timestamp; extremos jsonb;
begin
  perform exigir(p_sesion, 'dueno');
  if r = 'mes' then
    d := mes; h := fin; ad := mes - interval '1 month';
    ah := least(date_trunc('day', hoy - interval '1 month') + interval '1 day', mes);
    comp := 'vs. mes pasado al mismo día';
  elsif r = 'mes-pasado' then
    d := mes - interval '1 month'; h := mes; ad := mes - interval '2 months'; ah := d; comp := 'vs. el mes anterior';
  elsif r = 'anio' then
    d := date_trunc('year', hoy); h := fin; ad := d - interval '1 year';
    ah := date_trunc('day', hoy - interval '1 year') + interval '1 day'; comp := 'vs. el año pasado a esta fecha';
  else
    d := date_trunc('day', hoy - make_interval(months => n)) + interval '1 day'; h := fin;
    ad := date_trunc('day', d - make_interval(months => n)); ah := d; comp := format('vs. los %s meses anteriores', n);
  end if;
  ultimo := date_trunc('month', h - interval '1 second');
  n_meses := (extract(year from ultimo) - extract(year from d)) * 12 + extract(month from ultimo) - extract(month from d) + 1;
  total_meses := greatest(6, n_meses);

  -- Los 5 que más dejaron y, de los demás, los 5 que menos.
  with x as (
    select v, row_number() over (order by ganancia desc, id) as k, count(*) over () as total
      from v_autos v where v.venta_fecha >= utc(d) and v.venta_fecha < utc(h)
  ), y as (
    select k, k <= least(5, ceil(total / 2.0)) as mas, jsonb_build_object('id', vid((v).id), 'nombre', nombre(v), 'placa', (v).placa, 'fecha', ms((v).venta_fecha),
             'precio', (v).venta_precio, 'costo', (v).costo_total, 'ganancia', (v).ganancia, 'dias', (v).dias) as fila from x
  )
  select jsonb_build_object('masRentables', coalesce((select jsonb_agg(fila order by k) from y where mas), '[]'),
           'menosRentables', coalesce((select jsonb_agg(fila order by k desc) from (select * from y where not mas order by k desc limit 5) z), '[]')) into extremos;

  return extremos || jsonb_build_object(
    'periodo', jsonb_build_object('rango', r, 'desde', ms(utc(d)), 'hasta', ms(utc(h)) - 1, 'comparacion', comp),
    'actual', totales(utc(d), utc(h)),
    'anterior', totales(utc(ad), utc(ah)),
    'meses', (select jsonb_agg(jsonb_build_object('mes', ms(utc(m))) || (t - 'ventas' - 'gastos' - 'costoVendidos' - 'comprados') order by m)
                from (select m, totales(utc(m), utc(least(m + interval '1 month', h))) as t
                        from generate_series(ultimo - make_interval(months => total_meses - 1), ultimo, interval '1 month') m) x),
    'mesesExtendidos', n_meses < total_meses,
    'gastosPorTipo', coalesce((select jsonb_agg(jsonb_build_object('clave', tipo, 'monto', monto) order by monto desc) from gastos_por_tipo(utc(d), utc(h))), '[]'),
    'sinVender', (select jsonb_build_object('invertido', coalesce(sum(invertido), 0), 'unidades', count(*),
                    'enPreparacion', count(*) filter (where fase = 'preparacion'), 'enReparacion', count(*) filter (where fase = 'reparacion'),
                    'aLaVenta', count(*) filter (where fase = 'disponible'),
                    'atrasados', jsonb_build_object('unidades', count(*) filter (where dias > 60), 'invertido', coalesce(sum(invertido) filter (where dias > 60), 0)))
                    from v_autos where fase <> 'vendido')
      || jsonb_build_object('listaAtrasados', coalesce((select jsonb_agg(jsonb_build_object('id', vid(v.id), 'nombre', nombre(v), 'placa', v.placa,
                    'fase', v.fase, 'dias', v.dias, 'costo', v.invertido) order by v.dias desc, v.id)
                    from (select * from v_autos where fase <> 'vendido' and dias > 60 order by dias desc, id limit 6) v), '[]')));
end $$;

create or replace function app.meses_reporte(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare mes timestamp := date_trunc('month', gt(now()));
begin
  perform exigir(p_sesion, 'dueno');
  -- El reporte abre en el último mes cerrado: ese mes siempre está en la lista, aunque el predio acabe de empezar.
  return (select jsonb_agg(to_char(m, 'YYYY-MM') order by m desc)
            from generate_series(least(mes - interval '1 month', (select date_trunc('month', gt(min(fecha_compra))) from vehiculos)), mes, interval '1 month') m);
end $$;

create or replace function app.reporte_mes(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  clave text := p ->> 'mes';
  m timestamp; f timestamp; h timestamp; ah timestamp; completo boolean;
begin
  perform exigir(p_sesion, 'dueno');
  if clave is null or clave !~ '^\d{4}-(0[1-9]|1[0-2])$' then perform fallar('PA422', 'Elige un mes.'); end if;
  m := to_date(clave, 'YYYY-MM'); f := m + interval '1 month';
  completo := f <= gt(now()); h := least(f, manana());
  ah := case when completo then m else least(date_trunc('day', gt(now()) - interval '1 month') + interval '1 day', m) end;
  return jsonb_build_object('mes', ms(utc(m)), 'desde', ms(utc(m)), 'hasta', ms(utc(h)) - 1, 'completo', completo,
    'actual', totales(utc(m), utc(h)), 'anterior', totales(utc(m - interval '1 month'), utc(ah)),
    'meses', (select jsonb_agg(jsonb_build_object('mes', ms(utc(x)), 'ganancia', totales(utc(x), utc(least(x + interval '1 month', h))) -> 'ganancia') order by x)
                from generate_series(m - interval '5 months', m, interval '1 month') x),
    'gastosPorTipo', coalesce((select jsonb_agg(jsonb_build_object('clave', tipo, 'monto', monto) order by monto desc) from gastos_por_tipo(utc(m), utc(h))), '[]'),
    'vendidos', coalesce((select jsonb_agg(jsonb_build_object('id', vid(v.id), 'nombre', nombre(v), 'placa', v.placa, 'fecha', ms(v.venta_fecha),
                   'precio', v.venta_precio, 'costo', v.costo_total, 'ganancia', v.ganancia) order by v.venta_fecha, v.id)
                   from v_autos v where v.venta_fecha >= utc(m) and v.venta_fecha < utc(h)), '[]'),
    'predio', (with e as (
        -- Cómo estaba el predio al cierre: lo que había entrado y todavía no se había vendido.
        select v.id, nombre(v) as nombre, v.placa, floor(extract(epoch from least(utc(h), now()) - v.fecha_compra) / 86400)::int as dias,
               case when v.modalidad = 'propio' then v.precio_compra else 0 end
                 + coalesce((select sum(monto) from gastos g where g.vehiculo_id = v.id and not g.anulado and g.fecha < utc(h)), 0) as costo
          from v_autos v where v.fecha_compra < utc(h) and (v.venta_fecha is null or v.venta_fecha >= utc(h)))
      select jsonb_build_object('unidades', count(*), 'invertido', coalesce(sum(costo), 0), 'totalAtrasados', count(*) filter (where dias > 60),
        'atrasados', coalesce((select jsonb_agg(jsonb_build_object('id', vid(id), 'nombre', nombre, 'placa', placa, 'dias', dias, 'costo', costo) order by dias desc, id)
                        from (select * from e where dias > 60 order by dias desc, id limit 10) t), '[]')) from e),
    'generado', ms(now()));
end $$;

create or replace function app.reporte_inventario(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  perform exigir(p_sesion, 'dueno');
  return jsonb_build_object('fecha', ms(now()), 'filas', coalesce((
    select jsonb_agg(jsonb_build_object('id', vid(v.id), 'nombre', nombre(v), 'fase', v.fase, 'modalidad', v.modalidad, 'dias', v.dias,
             'costo', v.costo_total, 'pedido', v.precio_pedido, 'placa', v.placa, 'color', v.color, 'kilometraje', v.kilometraje) order by v.dias desc, v.id)
      from v_autos v where v.fase <> 'vendido' and (coalesce(p ->> 'fase', 'predio') = 'predio' or v.fase = p ->> 'fase')), '[]'));
end $$;

-- ------------------------------------------------------------------ Inventario

create or replace function app.inventario(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  u usuarios := exigir(p_sesion);
  f text := coalesce(p ->> 'fase', 'predio');
  o text := coalesce(p ->> 'orden', 'reciente');
  tam int := 20;
  pag int := greatest(1, coalesce((p ->> 'pagina')::int, 1));
  t text[] := array(select '%' || replace(replace(replace(x, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                      from regexp_split_to_table(trim(normal(p ->> 'q')), '\s+') x where x <> '');
  res jsonb;
begin
  -- Un vendedor no puede ordenar por costo o ganancia: el orden también cuenta algo.
  if u.rol <> 'dueno' and o in ('costo', 'ganancia') then o := 'reciente'; end if;
  with base as materialized (
    select v as a from v_autos v
     where normal(concat_ws(' ', v.marca, v.modelo, v.version, v.anio, v.placa, vid(v.id), v.vin, v.color)) like all (t)
  ), cuenta as (
    select count(*) as todos, count(*) filter (where (a).fase = 'preparacion') as prep, count(*) filter (where (a).fase = 'reparacion') as rep,
           count(*) filter (where (a).fase = 'disponible') as disp, count(*) filter (where (a).fase = 'vendido') as vend from base
  ), total as (
    select case f when 'todos' then todos when 'preparacion' then prep when 'reparacion' then rep when 'disponible' then disp when 'vendido' then vend else prep + rep + disp end as n
      from cuenta
  ), pagina as (
    select least(pag, greatest(1, ceil(n / tam::numeric)::int)) as i, greatest(1, ceil(n / tam::numeric)::int) as de from total
  ), filas as (
    select a, row_number() over (order by
             case when o = 'dias' then (a).dias end desc nulls last,
             case when o = 'costo' then (a).costo_total end desc nulls last,
             case when o = 'ganancia' then (a).ganancia end desc nulls last,
             (a).fecha_compra desc, (a).id desc) as k
      from base where f = 'todos' or (f = 'predio' and (a).fase <> 'vendido') or (a).fase = f
  )
  select jsonb_build_object(
    'filas', coalesce((select jsonb_agg(como_json(a, u.rol = 'dueno') order by k) from filas, pagina where k > (i - 1) * tam and k <= i * tam), '[]'),
    'total', n, 'pagina', i, 'paginas', de,
    'conteos', jsonb_build_object('todos', todos, 'predio', prep + rep + disp, 'preparacion', prep, 'reparacion', rep, 'disponible', disp, 'vendido', vend))
    into res from cuenta, total, pagina;
  return res;
end $$;

create or replace function app.vehiculo(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos; dueno boolean := u.rol = 'dueno';
begin
  select * into v from v_autos where id = num(p ->> 'id');
  if v.id is null then return null; end if;
  return como_json(v, dueno) || jsonb_build_object(
    'fotos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'noche', noche) order by orden, creado) from fotos where vehiculo_id = v.id), '[]'),
    'vuelta', v.vuelta,
    'notas', coalesce((select jsonb_agg(jsonb_build_object('id', n.id::text, 'fecha', ms(n.fecha), 'texto', n.texto, 'foto', n.foto, 'autor', x.nombre) order by n.fecha desc, n.id desc)
                from notas n left join usuarios x on x.id = n.usuario_id where n.vehiculo_id = v.id), '[]'),
    'comprador', (select como_json(c) from clientes c where c.id = v.comprador_id),
    'proveedor', case when dueno then (select como_json(c) from clientes c where c.id = v.proveedor_id) end,
    'gastos', case when dueno then coalesce((select jsonb_agg(jsonb_build_object('id', g.id::text, 'fecha', ms(g.fecha), 'tipo', g.tipo, 'descripcion', g.descripcion,
                'monto', g.monto, 'deVenta', g.venta_id is not null) order by g.fecha, g.id) from gastos g where g.vehiculo_id = v.id and not g.anulado), '[]') else '[]' end,
    'historial', case when dueno then coalesce((select jsonb_agg(jsonb_build_object('id', h.id::text, 'fecha', ms(h.fecha), 'texto', h.texto, 'autor', x.nombre) order by h.fecha desc, h.id desc)
                from historial h left join usuarios x on x.id = h.usuario_id where h.vehiculo_id = v.id), '[]') else '[]' end);
end $$;

-- ------------------------------------------------------------------ Escrituras sobre un carro

create or replace function app.anotar(p_vehiculo int, p_usuario int, p_texto text) returns void language sql as
  $$ insert into app.historial (vehiculo_id, usuario_id, texto) values (p_vehiculo, p_usuario, p_texto) $$;

/* Bloquea el carro mientras dura la operación: dos personas no lo cambian a la vez. */
create or replace function app.tomar(p_id text) returns app.v_autos language plpgsql as $$
declare v app.v_autos;
begin
  perform 1 from app.vehiculos where id = app.num(p_id) for update;
  select * into v from app.v_autos where id = app.num(p_id);
  if v.id is null then perform app.fallar('PA404', 'El vehículo ya no existe.'); end if;
  return v;
end $$;

create or replace function app.fecha_valida(p_ms numeric, p_minimo timestamptz, p_que text) returns timestamptz language plpgsql stable as $$
declare f timestamptz := app.fecha(p_ms);
begin
  if f is null then perform app.fallar('PA422', 'Elige una fecha.'); end if;
  if app.gt(f) >= app.manana() then perform app.fallar('PA422', p_que || ' no puede ser futura.'); end if;
  if p_minimo is not null and app.gt(f) < date_trunc('day', app.gt(p_minimo)) then
    perform app.fallar('PA422', p_que || ' no puede ser anterior al ingreso del carro.');
  end if;
  return f;
end $$;

create or replace function app.cliente_valido(p_id text, p_mensaje text) returns int language plpgsql stable as $$
declare i int;
begin
  select id into i from app.clientes where id = app.num(p_id);
  if i is null then perform app.fallar('PA422', p_mensaje); end if;
  return i;
end $$;

create or replace function app.vin_libre(p_vin text, p_excepto int) returns void language plpgsql stable as $$
declare o app.v_autos;
begin
  if coalesce(p_vin, '') = '' then return; end if;
  select * into o from app.v_autos where vin = p_vin and id is distinct from p_excepto;
  if o.id is not null then perform app.fallar('PA409', format('Ya hay un vehículo con este VIN: %s (%s).', app.nombre(o), app.vid(o.id))); end if;
end $$;

create or replace function app.registrar_compra(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); f jsonb := p -> 'ficha'; prov int; cuando timestamptz; nuevo int;
begin
  if coalesce((p ->> 'precioCompra')::numeric, 0) <= 0 then perform fallar('PA422', 'El precio de compra debe ser mayor que cero.'); end if;
  cuando := fecha_valida((p ->> 'fechaCompra')::numeric, null, 'La fecha de ingreso');
  prov := cliente_valido(p ->> 'proveedorId', 'Elige o registra a quién se le compró el vehículo.');
  perform vin_libre(f ->> 'vin', null);
  insert into vehiculos (marca, modelo, version, anio, carroceria, placa, modalidad, color, combustible, transmision, cuatro_x_cuatro, motor, cilindros, puertas, asientos, uso,
                         kilometraje, vin, numero_motor, fecha_compra, precio_compra, proveedor_id)
  values (trim(p ->> 'marca'), trim(p ->> 'modelo'), trim(coalesce(p ->> 'version', '')), (p ->> 'anio')::int, p ->> 'carroceria', upper(trim(coalesce(p ->> 'placa', ''))),
          p ->> 'modalidad', trim(f ->> 'color'), f ->> 'combustible', f ->> 'transmision', coalesce((f ->> 'cuatroPorCuatro')::boolean, false), trim(coalesce(f ->> 'motor', '')),
          (f ->> 'cilindros')::int, (f ->> 'puertas')::int, (f ->> 'asientos')::int, coalesce(f ->> 'uso', ''),
          (f ->> 'kilometraje')::int, coalesce(f ->> 'vin', ''), upper(trim(coalesce(f ->> 'numeroMotor', ''))), cuando, (p ->> 'precioCompra')::numeric, prov)
  returning id into nuevo;
  perform anotar(nuevo, u.id, case when p ->> 'modalidad' = 'propio' then 'Registró la compra por ' else 'Registró el ingreso en consignación. Acordado: ' end
                              || quetzales((p ->> 'precioCompra')::numeric));
  return jsonb_build_object('id', vid(nuevo));
end $$;

create or replace function app.actualizar_ficha(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); f jsonb := p -> 'ficha'; precio numeric := (p ->> 'precioCompra')::numeric; cambios text[] := '{}';
begin
  perform vin_libre(f ->> 'vin', v.id);
  if precio is not null and precio <= 0 then perform fallar('PA422', 'El precio de compra debe ser mayor que cero.'); end if;
  if precio is not null and precio <> v.precio_compra then
    cambios := cambios || format('precio de compra de %s a %s', quetzales(v.precio_compra), quetzales(precio));
  end if;
  if p ->> 'modalidad' <> v.modalidad then
    cambios := cambios || ('modalidad a ' || case when p ->> 'modalidad' = 'propio' then 'propio del predio' else 'en consignación' end);
  end if;
  if (f ->> 'kilometraje')::int is distinct from v.kilometraje then
    cambios := cambios || format('kilometraje de %s a %s', coalesce(to_char(v.kilometraje, 'FM9,999,990'), 'sin registrar'),
                                 coalesce(to_char((f ->> 'kilometraje')::int, 'FM9,999,990'), 'sin registrar'));
  end if;
  update vehiculos set marca = trim(p ->> 'marca'), modelo = trim(p ->> 'modelo'), version = trim(coalesce(p ->> 'version', '')), anio = (p ->> 'anio')::int, carroceria = p ->> 'carroceria',
         placa = upper(trim(coalesce(p ->> 'placa', ''))), modalidad = p ->> 'modalidad', color = trim(f ->> 'color'), combustible = f ->> 'combustible',
         transmision = f ->> 'transmision', cuatro_x_cuatro = coalesce((f ->> 'cuatroPorCuatro')::boolean, false), motor = trim(coalesce(f ->> 'motor', '')),
         cilindros = (f ->> 'cilindros')::int, puertas = (f ->> 'puertas')::int, asientos = (f ->> 'asientos')::int, uso = coalesce(f ->> 'uso', ''),
         kilometraje = (f ->> 'kilometraje')::int, vin = coalesce(f ->> 'vin', ''), numero_motor = upper(trim(coalesce(f ->> 'numeroMotor', ''))),
         precio_compra = coalesce(precio, precio_compra)
   where id = v.id;
  perform anotar(v.id, u.id, case when cardinality(cambios) = 0 then 'Editó la ficha técnica' else 'Cambió ' || array_to_string(cambios, ', ') end);
  return '{"ok": true}';
end $$;

/* Los accesorios, en el orden en que se eligieron: sin vacíos ni repetidos, y no más de 24. */
create or replace function app.accesorios(p jsonb) returns jsonb language sql immutable as $$
  with limpios as (
    select left(trim(x), 40) as t, n from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]' end) with ordinality e(x, n)
  ), unicos as (
    select distinct on (lower(t)) t, n from limpios where t <> '' order by lower(t), n
  ), primeros as (
    select t, n from unicos order by n limit 24
  )
  select coalesce(jsonb_agg(t order by n), '[]') from primeros
$$;

/* Cómo se enseña en el catálogo. Una parte con detalle siempre dice cuál: quien compra lo lee antes de venir. */
create or replace function app.guardar_publicacion(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); parte text; x jsonb; t text; r jsonb := '{}'; e jsonb := '{}'; i boolean := coalesce((p ->> 'inactivo')::boolean, false);
begin
  foreach parte in array array['motor', 'caja', 'carroceria', 'aire', 'bolsas'] loop
    x := p -> 'revision' -> parte;
    continue when x is null or jsonb_typeof(x) <> 'object';
    t := left(trim(coalesce(x ->> 'detalle', '')), 80);
    if (x ->> 'bien')::boolean then r := r || jsonb_build_object(parte, '{"bien": true, "detalle": ""}'::jsonb);
    elsif t = '' then e := e || jsonb_build_object(parte, 'Escribe qué detalle tiene.');
    else r := r || jsonb_build_object(parte, jsonb_build_object('bien', false, 'detalle', t));
    end if;
  end loop;
  if e <> '{}' then perform fallar('PA422', 'Revisa los datos marcados.', e); end if;
  update vehiculos set revision = r, equipo = accesorios(p -> 'equipo'), inactivo = i, solo_efectivo = coalesce((p ->> 'soloEfectivo')::boolean, false), tiktok = coalesce(p ->> 'tiktok', ''),
         destacado = coalesce((p ->> 'destacado')::boolean, false), descripcion = left(trim(coalesce(p ->> 'descripcion', '')), 600)
   where id = v.id;
  perform anotar(v.id, u.id, case when i and not v.inactivo then 'Lo marcó como inactivo en la SAT' when v.inactivo and not i then 'Lo marcó como activo en la SAT'
                                  else 'Cambió cómo se enseña en el catálogo' end);
  return '{"ok": true}';
end $$;

/* Sirve para ponerlo a la venta y también para cambiarle el precio después. */
create or replace function app.a_la_venta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); precio numeric := (p ->> 'precioPedido')::numeric; cuando timestamptz;
begin
  if v.fase = 'vendido' then perform fallar('PA409', 'Este vehículo ya se vendió.'); end if;
  if coalesce(precio, 0) <= 0 then perform fallar('PA422', 'El precio de venta debe ser mayor que cero.'); end if;
  cuando := case when v.fecha_disponible is null then fecha_valida((p ->> 'fecha')::numeric, v.fecha_compra, 'La fecha') else v.fecha_disponible end;
  update vehiculos set fecha_disponible = cuando, precio_pedido = precio, en_reparacion = false where id = v.id;
  if v.fase <> 'disponible' then perform anotar(v.id, u.id, 'Lo puso a la venta en ' || quetzales(precio));
  elsif v.precio_pedido <> precio then perform anotar(v.id, u.id, format('Cambió el precio de %s a %s', quetzales(v.precio_pedido), quetzales(precio)));
  end if;
  return '{"ok": true}';
end $$;

/* Pasa el carro a preparación o a reparación: sale del catálogo hasta que se ponga a la venta otra vez. Conserva el precio que pedía. */
create or replace function app.sacar_de_venta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); f text := p ->> 'fase';
begin
  if f is null or f not in ('preparacion', 'reparacion') then perform fallar('PA422', 'Elige si pasa a preparación o a reparación.'); end if;
  if v.fase = 'vendido' then perform fallar('PA409', 'Este vehículo ya se vendió.'); end if;
  if v.fase = f then return '{"ok": true}'; end if;
  update vehiculos set fecha_disponible = null, en_reparacion = (f = 'reparacion') where id = v.id;
  perform anotar(v.id, u.id, case f when 'reparacion' then 'Lo pasó a reparación' else 'Lo pasó a preparación' end
                             || case when v.fase = 'disponible' then '. Pedía ' || quetzales(v.precio_pedido) else '' end);
  return '{"ok": true}';
end $$;

create or replace function app.escribir_venta(u app.usuarios, v app.v_autos, p jsonb) returns void language plpgsql as $$
declare cuando timestamptz; comp int; vend app.usuarios; comision numeric := coalesce((p ->> 'comision')::numeric, 0); nueva int;
begin
  if coalesce((p ->> 'precio')::numeric, 0) <= 0 then perform app.fallar('PA422', 'El precio de venta debe ser mayor que cero.'); end if;
  if comision < 0 then perform app.fallar('PA422', 'La comisión no puede ser negativa.'); end if;
  cuando := app.fecha_valida((p ->> 'fecha')::numeric, v.fecha_compra, 'La fecha de venta');
  comp := app.cliente_valido(p ->> 'compradorId', 'Elige o registra al comprador.');
  select * into vend from app.usuarios where id = (p ->> 'vendedorId')::int;
  if vend.id is null then perform app.fallar('PA422', 'Elige quién lo vendió.'); end if;
  -- Si se vendió sin pasar por «A la venta», esa fecha y ese precio son los de la venta.
  update app.vehiculos set fecha_disponible = coalesce(fecha_disponible, cuando), precio_pedido = coalesce(precio_pedido, (p ->> 'precio')::numeric), en_reparacion = false where id = v.id;
  insert into app.ventas (vehiculo_id, fecha, precio, vendedor_id, forma_pago, comprador_id)
  values (v.id, cuando, (p ->> 'precio')::numeric, vend.id, p ->> 'formaPago', comp) returning id into nueva;
  if comision > 0 then
    insert into app.gastos (vehiculo_id, venta_id, fecha, tipo, descripcion, monto) values (v.id, nueva, cuando, 'comision', 'Comisión de ' || vend.nombre, comision);
  end if;
exception when unique_violation then
  perform app.fallar('PA409', 'Este vehículo ya se vendió.');
end $$;

create or replace function app.deshacer_venta(p_venta int, p_motivo text) returns void language sql as $$
  update app.gastos set anulado = true, motivo = p_motivo where venta_id = p_venta and not anulado;
  update app.ventas set anulada = true, motivo = p_motivo where id = p_venta;
$$;

create or replace function app.motivo(p jsonb) returns text language plpgsql immutable as $$
begin
  if length(trim(coalesce(p ->> 'motivo', ''))) < 3 then perform app.fallar('PA422', 'Escribe el motivo.'); end if;
  return left(trim(p ->> 'motivo'), 200);
end $$;

create or replace function app.registrar_venta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id');
begin
  if v.fase = 'vendido' then perform fallar('PA409', 'Este vehículo ya se vendió.'); end if;
  perform escribir_venta(u, v, p);
  perform anotar(v.id, u.id, 'Registró la venta por ' || quetzales((p ->> 'precio')::numeric));
  return '{"ok": true}';
end $$;

/* Una venta no se edita: se anula y se escribe otra. Así siempre se puede ver qué decía antes. */
create or replace function app.corregir_venta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); m text := motivo(p);
begin
  if v.venta_id is null then perform fallar('PA409', 'Este vehículo no tiene una venta registrada.'); end if;
  perform deshacer_venta(v.venta_id, m);
  perform escribir_venta(u, v, p);
  perform anotar(v.id, u.id, format('Corrigió la venta: %s (antes %s). Motivo: %s', quetzales((p ->> 'precio')::numeric), quetzales(v.venta_precio), m));
  return '{"ok": true}';
end $$;

create or replace function app.anular_venta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); m text := motivo(p);
begin
  if v.venta_id is null then perform fallar('PA409', 'Este vehículo no tiene una venta registrada.'); end if;
  perform deshacer_venta(v.venta_id, m);
  perform anotar(v.id, u.id, format('Anuló la venta de %s. Motivo: %s', quetzales(v.venta_precio), m));
  return '{"ok": true}';
end $$;

create or replace function app.agregar_gasto(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); cuando timestamptz;
begin
  if coalesce((p ->> 'monto')::numeric, 0) <= 0 then perform fallar('PA422', 'El monto debe ser mayor que cero.'); end if;
  cuando := fecha_valida((p ->> 'fecha')::numeric, v.fecha_compra, 'La fecha del gasto');
  insert into gastos (vehiculo_id, fecha, tipo, descripcion, monto)
  values (v.id, cuando, p ->> 'tipo', left(trim(coalesce(p ->> 'descripcion', '')), 200), (p ->> 'monto')::numeric);
  return '{"ok": true}';
end $$;

create or replace function app.anular_gasto(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); m text := motivo(p); g gastos;
begin
  select * into g from gastos where id = num(p ->> 'gastoId') and vehiculo_id = v.id and not anulado;
  if g.id is null then perform fallar('PA404', 'Este gasto ya se había anulado.'); end if;
  if g.venta_id is not null then perform fallar('PA409', 'Esta comisión es parte de la venta. Corrige la venta para cambiarla.'); end if;
  update gastos set anulado = true, motivo = m where id = g.id;
  perform anotar(v.id, u.id, format('Anuló un gasto de %s%s. Motivo: %s', quetzales(g.monto), case when g.descripcion <> '' then ' (' || g.descripcion || ')' else '' end, m));
  return '{"ok": true}';
end $$;

create or replace function app.asignar_cliente(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno'); v v_autos := tomar(p ->> 'id'); c int := cliente_valido(p ->> 'clienteId', 'Ese cliente ya no existe.'); quien text;
begin
  select trim(nombres || ' ' || apellidos) into quien from clientes where id = c;
  if p ->> 'rol' = 'proveedor' then
    update vehiculos set proveedor_id = c where id = v.id;
    perform anotar(v.id, u.id, 'Cambió a quién se le compró: ' || quien);
  else
    if v.venta_id is null then perform fallar('PA409', 'El vehículo todavía no se ha vendido.'); end if;
    update ventas set comprador_id = c where id = v.venta_id;
    perform anotar(v.id, u.id, 'Cambió al comprador: ' || quien);
  end if;
  return '{"ok": true}';
end $$;

create or replace function app.agregar_nota(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos; t text := trim(coalesce(p ->> 'texto', '')); n int;
begin
  select * into v from v_autos where id = num(p ->> 'id');
  if v.id is null then perform fallar('PA404', 'El vehículo ya no existe.'); end if;
  if t = '' and p ->> 'foto' is null then perform fallar('PA422', 'Escribe la anotación o agrega una foto.'); end if;
  if length(t) > 1000 then perform fallar('PA422', 'La anotación es muy larga (máximo 1,000 caracteres).'); end if;
  insert into notas (vehiculo_id, usuario_id, texto, foto) values (v.id, u.id, t, (p ->> 'foto')::uuid) returning id into n;
  return jsonb_build_object('id', n::text);
end $$;

create or replace function app.eliminar_nota(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); n notas;
begin
  select * into n from notas where id = num(p ->> 'notaId') and vehiculo_id = num(p ->> 'id');
  if n.id is null then return '{"ok": true}'; end if;
  if u.rol <> 'dueno' and n.usuario_id is distinct from u.id then perform fallar('PA403', 'Solo puedes eliminar tus propias anotaciones.'); end if;
  delete from notas where id = n.id;
  return jsonb_build_object('ok', true, 'foto', n.foto);
end $$;

-- ------------------------------------------------------------------ Fotos

create or replace function app.agregar_foto(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos := tomar(p ->> 'id'); n int;
begin
  select count(*) into n from fotos where vehiculo_id = v.id;
  if n >= 20 then perform fallar('PA409', 'Este carro ya tiene 20 fotos, que es el máximo.'); end if;
  insert into fotos (id, vehiculo_id, orden, peso)
  values ((p ->> 'foto')::uuid, v.id, coalesce((select max(orden) from fotos where vehiculo_id = v.id), 0) + 1, (p ->> 'peso')::int);
  return jsonb_build_object('id', p ->> 'foto');
end $$;

/* Los dos tamaños de una foto de anochecer o de una vuelta. */
create or replace function app.par(p_id uuid) returns jsonb language sql immutable as
  $$ select case when p_id is null then '[]'::jsonb else jsonb_build_array(p_id, p_id::text || '-m') end $$;

/* `sobran`: los archivos que ya nadie usa. El servidor los borra. */
create or replace function app.quitar_foto(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos := tomar(p ->> 'id'); f fotos;
begin
  delete from fotos where id = (p ->> 'foto')::uuid and vehiculo_id = v.id returning * into f;
  return jsonb_build_object('sobran', case when f.id is null then '[]'::jsonb else jsonb_build_array(f.id) || par(f.noche) end);
end $$;

/* Guarda la foto de anochecer. Con `noche` vacío, se vuelve a la original. */
create or replace function app.poner_noche(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); f fotos;
begin
  select * into f from fotos where id = (p ->> 'foto')::uuid for update;
  if f.id is null then perform fallar('PA404', 'Esa foto ya no existe.'); end if;
  update fotos set noche = (p ->> 'noche')::uuid, peso_noche = (p ->> 'peso')::int where id = f.id;
  return jsonb_build_object('sobran', par(f.noche));
end $$;

/* Guarda la vuelta al carro. Con `vuelta` vacío, se quita. */
create or replace function app.poner_vuelta(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos := tomar(p ->> 'id');
begin
  update vehiculos set vuelta = (p ->> 'vuelta')::uuid, vuelta_peso = (p ->> 'peso')::int where id = v.id;
  perform anotar(v.id, u.id, case when p ->> 'vuelta' is null then 'Quitó la vuelta al carro' else 'Subió la vuelta al carro' end);
  return jsonb_build_object('sobran', par(v.vuelta));
end $$;

create or replace function app.portada(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); v v_autos := tomar(p ->> 'id');
begin
  update fotos set orden = (select min(orden) from fotos where vehiculo_id = v.id) - 1 where id = (p ->> 'foto')::uuid and vehiculo_id = v.id;
  return '{"ok": true}';
end $$;

/* Quién puede ver la foto de una anotación: cualquiera del equipo, nadie de afuera. */
create or replace function app.foto_de_nota(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  perform exigir(p_sesion);
  return jsonb_build_object('existe', exists (select 1 from notas where foto = (p ->> 'foto')::uuid));
end $$;

/* Lo que ocupan las fotos. Las que no tienen dato cuentan como 150 kB, que es lo que pesa una reducida. */
create or replace function app.espacio() returns jsonb language sql stable as $$
  select jsonb_build_object('fotos', f.n + a.n, 'vueltas', v.n, 'bytes', f.b + a.n * 150000 + v.b)
    from (select count(*) n, coalesce(sum(coalesce(peso, 150000) + coalesce(peso_noche, 0)), 0) b from app.fotos) f, (select count(*) n from app.notas where foto is not null) a,
         (select count(vuelta) n, coalesce(sum(vuelta_peso), 0) b from app.vehiculos) v
$$;

/* Si los archivos pasan del tope, cuáles se pueden borrar: de los carros vendidos hace más de un mes, la vuelta y todas las fotos menos la portada, empezando por el más antiguo.
   Se espera un mes porque una venta reciente todavía se puede anular. Da pocas por noche: Cloudflare gratis permite 1,000 borrados al día. */
create or replace function app.fotos_sobrantes(p_tope bigint) returns jsonb
language sql stable security definer set search_path = app, public, pg_temp as $$
  with vendidos as (select vehiculo_id, fecha from ventas where not anulada and fecha < now() - interval '30 days'),
  candidatas as (
    select 'foto' as que, f.id::text as clave, jsonb_build_array(f.id) || par(f.noche) as archivos, coalesce(f.peso, 150000) + coalesce(f.peso_noche, 0) as peso, s.fecha, f.vehiculo_id, f.orden,
           row_number() over (partition by f.vehiculo_id order by f.orden, f.creado) > 1 as sobra
      from fotos f join vendidos s using (vehiculo_id)
    union all
    select 'vuelta', v.id::text, par(v.vuelta), v.vuelta_peso, s.fecha, v.id, 1000, true from vehiculos v join vendidos s on s.vehiculo_id = v.id where v.vuelta is not null),
  elegidas as (select *, sum(peso) over (order by fecha, vehiculo_id, orden desc, clave) - peso as antes from candidatas where sobra)
  select coalesce(jsonb_agg(jsonb_build_object('que', que, 'clave', clave, 'archivos', archivos) order by fecha, vehiculo_id, orden desc, clave), '[]')
    from (select * from elegidas where antes < (espacio() ->> 'bytes')::bigint - p_tope order by fecha, vehiculo_id, orden desc, clave limit 100) x
$$;

/* Se llama cuando los archivos ya no existen. Si algo falla en medio, la noche siguiente se repite sin daño. */
create or replace function app.olvidar_fotos(p_lista jsonb) returns jsonb
language sql security definer set search_path = app, public, pg_temp as $$
  with lista as (select x ->> 'que' as que, x ->> 'clave' as clave from jsonb_array_elements(p_lista) x),
  quitadas as (delete from fotos where id::text in (select clave from lista where que = 'foto') returning vehiculo_id),
  vueltas as (update vehiculos set vuelta = null, vuelta_peso = null where id::text in (select clave from lista where que = 'vuelta') returning id),
  aviso as (insert into historial (vehiculo_id, texto)
            select vehiculo_id, 'Se quitaron ' || count(*) || ' fotos para liberar espacio. Quedó la portada' from quitadas group by vehiculo_id returning 1)
  select jsonb_build_object('fotos', (select count(*) from quitadas), 'vueltas', (select count(*) from vueltas), 'carros', (select count(*) from aviso))
$$;

-- ------------------------------------------------------------------ Clientes

create or replace view app.v_clientes as
select c, c.id, app.normal(concat_ws(' ', c.nombres, c.apellidos, c.documento, c.nit, c.telefono, c.correo)) as texto,
       -- `auto` es el nombre de uno de ellos: sirve cuando hay uno solo.
       coalesce(a.n, 0) as vendio, coalesce(a.monto, 0) as vendio_monto, a.auto as vendio_auto,
       coalesce(b.n, 0) as compro, coalesce(b.monto, 0) as compro_monto, b.auto as compro_auto,
       greatest(c.creado, a.ultimo, b.ultimo) as ultimo
  from app.clientes c
  left join (select proveedor_id, count(*) n, sum(precio_compra) monto, max(fecha_compra) ultimo, min(concat_ws(' ', marca, modelo, nullif(version, ''), anio)) auto
               from app.vehiculos group by 1) a on a.proveedor_id = c.id
  left join (select s.comprador_id, count(*) n, sum(s.precio) monto, max(s.fecha) ultimo, min(concat_ws(' ', v.marca, v.modelo, nullif(v.version, ''), v.anio)) auto
               from app.ventas s join app.vehiculos v on v.id = s.vehiculo_id where not s.anulada group by 1) b on b.comprador_id = c.id;

create or replace function app.terminos(q text) returns text[] language sql immutable as $$
  select array(select '%' || replace(replace(replace(x, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                 from regexp_split_to_table(trim(replace(app.normal(q), '-', '')), '\s+') x where x <> '')
$$;

create or replace function app.clientes(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  u usuarios := exigir(p_sesion);
  -- Lo que se pagó por un carro es costo: al vendedor no le llega, ni en el monto ni en el orden.
  dueno boolean := u.rol = 'dueno';
  f text := coalesce(p ->> 'tipo', 'todos');
  tam int := 20;
  pag int := greatest(1, coalesce((p ->> 'pagina')::int, 1));
  t text[] := terminos(p ->> 'q');
  res jsonb;
begin
  with base as materialized (select * from v_clientes where texto like all (t)),
  cuenta as (select count(*) todos, count(*) filter (where compro > 0) comp, count(*) filter (where vendio > 0) vend from base),
  total as (select case f when 'compradores' then comp when 'vendedores' then vend else todos end n from cuenta),
  pagina as (select least(pag, greatest(1, ceil(n / tam::numeric)::int)) i, greatest(1, ceil(n / tam::numeric)::int) de from total),
  filas as (select *, row_number() over (order by case when p ->> 'orden' = 'monto' then compro_monto + case when dueno then vendio_monto else 0 end end desc nulls last, ultimo desc, id desc) k from base
             where f = 'todos' or (f = 'compradores' and compro > 0) or (f = 'vendedores' and vendio > 0))
  select jsonb_build_object('filas', coalesce((select jsonb_agg(como_json(c) || jsonb_build_object('vendio', vendio, 'vendioMonto', case when dueno then vendio_monto end, 'vendioAuto', vendio_auto,
           'compro', compro, 'comproMonto', compro_monto, 'comproAuto', compro_auto, 'ultimo', ms(ultimo)) order by k)
           from filas, pagina where k > (i - 1) * tam and k <= i * tam), '[]'), 'total', n, 'pagina', i, 'paginas', de,
           'conteos', jsonb_build_object('todos', todos, 'compradores', comp, 'vendedores', vend)) into res from cuenta, total, pagina;
  return res;
end $$;

create or replace function app.buscar_clientes(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare t text[] := terminos(p ->> 'q');
begin
  perform exigir(p_sesion);
  if cardinality(t) = 0 then return '[]'; end if;
  return coalesce((select jsonb_agg(como_json(c) order by (c).creado desc) from (select c from v_clientes where texto like all (t) order by (c).creado desc limit 6) x), '[]');
end $$;

create or replace function app.cliente(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); c clientes; dueno boolean := u.rol = 'dueno';
begin
  select * into c from clientes where id = num(p ->> 'id');
  if c.id is null then return null; end if;
  return como_json(c) || jsonb_build_object('negocios', coalesce((select jsonb_agg(x order by (x ->> 'fecha')::bigint desc) from (
    select jsonb_build_object('vehiculoId', vid(v.id), 'vehiculo', nombre(v), 'modalidad', v.modalidad, 'tipo', 'vendio', 'fecha', ms(v.fecha_compra),
             -- Lo que se pagó por un carro es costo: al vendedor no le llega.
             'monto', case when dueno then v.precio_compra end) x from v_autos v where v.proveedor_id = c.id
    union all
    select jsonb_build_object('vehiculoId', vid(v.id), 'vehiculo', nombre(v), 'modalidad', v.modalidad, 'tipo', 'compro', 'fecha', ms(v.venta_fecha),
             'monto', v.venta_precio) from v_autos v where v.comprador_id = c.id) n), '[]'));
end $$;

create or replace function app.guardar_cliente(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion); i int := num(p ->> 'id'); otro clientes; r clientes; campo text;
begin
  select * into otro from clientes c where c.id is distinct from i and c.tipo_doc = p ->> 'tipoDoc'
     and case when c.tipo_doc = 'empresa' then c.nit = p ->> 'nit' else c.documento = p ->> 'documento' end;
  if otro.id is not null then
    campo := case when otro.tipo_doc = 'empresa' then 'nit' else 'documento' end;
    perform fallar('PA422', 'Revisa los datos marcados.', jsonb_build_object(campo,
      format('Ya está registrado: %s. Búscalo por su nombre.', trim(otro.nombres || ' ' || otro.apellidos))));
  end if;
  if i is null then
    insert into clientes (tipo_doc, nombres, apellidos, documento, nit, telefono, correo, direccion)
    values (p ->> 'tipoDoc', p ->> 'nombres', p ->> 'apellidos', p ->> 'documento', p ->> 'nit', p ->> 'telefono', p ->> 'correo', p ->> 'direccion') returning * into r;
  else
    update clientes set tipo_doc = p ->> 'tipoDoc', nombres = p ->> 'nombres', apellidos = p ->> 'apellidos', documento = p ->> 'documento', nit = p ->> 'nit',
           telefono = p ->> 'telefono', correo = p ->> 'correo', direccion = p ->> 'direccion' where id = i returning * into r;
    if r.id is null then perform fallar('PA404', 'Este cliente ya no existe.'); end if;
  end if;
  return como_json(r);
end $$;

-- ------------------------------------------------------------------ Listas de Excel

create or replace function app.solo_placa(t text) returns text language sql immutable as
  $$ select substring(regexp_replace(upper(coalesce(t, '')), '[\s-]', '', 'g') from '^.*\d{3}[A-Z]{3}$') $$;

/* Guarda los carros que un predio traía en Excel. O entran todos o no entra ninguno. `p_usuario` es null si se importa desde la terminal. */
create or replace function app.guardar_carros(p_usuario int, p_carros jsonb) returns jsonb language plpgsql as $$
declare repetidos text[]; n int;
begin
  -- Si dos personas suben la misma lista a la vez, la segunda espera y ve los carros de la primera.
  lock table app.vehiculos in share row exclusive mode;
  select array_agg(coalesce(nullif(x.vin, ''), x.placa)) into repetidos
    from jsonb_to_recordset(p_carros) as x(vin text, placa text)
   where exists (select 1 from app.v_autos v where (x.vin <> '' and v.vin = x.vin) or (v.fase <> 'vendido' and app.solo_placa(v.placa) = app.solo_placa(x.placa)));
  if repetidos is not null then
    perform app.fallar('PA409', 'Ya están en el sistema: ' || array_to_string(repetidos[:5], ', ')
      || case when cardinality(repetidos) > 5 then format(' y %s más', cardinality(repetidos) - 5) else '' end || '. Quítalos de la hoja y vuelve a subirla.');
  end if;
  with nuevos as (
    insert into app.vehiculos (marca, modelo, version, anio, carroceria, placa, modalidad, color, combustible, transmision, motor, kilometraje, vin, descripcion,
                               fecha_compra, precio_compra, fecha_disponible, precio_pedido)
    -- El carro entra a mediodía de Guatemala, como lo guarda el panel. Con precio de venta queda publicado desde su ingreso.
    select marca, modelo, coalesce(version, ''), anio, carroceria, placa, modalidad, color, combustible, transmision, motor, kilometraje, vin, descripcion,
           app.utc(ingreso + time '12:00'), compra, case when venta is not null then app.utc(ingreso + time '12:00') end, venta
      from jsonb_to_recordset(p_carros) as x(marca text, modelo text, version text, anio int, carroceria text, placa text, modalidad text, color text, combustible text,
           transmision text, motor text, kilometraje int, vin text, descripcion text, ingreso date, compra numeric, venta numeric)
     order by ingreso
    returning id),
  anotados as (insert into app.historial (vehiculo_id, usuario_id, texto) select id, p_usuario, 'Se importó de la lista anterior del predio' from nuevos returning 1)
  select count(*) into n from anotados;
  return jsonb_build_object('nuevos', n);
end $$;

/* Un cliente que ya está no se toca: así una lista larga se puede volver a subir. */
create or replace function app.guardar_clientes(p_usuario int, p_clientes jsonb) returns jsonb language sql as $$
  with nuevos as (
    insert into app.clientes (tipo_doc, nombres, apellidos, documento, nit, telefono, correo, direccion)
    select "tipoDoc", nombres, apellidos, documento, nit, telefono, correo, direccion
      from jsonb_to_recordset(p_clientes) as x("tipoDoc" text, nombres text, apellidos text, documento text, nit text, telefono text, correo text, direccion text)
    on conflict do nothing returning 1)
  select jsonb_build_object('nuevos', count(*), 'repetidos', jsonb_array_length(p_clientes) - count(*)) from nuevos
$$;

create or replace function app.importar(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare u usuarios := exigir(p_sesion, 'dueno');
begin
  return case when p ? 'carros' then guardar_carros(u.id, p -> 'carros') else guardar_clientes(u.id, p -> 'clientes') end;
end $$;

-- ------------------------------------------------------------------ Ajustes: datos del predio y equipo

/* Lo que el dueño escribe en Ajustes y ve el público. */
create or replace function app.datos_predio(c app.configuracion) returns jsonb language sql immutable as $$
  select jsonb_build_object('nombre', c.nombre, 'direccion', c.direccion, 'mapa', c.mapa, 'horario', c.horario, 'correo', c.correo,
    'whatsapp', c.whatsapp, 'whatsappOtro', c.whatsapp_otro, 'whatsappCompra', c.whatsapp_compra,
    'tiktok', c.tiktok, 'facebook', c.facebook, 'instagram', c.instagram, 'youtube', c.youtube,
    'ejemplo', c.ejemplo, 'whatsappPrueba', case when c.ejemplo then c.whatsapp_prueba else '' end)
$$;

create or replace function app.ajustes(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  perform exigir(p_sesion, 'dueno');
  return (select datos_predio(c) || jsonb_build_object('verPlaca', c.ver_placa) from configuracion c) || jsonb_build_object('espacio', espacio(), 'equipo', (select jsonb_agg(como_json(u) order by u.activo desc, u.rol, u.nombre) from usuarios u));
end $$;

create or replace function app.guardar_ajustes(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  perform exigir(p_sesion, 'dueno');
  if trim(coalesce(p ->> 'nombre', '')) = '' then perform fallar('PA422', 'Revisa los datos marcados.', '{"nombre": "Escribe el nombre del predio."}'); end if;
  update configuracion set nombre = trim(p ->> 'nombre'), direccion = trim(coalesce(p ->> 'direccion', '')), mapa = coalesce(p ->> 'mapa', ''),
         horario = trim(coalesce(p ->> 'horario', '')), correo = coalesce(p ->> 'correo', ''),
         whatsapp = coalesce(p ->> 'whatsapp', ''), whatsapp_otro = coalesce(p ->> 'whatsappOtro', ''), whatsapp_compra = coalesce(p ->> 'whatsappCompra', ''),
         tiktok = coalesce(p ->> 'tiktok', ''), facebook = coalesce(p ->> 'facebook', ''), instagram = coalesce(p ->> 'instagram', ''), youtube = coalesce(p ->> 'youtube', ''),
         ver_placa = coalesce((p ->> 'verPlaca')::boolean, false),
         -- Solo se cambia con datos de muestra: es cuando el formulario lo pide.
         whatsapp_prueba = case when ejemplo then coalesce(p ->> 'whatsappPrueba', '') else whatsapp_prueba end;
  return '{"ok": true}';
end $$;

create or replace function app.vendedores(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
begin
  perform exigir(p_sesion);
  return (select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre) order by nombre) from usuarios where activo and not visita);
end $$;

create or replace function app.guardar_usuario(p_sesion text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare
  u usuarios := exigir(p_sesion, 'dueno');
  i int := (p ->> 'id')::int;
  n text := trim(coalesce(p ->> 'nombre', ''));
  c text := nullif(lower(trim(coalesce(p ->> 'correo', ''))), '');
  k text := nullif(p ->> 'clave', '');
  a boolean := coalesce((p ->> 'activo')::boolean, true);
  e jsonb := '{}';
begin
  if n = '' then e := e || '{"nombre": "Escribe el nombre."}'; end if;
  if c is not null and c !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then e := e || '{"correo": "Revisa el correo."}'; end if;
  if c is null and (k is not null or p ->> 'rol' = 'dueno') then e := e || '{"correo": "Para entrar al panel necesita un correo."}'; end if;
  if k is not null and length(k) < 8 then e := e || '{"clave": "Usa al menos 8 caracteres."}'; end if;
  if exists (select 1 from usuarios where correo = c and id is distinct from i) then e := e || '{"correo": "Ya hay alguien con este correo."}'; end if;
  if e <> '{}' then perform fallar('PA422', 'Revisa los datos marcados.', e); end if;
  if i = u.id and (not a or p ->> 'rol' <> 'dueno') then perform fallar('PA409', 'No puedes quitarte tu propio acceso de dueño.'); end if;
  if i is null then
    insert into usuarios (nombre, correo, clave, rol) values (n, c, crypt(k, gen_salt('bf', 10)), p ->> 'rol') returning id into i;
  else
    update usuarios set nombre = n, correo = c, rol = p ->> 'rol', activo = a, clave = case when c is null then null when k is null then clave else crypt(k, gen_salt('bf', 10)) end where id = i;
    if k is not null or not a or c is null then delete from sesiones where usuario_id = i and token <> p_sesion; end if;
  end if;
  return jsonb_build_object('id', i);
end $$;

-- ------------------------------------------------------------------ Datos de ejemplo

/* Mueve las fechas del predio de ejemplo hasta hoy. En un predio real no hace nada. */
create or replace function app.avanzar_ejemplo() returns jsonb
language plpgsql security definer set search_path = app, public, pg_temp as $$
declare hoy date := gt(now())::date; d interval; t text;
begin
  select (hoy - ejemplo_al) * interval '1 day' into d from configuracion where ejemplo and ejemplo_al < hoy;
  if d is null then return '{"dias": 0}'; end if;
  -- No son cambios de una persona: no van a la bitácora.
  foreach t in array array['clientes', 'vehiculos', 'ventas', 'gastos', 'notas'] loop execute format('alter table app.%I disable trigger bitacora', t); end loop;
  update clientes set creado = creado + d;
  update vehiculos set fecha_compra = fecha_compra + d, fecha_disponible = fecha_disponible + d;
  update ventas set fecha = fecha + d;
  update gastos set fecha = fecha + d;
  update notas set fecha = fecha + d;
  foreach t in array array['clientes', 'vehiculos', 'ventas', 'gastos', 'notas'] loop execute format('alter table app.%I enable trigger bitacora', t); end loop;
  update configuracion set ejemplo_al = hoy;
  return jsonb_build_object('dias', extract(day from d));
end $$;

-- ------------------------------------------------------------------ Copia de seguridad

/* Todo el negocio en un solo texto, sin las claves ni las sesiones. Se restaura con `npm run restaurar`. */
create or replace function app.copia() returns jsonb
language plpgsql stable security definer set search_path = app, public, pg_temp as $$
declare t text; filas jsonb; r jsonb := jsonb_build_object('version', 1, 'fecha', now());
begin
  foreach t in array array['configuracion', 'usuarios', 'clientes', 'vehiculos', 'ventas', 'gastos', 'notas', 'fotos', 'historial'] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''clave''), ''[]'') from app.%I x', t) into filas;
    r := r || jsonb_build_object(t, filas);
  end loop;
  return r;
end $$;

-- ------------------------------------------------------------------ Catálogo público

/* Lo que ve cualquiera. La API lo publica en Cloudflare cuando algo cambia; el público nunca llega a la base. */
create or replace function app.catalogo_publico() returns jsonb
language sql stable security definer set search_path = app, public, pg_temp as $$
  select jsonb_build_object(
    'predio', (select datos_predio(c) || jsonb_build_object('visitas', exists (select 1 from usuarios where visita and activo)) from configuracion c),
    'carros', coalesce((select jsonb_agg(jsonb_build_object(
        'id', lower(vid(v.id)), 'marca', v.marca, 'modelo', v.modelo, 'version', v.version, 'anio', v.anio, 'precio', v.precio_pedido, 'km', v.kilometraje, 'tipo', v.carroceria,
        'caja', v.transmision, 'cuatroPorCuatro', v.cuatro_x_cuatro, 'combustible', v.combustible, 'motor', v.motor, 'cilindros', v.cilindros, 'color', v.color,
        'puertas', v.puertas, 'asientos', v.asientos, 'uso', v.uso, 'equipo', v.equipo, 'descripcion', v.descripcion, 'revision', v.revision,
        'inactivo', v.inactivo, 'soloEfectivo', v.solo_efectivo, 'tiktok', v.tiktok, 'destacado', v.destacado, 'vendido', v.fase = 'vendido',
        'desde', to_char(gt(v.fecha_disponible), 'YYYY-MM-DD'),
        'vuelta', case when v.fase = 'disponible' then '/fotos/' || v.vuelta end,
        'fotos', coalesce((select jsonb_agg(jsonb_build_object('url', '/fotos/' || coalesce(f.noche, f.id), 'noche', f.noche is not null) order by f.orden, f.creado)
                   from fotos f where f.vehiculo_id = v.id), '[]'))
        -- Un carro vendido ya es de alguien más: su placa no se enseña aunque el predio las publique.
        || case when v.fase = 'disponible' and (select ver_placa from configuracion) then jsonb_build_object('placa', v.placa, 'vin', v.vin) else '{}' end
        order by v.fecha_disponible desc, v.id desc)
      from v_autos v
     where v.fase = 'disponible' or (v.fase = 'vendido' and v.venta_fecha > now() - interval '10 days')), '[]'))
$$;
