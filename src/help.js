// Ayuda gradual (una explicación la primera vez que se toca cada cosa), guía completa y apertura
const G = {
  'Escribir': [
    ['modes', '[data-mode-btn]', 'Cuatro formas de escribir', 'Word es la hoja de siempre. Concentración deja solo la máquina de escribir. Manuscrito es pluma y pergamino. Libro son páginas que se pasan. Con «atrás» sales.'],
    ['quicksave', '[data-act=quicksave]', 'Guardar', 'El texto se guarda solo. El disquete confirma tus cambios; el punto naranja avisa de que hay algo nuevo.'],
    ['format', '[data-act=format]', 'Panel de formato', 'Letra, color, resaltado, listas, columnas y copiar formato. «Atrás» lo cierra.'],
    ['insert', '[data-act=insert]', 'Insertar', 'Imágenes, tablas, comentarios y bloques especiales como carta, chat o canción. Coloca antes el cursor donde quieras que vayan.'],
    ['comments', '[data-act=comments]', 'Comentarios', 'Notas para ti sobre una parte del texto. No salen al imprimir ni al exportar. Toca un texto marcado para leer su comentario.'],
    ['resume', '[data-act=resume]', 'Dónde lo dejé', 'Apunta por dónde ibas. Verás la nota al volver a abrir este texto.'],
    ['pageview', '[data-act=pageview]', 'Vista de página', 'La hoja sola, sin botones, para leer sin tocar nada. «Atrás» vuelve.'],
    ['find', '[data-act=find]', 'Buscar y reemplazar', 'Busca en todo el proyecto. Las apariciones de esta parte quedan marcadas.'],
    ['spell', '[data-act=spell]', 'Corrector', 'Toca una palabra subrayada para corregirla. La gramática en línea es un botón aparte y necesita internet.'],
    ['dictate', '[data-act=dictate]', 'Dictar', 'Habla y la app escribe. Di «punto», «coma» o «nuevo párrafo».'],
    ['read', '[data-act=read]', 'Escuchar', 'Lee el texto desde el cursor. Sirve para cazar frases que suenan mal.'],
    ['synonyms', '[data-act=synonyms]', 'Sinónimos', 'Toca dentro de una palabra y abre esto. Elige otra y se sustituye.'],
    ['footnote', '[data-act=footnote]', 'Nota al pie', 'Añade un número en el texto. Tócalo para editar la nota.'],
    ['keyboard', '[data-act=keyboard]', 'Teclado', 'Lo esconde o lo muestra para leer a pantalla completa.'],
  ],
  'Organizar': [
    ['nav', '[data-act=nav]', 'Capítulos', 'Las partes de tu libro o las escenas del guion. Desde aquí añades, ordenas y borras.'],
    ['board', '[data-act=board]', 'Tarjetas', 'Un corcho con tus partes. Arrástralas para cambiar el orden.'],
    ['drafts', '[data-act=drafts]', 'Borradores', 'Guarda una foto del libro entero, compárala y recupérala.'],
    ['threads', '[data-act=threads]', 'Personajes e hilos', 'Coloca a tus personajes y únelos con hilos: toca uno y luego otro.'],
    ['timeline', '[data-act=timeline]', 'Línea de tiempo', 'Qué pasa y cuándo, enlazado con tus capítulos.'],
    ['maps', '[data-act=maps]', 'Mapas', 'Mundos de fantasía, ciudades, mazmorras de rol, investigaciones y planos de escenario.'],
    ['map-land', '[data-mp=tool][data-id=land]', 'Tierra', 'Pinta con el dedo: las costas y las olas salen solas. Con Mar la recortas.'],
    ['map-relief', '[data-mp=tool][data-id=relief]', 'Relieve', 'Elige montaña o bosque y arrastra: se llena solo.'],
    ['map-label', '[data-mp=tool][data-id=label]', 'Nombres', 'Escribe el nombre abajo y toca el mapa. Si arrastras, sigue la curva.'],
    ['map-select', '[data-mp=tool][data-id=select]', 'Elegir', 'Toca cualquier cosa para moverla, agrandarla, hacerla secreta o borrarla.'],
    ['map-fog', '[data-mp=tool][data-id=fog]', 'Niebla', 'Actívala y arrastra para descubrir lo que ven tus jugadores.'],
    ['map-3d', '[data-mp=three]', 'Mapa en 3D', 'Levanta montañas, casas y muros. Un dedo gira; dos acercan y desplazan.'],
    ['map-play', '[data-mp=play]', 'Vista de jugadores', 'Pantalla completa sin lo marcado como secreto. Con niebla, toca para ir descubriendo.'],
    ['sources', '[data-act=sources]', 'Fuentes de consulta', 'Libros, webs y entrevistas, con bibliografía automática.'],
  ],
  'Actuar': [
    ['cue', '#cue', 'Marcas de actuación', 'PAUSA, MÚSICA, LUZ u OBJETO dentro del texto. No se leen en voz alta y cuentan en el tiempo.'],
    ['pace', '[data-act=pace]', 'Duración en escena', 'Cuánto tarda el texto dicho en voz alta, a tu ritmo.'],
    ['show', '[data-act=show]', 'Escaleta del show', 'Junta rutinas, ordénalas y mira cuánto dura la función y qué atrezo llevar.'],
    ['stage', '[data-act=stage]', 'Escenario', 'Texto grande que avanza solo, con espejo y pedal.'],
  ],
  'Terminar': [
    ['pages', '[data-press=pages]', 'Ver páginas', 'El libro tal como saldrá impreso. Desliza para pasar; en tableta se ven dos páginas enfrentadas.'],
    ['compare', '[data-press=compare]', 'Comparar estilos', 'Tres estilos lado a lado con sus páginas y el coste por ejemplar.'],
    ['wrap', '[data-press=wrap]', 'Tapa para imprenta', 'Contraportada, lomo y portada en un solo archivo, con las medidas según las páginas.'],
    ['continuity', '[data-act=continuity]', 'Continuidad', 'Nombres sin ficha, fichas que no usas, enlaces rotos y fechas que no existen.'],
    ['rename', '[data-act=rename]', 'Cambiar un nombre', 'Ves cada aparición antes de cambiarla en todo el libro, y puedes deshacerlo.'],
    ['writing', '[data-act=writing]', 'Muletillas y estilo', 'Palabras de relleno, adverbios en -mente y voz pasiva. Son avisos, no errores.'],
    ['rhymes', '[data-act=rhymes]', 'Rimas', 'Para letras y remates: rimas consonantes y asonantes.'],
    ['bookindex', '[data-act=bookindex]', 'Índice y permisos', 'Índice alfabético con páginas y control de las citas que necesitan permiso.'],
    ['world', '[data-act=world]', 'Mundo', 'Fichas con plantilla para personajes, lugares, reglas y rutinas de magia. En el texto, escribe @ para enlazar una.'],
    ['relations', '[data-wd=relations]', 'Relaciones y árbol', 'Une dos fichas y se dibuja el árbol genealógico o la red. Puedes guardar el dibujo.'],
    ['knows', '[data-wd=knows]', 'Quién sabe qué', 'Apunta secretos y en qué capítulo se entera el lector y cada personaje.'],
    ['goals', '[data-act=goals]', 'Metas', 'Pon cuántas palabras quieres y una fecha: te digo cuánto escribir al día.'],
    ['calendar', '[data-act=calendar]', 'Calendario', 'Sucesos con fecha, en lista o por meses. Puedes inventar meses y días de la semana.'],
    ['moodboard', '[data-act=moodboard]', 'Tablero libre', 'Notas, imágenes, colores y dibujos para inspirarte. Se arrastran con el dedo.'],
    ['series', '[data-act=series]', 'Serie y versiones', 'Agrupa libros en series y prueba rumbos alternativos con «¿Qué pasaría si…?».'],
    ['alphabets', '[data-act=alphabets]', 'Alfabetos', 'Dibuja letras inventadas y escribe con ellas.'],
    ['montage', '[data-x=montage]', 'Lista de montaje', 'Todo lo que hay que llevar y preparar para el show, para ir marcando.'],
    ['look', '[data-act=look]', 'Apariencia', '38 temas, sonidos y música, tu foto de fondo, tamaño de letra y bloqueo con PIN.'],
    ['import', '[data-act=import]', 'Importar', 'Word, ODT, RTF, Markdown, un ZIP de capítulos o de Scrivener. Si repites un archivo, verás qué cambió.'],
    ['audio', '[data-act=audio]', 'Audiolibro y voz', 'Graba notas o lecturas por capítulo, apunta pronunciaciones y saca el guion.'],
    ['launch', '[data-act=launch]', 'Plan de lanzamiento', 'Pon la fecha y tendrás cada tarea con su día.'],
    ['health', '[data-act=health]', 'Salud del libro', 'Avisa de fallos antes de publicar y calcula el lomo.'],
    ['design', '[data-act=design]', 'Estilo del libro', 'Cómo empieza cada capítulo al imprimir y exportar.'],
    ['insights', '[data-act=insights]', 'Informe del texto', 'Largo, repeticiones y ritmo de tus frases.'],
    ['custom', '[data-act=custom]', 'Tapa', 'Color, material, letras y foto de tu portada.'],
    ['print', '[data-act=print]', 'Imprimir', 'Papel, márgenes, numeración o folleto para coser.'],
    ['export', '[data-act=export]', 'Exportar', 'Word, PDF, libro electrónico y formatos de guion.'],
  ],
  'Biblioteca y ajustes': [
    ['library', '[data-act=library]', 'Biblioteca', 'Tus estantes: libros, cuadernos y folios.'],
    ['backups', '[data-act=backups]', 'Copias de seguridad', 'Candil guarda una copia por día. Desde aquí la recuperas.'],
    ['studio', '[data-act=studio]', 'Estudio', 'La máquina de escribir, la luz de la lámpara y el sonido ambiente.'],
    ['stats', '[data-act=stats]', 'Estadísticas', 'Palabras por día y sprints contra reloj.'],
    ['cloud', '[data-act=cloud]', 'Google Drive', 'Opcional y con internet: tus textos en varios dispositivos.'],
  ],
};
const ALL = Object.values(G).flat();

