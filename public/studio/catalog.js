// Catálogo de Placas de Estudio (mostrador de MVP). Solo datos: la pestaña lo lee sin cargar nada pesado.
export const PLATES = [
  { id: 'manga', name: 'Manga a Color', tag: 'La streamer sale de la viñeta, el papel se rompe y levanta tu foto' },
  { id: 'vagon', name: 'Último Vagón', tag: 'Grafiti a mano en un metro nocturno: tu nombre se pinta con aerosol', urban: true },
  { id: 'clavada', name: 'Clavada', tag: 'Corre, salta y revienta el aro frente a tu foto', urban: true },
  { id: 'tigre', name: 'Tigre de Tinta', tag: 'Un tigre de pincel salta del pergamino, ruge y se queda cuidando tu foto' },
  { id: 'ballena', name: 'Ballena de la Luna', tag: 'Cruza un mar de nubes y deja tu foto en la luna' },
  { id: 'fanzine', name: 'Fanzine', tag: 'Fotocopias, cinta y letras recortadas al estilo punk', urban: true },
  { id: 'drift', name: 'Drift Clandestino', tag: 'Derrape en un garaje de neón; el tacómetro marca tu nivel', urban: true },
  { id: 'invocacion', name: 'La Invocación', tag: 'La streamer en 3D abre un círculo mágico y te invoca', three: true }
];
export const PLATE_IDS = PLATES.map((p) => p.id);
