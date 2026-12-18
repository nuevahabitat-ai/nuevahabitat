-- Backfill tipo_inmueble (corrección): usar regex sin \b (no fiable con acentos)
UPDATE particulares
   SET tipo_inmueble = CASE
     WHEN titulo ~* '(^|[^a-záéíóúñ])local(es)?([^a-záéíóúñ]|$)' THEN 'local'
     WHEN titulo ~* '(^|[^a-záéíóúñ])oficina([^a-záéíóúñ]|$)' THEN 'oficina'
     WHEN titulo ~* '(^|[^a-záéíóúñ])nave([^a-záéíóúñ]|$)' THEN 'nave'
     WHEN titulo ~* '(^|[^a-záéíóúñ])(garaje|parking)([^a-záéíóúñ]|$)' THEN 'garaje'
     WHEN titulo ~* '(^|[^a-záéíóúñ])(terreno|solar)([^a-záéíóúñ]|$)' THEN 'terreno'
     WHEN titulo ~* 'ático|atico' THEN 'atico'
     WHEN titulo ~* 'dúplex|duplex' THEN 'duplex'
     WHEN titulo ~* '(^|[^a-záéíóúñ])(chalet|adosado)([^a-záéíóúñ]|$)' THEN 'chalet'
     WHEN titulo ~* '(^|[^a-záéíóúñ])casa([^a-záéíóúñ]|$)' THEN 'casa'
     WHEN titulo ~* '(^|[^a-záéíóúñ])estudio([^a-záéíóúñ]|$)' THEN 'estudio'
     WHEN titulo ~* '(^|[^a-záéíóúñ])(piso|vivienda)([^a-záéíóúñ]|$)' THEN 'piso'
     ELSE tipo_inmueble
   END
 WHERE tipo_inmueble IS NULL AND titulo IS NOT NULL;
