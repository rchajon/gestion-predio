-- Tablas del sistema de predio. Un archivo de esta carpeta ya aplicado no se edita: los cambios van en uno nuevo (002_...).
create extension if not exists pgcrypto;
create schema app;

-- El equipo del predio. Un vendedor sin correo aparece en las ventas, pero no puede entrar al panel.
create table app.usuarios (
  id      int generated always as identity primary key,
  nombre  text not null check (length(trim(nombre)) > 0),
  correo  text unique check (correo = lower(correo)),
  clave   text,
  rol     text not null check (rol in ('dueno', 'vendedor')),
  activo  boolean not null default true,
  creado  timestamptz not null default now(),
  constraint clave_con_correo check (clave is null or correo is not null)
);

-- Del token solo se guarda su huella: con una copia de esta tabla no se puede entrar.
create table app.sesiones (
  token      text primary key,
  usuario_id int not null references app.usuarios on delete cascade,
  vence      timestamptz not null,
  creado     timestamptz not null default now()
);

create table app.intentos (
  correo text not null,
  fecha  timestamptz not null default now()
);
create index intentos_correo on app.intentos (correo, fecha);

-- Datos del predio que se muestran en el catálogo. Siempre es una sola fila.
create table app.configuracion (
  unica     boolean primary key default true check (unica),
  nombre    text not null default 'Mi predio',
  direccion text not null default '',
  horario   text not null default '',
  whatsapp  text not null default '' check (whatsapp ~ '^(502\d{8})?$'),
  tasa      numeric(5,4) not null default 0.16 check (tasa between 0 and 1),
  tema      text not null default 'noche' check (tema in ('noche', 'dia')),
  ejemplo   boolean not null default false
);
insert into app.configuracion default values;

create table app.clientes (
  id        int generated always as identity primary key,
  tipo_doc  text not null default 'dpi' check (tipo_doc in ('dpi', 'pasaporte', 'empresa')),
  nombres   text not null check (length(trim(nombres)) > 0),
  apellidos text not null default '',
  documento text not null default '',
  nit       text not null,
  telefono  text not null,
  correo    text not null default '',
  direccion text not null default '',
  creado    timestamptz not null default now(),
  constraint documento_presente check (tipo_doc = 'empresa' or documento <> ''),
  constraint empresa_con_nit check (tipo_doc <> 'empresa' or nit <> 'CF')
);
create unique index clientes_documento on app.clientes (tipo_doc, documento) where documento <> '';
create unique index clientes_empresa on app.clientes (nit) where tipo_doc = 'empresa';

create table app.vehiculos (
  id               int generated always as identity primary key,
  marca            text not null check (marca <> ''),
  modelo           text not null check (modelo <> ''),
  anio             int not null check (anio between 1950 and 2100),
  carroceria       text not null check (carroceria in ('SUV', 'Pickup', 'Sedán', 'Hatchback', 'Microbús')),
  placa            text not null default '',
  modalidad        text not null check (modalidad in ('propio', 'consignacion')),
  color            text not null check (color <> ''),
  combustible      text not null check (combustible in ('Gasolina', 'Diésel', 'Híbrido', 'Eléctrico')),
  transmision      text not null default 'Mecánica' check (transmision in ('Mecánica', 'Automática')),
  motor            text not null default '',
  kilometraje      int not null check (kilometraje between 0 and 1999999),
  vin              text not null default '',
  numero_motor     text not null default '',
  descripcion      text not null default '' check (length(descripcion) <= 600),
  fecha_compra     timestamptz not null,
  -- En consignación es lo acordado con el dueño: se le paga hasta que el carro se vende.
  precio_compra    numeric(12,2) not null check (precio_compra > 0),
  proveedor_id     int references app.clientes,
  fecha_disponible timestamptz,
  precio_pedido    numeric(12,2) check (precio_pedido > 0),
  creado           timestamptz not null default now(),
  constraint a_la_venta_con_precio check ((fecha_disponible is null) = (precio_pedido is null))
);
create unique index vehiculos_vin on app.vehiculos (vin) where vin <> '';
create index vehiculos_fecha on app.vehiculos (fecha_compra desc);
create index vehiculos_proveedor on app.vehiculos (proveedor_id);

