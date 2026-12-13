# Regla Idealista — ¿montar navegador en Captador?

**Repo operativo:** VPS Captador (`docs/REGLA-IDEALISTA-NAVEGADOR.md` allí es la copia en producción).  
**Panel NH:** relay `kelify-relay` mode `ficha` prueba `telefono_via=idealista_out` antes del navegador.

## Umbral (acordado dic 2025)

- **X = 50 %**
- **Mínimo 10** fichas `idealista_only` en la ventana de **7 días**

```
idealista_only_sin_tel / idealista_only >= 50 %
Y idealista_only >= 10
```

→ **IMPLEMENTAR NAVEGADOR** (abrir idealista.com tras `/out/` → clic «Ver teléfono»).

Si no se cumple → **seguir relay + phone_retry** (sin navegador Idealista).

## Medición (Captador)

Contadores diarios en `pipeline-counters.json`; agregado 7d en `/status` y veredicto en **informe Telegram 20:00**:

```text
Idealista 7d: {sin_tel}/{total} ({X}%) → seguir relay + retry | IMPLEMENTAR NAVEGADOR
```

Campos: `fichas_idealista_only`, `fichas_idealista_only_sin_tel`, `via_idealista_out`.

## Relacionado

- [PROMPT-DEEPSEEK-KELIFY-MAX-VOLUMEN.md](./PROMPT-DEEPSEEK-KELIFY-MAX-VOLUMEN.md)
- NH: `api/_kelify-relay.js` → `resolveKelifyContactPhone` / `idealista_out`