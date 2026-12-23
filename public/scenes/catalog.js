// Catálogo de Escenas MVP (solo datos: la pestaña lo lee sin cargar nada pesado)
// len: segundos que dura entera (sin él, 12) · part: tanda a la que pertenece (sin él, la 1)
export const SCENES = [
  { id: 'fenix', name: 'Fénix del Volcán', tag: 'El cráter estalla, el fénix abre las alas y tu foto arde en un corazón de rubí' },
  { id: 'leon', name: 'León Guardián', tag: 'Una estatua de piedra despierta, se vuelve oro y ruge con tu foto en su escudo' },
  { id: 'dragon', name: 'Dragón y la Perla', tag: 'Vuela desde la luna y se enrosca alrededor de la perla con tu foto' },
  { id: 'mariposa', name: 'Jardín de Mariposas', tag: 'Un enjambre teje un capullo y nacen alas gigantes de vitral' },
  { id: 'hielo', name: 'Palacio de Hielo', tag: 'Dos cisnes de cristal se tocan y crece un corazón congelado' },
  { id: 'ronin', name: 'Corte de Katana', tag: 'La máscara samurái se parte en dos y detrás apareces tú', unique: true },
  { id: 'oceano', name: 'Reino Submarino', tag: 'La concha gigante se abre: tu foto es la perla' },
  { id: 'libro', name: 'Cuento Pop-Up', tag: 'Un libro con tu nombre se abre y su mundo de papel se levanta', unique: true },
  { id: 'moneda', name: 'Tu Rostro en Oro', tag: 'Una prensa acuña una moneda con tu cara en relieve', unique: true },
  { id: 'estrellas', name: 'Constelación', tag: 'Miles de estrellas forman tu foto; cada nivel dibuja su propia figura', unique: true },
  { id: 'rosa', name: 'Pink City', tag: 'Chica anime en su ciudad de neón: salta, te saca el ✌ y abraza un móvil gigante con tu foto', len: 17, part: 2 },
  { id: 'otaku', name: 'Despertar', tag: 'Anime de acción: del manga en tinta al puñetazo que rompe la pantalla', len: 19, part: 2 },
  { id: 'pirata', name: 'Rey de los Mares', tag: 'Aventura pirata de anime: tu cartel de «Se busca», un sombrero de paja y un cofre lleno de oro', len: 18, part: 2 },
  { id: 'bano', name: 'El Trono', tag: 'Suena la cadena, se abre el baño y apareces en la taza', len: 17, part: 2 },
  { id: 'cuervos', name: 'Bosque de los Cuervos', tag: 'Persigue al cuervo entre los árboles; la bandada destapa tu foto bajo la luna', len: 18, part: 2 },
  { id: 'neon', name: 'Ciudad Neón', tag: 'Persecución cyberpunk y tu rostro en un holograma gigante', len: 17, part: 2 },
  { id: 'pixel', name: 'Jefe Final', tag: 'Videojuego de 16 bits: vences al dragón y sus píxeles forman tu foto', len: 17, part: 2 },
  { id: 'agujero', name: 'Horizonte de Sucesos', tag: 'Caída a un agujero negro y tu cara dentro del casco del astronauta', len: 18.5, part: 2 },
  { id: 'muertos', name: 'Fiesta de Calaveras', tag: 'Callejón de velas, calavera que ríe, mariachis de papel y tu foto en un corazón de hojalata', len: 17.6, part: 2 },
  { id: 'futbol', name: 'Golazo', tag: 'Tu nombre en la camiseta, gol a la escuadra y la copa con tu foto', len: 19.6, part: 2 },
  { id: 'garra', name: 'Máquina de Peluches', tag: 'La garra se lleva la cápsula dorada y los peluches abrazan tu foto', len: 17, part: 2 },
  { id: 'faraon', name: 'Tumba del Faraón', tag: 'Los dioses del muro cobran vida, la máscara se abre y tu foto sale como un sol con alas', len: 17, part: 2 },
  { id: 'drift', name: 'Drift al Atardecer', tag: 'Póster retro: el coche derrapa en círculo, imprime tu foto y la convierte en el sol', len: 17, part: 2 }
];

// Las tandas se ven por separado en el Studio, cada una en su pestaña
export const SCENE_PARTS = [
  { id: 1, name: 'Parte 1', note: 'Los primeros' },
  { id: 2, name: 'Parte 2', note: 'Los nuevos' }
].map((p) => ({ ...p, items: SCENES.filter((s) => (s.part || 1) === p.id) }));

// Segundos en pantalla: entera cuando es solo de esa persona; en un top va más corta, con el nombre, el puesto y los puntos ya a la vista
export const sceneSeconds = (id, rank = 0) => {
  const len = SCENES.find((s) => s.id === id)?.len || 12;
  return !rank ? len : len > 12 ? (rank === 1 ? 16 : 13.5) : rank === 1 ? 12 : 10;
};
