-- Lo que pide el catálogo de Vegas Company: cómo está cada carro, su video, la foto de anochecer y la vuelta.

alter table app.vehiculos
  -- Muchos carros llegan con un tablero que no es confiable: el kilometraje se puede dejar sin escribir.
  alter column kilometraje drop not null,
  drop constraint vehiculos_carroceria_check,
  add constraint vehiculos_carroceria_check check (carroceria in ('SUV', 'Pickup', 'Sedán', 'Hatchback', 'Deportivo', 'Microbús')),
  add column cuatro_x_cuatro boolean not null default false,
  -- Una parte sin dato es que no se ha revisado: {"motor": {"bien": true, "detalle": ""}, "caja": {"bien": false, "detalle": "empieza a fallar"}}
  add column revision jsonb not null default '{}',
  -- Inactivo ante la SAT: no puede circular hasta que se active. No dice nada de la mecánica.
  add column inactivo boolean not null default false,
  add column solo_efectivo boolean not null default false,
  add column tiktok text not null default '' check (tiktok ~ '^(https://([a-z]+\.)?tiktok\.com/\S+)?$'),
  -- Se enseña grande, antes de la lista.
  add column destacado boolean not null default false,
  -- La ficha que lee quien compra. Lo que no se sabe se queda sin dato.
  add column version text not null default '' check (length(version) <= 30),
  add column cilindros int check (cilindros between 1 and 16),
  add column puertas int check (puertas between 1 and 9),
  add column asientos int check (asientos between 1 and 60),
  add column uso text not null default '' check (uso in ('', 'Particular', 'Comercial')),
  -- Lo que trae de más: ["Aros de aleación", "Cámara de retroceso"]
  add column equipo jsonb not null default '[]' check (jsonb_typeof(equipo) = 'array'),
  -- La vuelta al carro sale de un video. Son dos archivos: el de pantalla grande y el de celular (termina en -m).
  add column vuelta uuid,
  add column vuelta_peso int check (vuelta_peso > 0),
  add constraint vuelta_con_peso check ((vuelta is null) = (vuelta_peso is null));

-- La misma foto, de anochecer. La original se conserva y se puede volver a ella.
alter table app.fotos add column noche uuid, add column peso_noche int check (peso_noche > 0);

alter table app.configuracion
  drop column tasa,
  drop column tema,
  add column whatsapp_otro text not null default '' check (whatsapp_otro ~ '^(502\d{8})?$'),
  -- A dónde escribe quien le quiere vender su carro al predio.
  add column whatsapp_compra text not null default '' check (whatsapp_compra ~ '^(502\d{8})?$'),
  add column tiktok text not null default '' check (tiktok ~ '^[\w.]{0,24}$'),
  add column seguidores text not null default '' check (length(seguidores) <= 10),
  add column facebook text not null default '' check (facebook ~ '^(https://([a-z-]+\.)?(facebook|fb)\.com/\S+)?$'),
  add column instagram text not null default '' check (instagram ~ '^(https://www\.instagram\.com/[\w.]+)?$'),
  add column youtube text not null default '' check (youtube ~ '^(https://www\.youtube\.com/\S+)?$'),
  add column correo text not null default '' check (correo ~ '^([^\s@]+@[^\s@]+\.[^\s@]{2,})?$'),
  add column mapa text not null default '' check (mapa ~ '^(https://\S+)?$'),
  -- La placa y el VIN se guardan siempre. El público los ve solo si el predio lo decide: con ellos se pueden falsificar los papeles de un carro.
  add column ver_placa boolean not null default false,
  -- Mientras los datos son de muestra, los botones del catálogo escriben aquí y no al predio.
  add column whatsapp_prueba text not null default '' check (whatsapp_prueba ~ '^(502\d{8})?$');