create table app.ventas (
  id           int generated always as identity primary key,
  vehiculo_id  int not null references app.vehiculos,
  fecha        timestamptz not null,
  precio       numeric(12,2) not null check (precio > 0),
  vendedor_id  int not null references app.usuarios,
  forma_pago   text not null check (forma_pago in ('Contado', 'Financiamiento', 'Trade-in')),
  comprador_id int not null references app.clientes,
  anulada      boolean not null default false,
  motivo       text not null default '',
  creado       timestamptz not null default now(),
  constraint anulada_con_motivo check (not anulada or motivo <> '')
);
-- La regla más importante: un carro tiene una sola venta vigente, aunque dos personas la registren a la vez.
create unique index una_venta_vigente on app.ventas (vehiculo_id) where not anulada;
create index ventas_fecha on app.ventas (fecha) where not anulada;
create index ventas_comprador on app.ventas (comprador_id);

create table app.gastos (
  id          int generated always as identity primary key,
  vehiculo_id int not null references app.vehiculos,
  -- La comisión nace con la venta y se anula con ella.
  venta_id    int references app.ventas,
  fecha       timestamptz not null,
  tipo        text not null check (tipo in ('mecanica', 'pintura', 'llantas', 'limpieza', 'tramites', 'traslado', 'publicidad', 'comision', 'otro')),
  descripcion text not null default '',
  monto       numeric(12,2) not null check (monto > 0),
  anulado     boolean not null default false,
  motivo      text not null default '',
  creado      timestamptz not null default now(),
  constraint anulado_con_motivo check (not anulado or motivo <> '')
);
create index gastos_vehiculo on app.gastos (vehiculo_id) where not anulado;
create index gastos_fecha on app.gastos (fecha) where not anulado;

create table app.notas (
  id          int generated always as identity primary key,
  vehiculo_id int not null references app.vehiculos,
  usuario_id  int references app.usuarios,
  fecha       timestamptz not null default now(),
  texto       text not null default '' check (length(texto) <= 1000),
  foto        uuid,
  constraint nota_con_algo check (texto <> '' or foto is not null)
);
create index notas_vehiculo on app.notas (vehiculo_id);

-- Las imágenes viven en Cloudflare KV; aquí solo se sabe de qué carro son y en qué orden van. La primera es la portada.
create table app.fotos (
  id          uuid primary key,
  vehiculo_id int not null references app.vehiculos,
  orden       int not null,
  creado      timestamptz not null default now()
);
create index fotos_vehiculo on app.fotos (vehiculo_id, orden);

-- Lo que el dueño lee en la ficha de cada carro.
create table app.historial (
  id          int generated always as identity primary key,
  vehiculo_id int not null references app.vehiculos,
  usuario_id  int references app.usuarios,
  fecha       timestamptz not null default now(),
  texto       text not null
);
create index historial_vehiculo on app.historial (vehiculo_id, fecha desc);

-- Registro completo de cambios, para investigar. La llenan los triggers y nadie la puede modificar.
create table app.bitacora (
  id         bigint generated always as identity primary key,
  fecha      timestamptz not null default now(),
  usuario_id int,
  tabla      text not null,
  registro   text not null,
  accion     text not null,
  antes      jsonb,
  despues    jsonb
);

create function app.registrar_cambio() returns trigger language plpgsql as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'clave' end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'clave' end;
begin
  if a is distinct from d then
    insert into app.bitacora (usuario_id, tabla, registro, accion, antes, despues)
    values (nullif(current_setting('app.usuario', true), '')::int, tg_table_name, coalesce(d, a) ->> 'id', tg_op, a, d);
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['usuarios', 'clientes', 'vehiculos', 'ventas', 'gastos', 'notas'] loop
    execute format('create trigger bitacora after insert or update or delete on app.%I for each row execute function app.registrar_cambio()', t);
  end loop;
end $$;

create function app.no_modificar() returns trigger language plpgsql as $$
begin
  raise exception 'La tabla % no se puede modificar.', tg_table_name;
end $$;
create trigger intocable before update or delete on app.bitacora for each row execute function app.no_modificar();
create trigger intocable before update or delete on app.historial for each row execute function app.no_modificar();
