import '@fontsource/barlow/latin-300.css'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/knewave/latin-400.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Catalogo } from './catalogo'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Catalogo />
  </StrictMode>,
)
