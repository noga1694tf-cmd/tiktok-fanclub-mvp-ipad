// Calcula la huella de los archivos pesados → public/asset-manifest.json. Se ejecuta solo con «npm install».
// Ejecútalo también antes de guardar en git si cambiaste modelos, dibujos o sonidos: npm run huellas
import { writeManifest } from '../lib/assetMap.js';

try {
  console.log(`Huellas de ${writeManifest()} archivos pesados listas.`);
} catch (err) {
  console.warn('No se pudieron calcular las huellas; el servidor lo hará al arrancar.', err?.message || err);
}