export function createHelp(settings, api) {
  const dlg = document.getElementById('dlg'), card = document.createElement('aside');
  card.id = 'hint'; card.setAttribute('role', 'status');
  const seen = () => settings.hints ||= { off: false, seen: {} };
  const muted = () => { try { return localStorage.candilTour === 'off' || seen().off; } catch { return seen().off; } };
  const hide = () => card.remove();
  function show(title, text) {
    card.innerHTML = `<h3>${title}</h3><p>${text}</p><div><button data-h="off">No explicar más</button><button data-h="ok" class="primary">Entendido</button></div>`;
    (dlg.open ? dlg : document.body).append(card);
  }
  card.addEventListener('click', e => {
    e.stopPropagation();
    const h = e.target.closest('button')?.dataset.h;
    if (h === 'off') { seen().off = true; api.save(); api.toast('Sin explicaciones. La guía completa sigue en el menú.'); }
    if (h) hide();
  });
  card.addEventListener('mousedown', e => e.preventDefault());
  const offer = el => {
    if (muted() || api.busy()) return;
    const t = ALL.find(([, sel]) => el.closest?.(sel));
    if (!t || seen().seen[t[0]]) return;
    seen().seen[t[0]] = true; api.save();
    // primero se abre la cosa; después se explica encima
    setTimeout(() => show(t[2], t[3]), 250);
  };
  document.addEventListener('click', e => offer(e.target), true);
  document.addEventListener('change', e => e.target.id === 'cue' && offer(e.target), true);
  return {
    hide,
    get visible() { return card.isConnected; },
    welcome() {
      if (muted() || seen().seen.welcome) return;
      seen().seen.welcome = true; api.save();
      show('Bienvenido a Candil', 'Toca un lomo para empezar. Te explico cada cosa la primera vez que la uses; la guía completa está en «?».');
    },
    guide() {
      hide();
      dlg.innerHTML = `<h2>Guía completa</h2>${Object.entries(G).map(([name, list]) => `<details class="guide"><summary>${name}</summary>${list.map(t => `<h4>${t[2]}</h4><p>${t[3]}</p>`).join('')}</details>`).join('')}
        <div class="dfoot"><button data-h="again">Volver a explicar todo</button><button data-h="tour">Recorrido de esta pantalla</button><button data-h="close" class="primary">Cerrar</button></div>`;
      dlg.onclick = e => {
        const h = e.target.closest('button')?.dataset.h;
        if (!h) return;
        dlg.close();
        if (h === 'again') { settings.hints = { off: false, seen: {} }; api.save(); api.toast('Las explicaciones volverán a aparecer.'); }
        if (h === 'tour') api.tour();
      };
      dlg.showModal();
    },
  };
}

