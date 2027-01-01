import notices from '../licenses/in-app/billing.json'
import native from '../licenses/in-app/android.json'
import components from '../licenses/in-app/android-services.json'

export const billing=notices
// Reuse the complete Apache 2.0 text already shipped with fbjni.
const apache=native.find(entry=>entry.id==='fbjni-license')!.body
export const androidLibraries=[
 ...native,
 ...components.map(entry=>({
    title:entry.title,
    body:[entry.coordinate,entry.body,...(entry.apache?[apache]:[])].join('\n\n')
 }))
]
