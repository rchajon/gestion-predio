-- Para enseñar el sistema en internet sin que nadie lo dañe.

-- Una visita entra y recorre todo, pero la base no le deja guardar ningún cambio.
alter table app.usuarios add column visita boolean not null default false;

-- Hasta qué día llegan los datos de ejemplo. Cada noche se mueven para que «este mes» nunca quede vacío.
alter table app.configuracion add column ejemplo_al date;
