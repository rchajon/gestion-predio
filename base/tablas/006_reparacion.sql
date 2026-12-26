-- Un carro que está en el taller sale del catálogo, igual que uno en preparación. En los dos casos se guarda el último precio que pedía.
drop function if exists app.a_preparacion(text, jsonb);
alter table app.vehiculos
  add column en_reparacion boolean not null default false,
  drop constraint a_la_venta_con_precio,
  add constraint a_la_venta_con_precio check (fecha_disponible is null or (precio_pedido is not null and not en_reparacion));

-- Las sesiones ahora duran 12 horas sin uso. A las que ya estaban abiertas también les aplica.
update app.sesiones set vence = least(vence, now() + interval '12 hours');
