import { createRoot } from 'react-dom/client'
import { WidgetApp } from './WidgetApp'
import '../index.css'

createRoot(document.getElementById('widget-root')!).render(<WidgetApp />)
