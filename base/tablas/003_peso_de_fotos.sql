-- Cuánto pesa cada foto, para saber cuánto falta para llenar el almacén gratis. Las de antes quedan sin dato.
alter table app.fotos add column peso int check (peso > 0);
