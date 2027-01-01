# GSC — «Rastreada: actualmente sin indexar» (38 URLs)

Exportado desde Search Console el **2026-01-01**. Google ya rastreó pero no guardó en el índice (calidad, canibalización entre landings, poco señal).

## Qué hacer tú (manual)

1. **Inspección de URL** → pegar solo las de **Prioridad P0** (abajo) → **Solicitar indexación** (máx. ~10/día).
2. **No solicites** la demo ni `blog-articulo?slug=` (utilidad / URL legacy).
3. El resto (**P1/P2**): dejar en cola; mejoran con enlaces desde hubs (`/vender`, `/comprar`, `/mapa-del-sitio`, `/blog`).

## P0 — solicitar indexación primero

| URL | Motivo |
|-----|--------|
| https://www.nuevahabitat.com/vender-como-particular-barcelona | Hub intención «particular» |
| https://www.nuevahabitat.com/vender-piso-rapido-barcelona | Venta urgente / captación |
| https://www.nuevahabitat.com/nuevahabitat-vs-agencia-tradicional-barcelona | Comparativa transaccional |
| https://www.nuevahabitat.com/nuevahabitat-vs-fotocasa-particular | Comparativa transaccional |
| https://www.nuevahabitat.com/vender-por-tu-cuenta-vs-nuevahabitat-barcelona | Comparativa transaccional |
| https://www.nuevahabitat.com/venta-clasica-barcelona | Plan venta (si aún sin indexar) |
| https://www.nuevahabitat.com/venta-integral-barcelona | Plan venta |
| https://www.nuevahabitat.com/inmobiliaria-precio-fijo-gracia-barcelona | Precio fijo + barrio fuerte |
| https://www.nuevahabitat.com/venta-piso-economica-poblenou-barcelona | Intención económica zona |
| https://www.nuevahabitat.com/blog/housfy-vs-precio-fijo-barcelona | Blog alineado con conversión |

## P1 — segunda tanda (comprador + blog)

- https://www.nuevahabitat.com/comprar-piso-les-corts-barcelona
- https://www.nuevahabitat.com/comprar-piso-diagonal-mar-barcelona
- https://www.nuevahabitat.com/comprar-piso-sant-marti-barcelona
- https://www.nuevahabitat.com/comprar-piso-nou-barris-barcelona
- https://www.nuevahabitat.com/comprar-piso-esplugues-barcelona
- https://www.nuevahabitat.com/comprar-piso-sant-antoni-barcelona
- https://www.nuevahabitat.com/blog/guia-valoracion-piso-barcelona-2026
- https://www.nuevahabitat.com/blog/como-vender-rapido
- https://www.nuevahabitat.com/blog/cadena-compraventa-tasacion-hipoteca-barcelona-2026

## P2 — landings barrio (cola natural)

Muchas comparten plantilla; Google puede indexar solo algunas si no hay enlaces fuertes.

**Vender (barrio / situación):**  
`vender-eixample`, `vender-sants`, `vender-gracia`, `vender-poblenou`, `vender-sant-andreu`, `vender-poble-sec`, `vender-piso-gotic-barcelona`, `vender-piso-born-barcelona`, `vender-piso-raval-barcelona`, `vender-camp-den-grassot-barcelona`, `vender-bon-pastor-barcelona`, `vender-sant-pere-santa-caterina-barcelona`, `vender-piso-okupado-barcelona`, `vender-piso-separacion-divorcio-barcelona`, `vender-segunda-residencia-barcelona`

**Particular por barrio:**  
`vender-como-particular-les-corts-barcelona`, `vender-como-particular-ciutat-vella-barcelona`, `vender-como-particular-gracia-barcelona`, `vender-como-particular-sarria-barcelona`

## Ignorar (correcto que no indexen)

| URL | Notas |
|-----|--------|
| https://www.nuevahabitat.com/demo-panel-propietario-alquiler.html?context=integral&zona=santandreu | `noindex` + `robots.txt` |
| https://www.nuevahabitat.com/blog-articulo?slug=contrato-arras | Usar https://www.nuevahabitat.com/blog/contrato-arras (301) |

## Mejoras futuras en repo (no urgente)

- Enlazar P2 desde hub de barrio correspondiente y `/mapa-del-sitio`.
- URLs limpias para fichas `inmueble-detalle` (no aparecen en esta lista de 38, pero suelen ser el siguiente cuello de botella).