// Apertura: cada letra de «Candil» prueba tipografías hasta quedar en la nuestra
const FACES = ['UnifrakturMaguntia', 'Special Elite', 'Dancing Script', 'Playfair Display', 'Oswald', 'Cormorant Garamond', 'Courier Prime', 'Abril Fatface', 'Great Vibes', 'Libre Baskerville'];
export async function opening(fonts) {
  const boot = document.getElementById('boot'), word = boot?.querySelector('b');
  if (!word || navigator.webdriver || document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return boot?.classList.add('set');
  const faces = [...FACES.filter(f => fonts.includes(f)), ...fonts].slice(0, 10);
  await Promise.race([Promise.all(faces.map(f => document.fonts.load(`40px "${f}"`, 'Candil').catch(() => {}))), new Promise(r => setTimeout(r, 900))]);
  const letters = [...word.children];
  boot.classList.add('play');
  let skip = false;
  boot.addEventListener('pointerdown', () => { skip = true; }, { once: true });
  for (let step = 0; step < 24 && !skip; step++) {
    letters.forEach((l, i) => {
      const done = step >= 10 + i * 2;
      l.style.fontFamily = done ? '' : `"${faces[(step + i * 3) % faces.length]}"`;
      l.classList.toggle('done', done);
    });
    await new Promise(r => setTimeout(r, 70 + step * 3));
  }
  letters.forEach(l => { l.style.fontFamily = ''; l.classList.add('done'); });
  boot.classList.add('set');
  await new Promise(r => setTimeout(r, skip ? 0 : 450));
}
