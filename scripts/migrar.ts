/** `npm run migrar`: pone al día la base publicada después de cambiar algo en `base/`. */
import { prepararBase } from './preparar.ts'

const base = await prepararBase()
await base.cerrar()
