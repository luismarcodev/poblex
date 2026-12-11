import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { Prisma, PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const SOLLANA_ID = '11111111-1111-4111-8111-111111111111';
const DEMO_MANAGER_EMAIL = 'gestor@sollana.poblex.es';
// Never hardcode this: the repository is public and the seed runs against the
// staging VPS, whose backoffice is reachable from the internet. Anyone reading
// a committed password could log in as a manager and publish a fake alert.
const DEMO_MANAGER_PASSWORD = requireDemoManagerPassword();

function requireDemoManagerPassword(): string {
  const value = process.env.SEED_DEMO_MANAGER_PASSWORD;
  if (!value || value.length < 12) {
    throw new Error(
      'SEED_DEMO_MANAGER_PASSWORD must be set (min. 12 characters) to seed the demo manager.',
    );
  }
  return value;
}

const DAY_MS = 86_400_000;
const now = Date.now();

// -----------------------------------------------------------------------------
// PENDIENTE ANTES DE LA DEMO AL ALCALDE
//
// Verificado contra fuentes reales (Wikipedia — es.wikipedia.org/wiki/Sollana
// — y la web oficial del Ajuntament, sollana.es) el 4 de noviembre de 2026:
//   - Alcalde real: Vicente José Codoñer Senón (PP).
//   - Población: 5.089 hab. (2025). Gentilicio: sollanero/-ra. Superficie
//     37,3 km². Comarca Ribera Baixa, partido judicial de Sueca.
//   - Fiestas patronales reales con fechas exactas: 22 de julio, Santa
//     María Magdalena (patrona); 9 de agosto, ofrenda al Cristo de la
//     Piedad; 10 de agosto, fiesta mayor del Santíssim Crist de la Pietat
//     (procesión nocturna iglesia de la Magdalena → Raval); 14 de agosto,
//     Nit de les Paelles (el Ayuntamiento paga los condimentos, los
//     vecinos cocinan en la calle desde las 21:00); del 17 al 24 de
//     agosto, semana taurina con plaza de toros de madera en la Plaça
//     Major. Fallas, del 15 al 19 de marzo.
//   - Patrimonio real: Iglesia de la Magdalena, Iglesia del Raval (antiguo
//     convento mercedario), Casa consistorial (fachada de 1922, Plaça
//     Major), Mercado municipal (junto a la plaza del Ayuntamiento).
//   - Economía real: agricultura de regadío (arroz, naranjos, maíz) con
//     agua del Júcar, Cooperativa Agrícola de Sollana.
//   - Topónimos: Plaça Major (ahí está el ayuntamiento), Avinguda de la
//     Constitució, Avinguda Ribera Baixa, Carrer Francesc de Vinatea,
//     Carrer Rei Jaume I, Plaça Joan Fuster, Carrer Joanot Martorell.
//   - Coordenadas del centro del pueblo (aproximadas, no geocodificación
//     exacta del edificio): 39.2779662, -0.3830231.
//   - `aemetZoneCode`: zona AEMET real de Sollana es "Litoral sur de
//     Valencia", código 774604 — confirmado contra aemet.es dos veces.
//   - Concejalías/áreas reales de la web oficial: Cultura, Educació,
//     Ocupació, Esports i Joventut, Formació, Hisenda, Indústria i
//     Comerç, Jutjat de Pau, Policia Local, Serveis Socials, Turisme i
//     Festes, Urbanisme. Asociación real confirmada: Col·lectiu Ullal.
//
// SIGUE SIN VERIFICAR — todavía inventado, no lo des por bueno delante del
// alcalde:
//   - Nombres de comercios (Bar Casa Pepe, Perruqueria Marisa...): no hay
//     directorio comercial real consultado, solo topónimos. La Cooperativa
//     Agrícola sí es real, pero sin dirección/teléfono verificados —
//     se siembra sin datos de contacto por eso.
//   - Nombres y horario de farmacias de guardia: la página de farmacias de
//     sollana.es carga el listado por JavaScript y no se pudo leer; la
//     carga real exige el calendario oficial del Colegio de Farmacéuticos
//     de Valencia.
//   - Nombres de instalaciones deportivas concretas (pista de pádel, de
//     tenis, pabellón): la web confirma que existe área de "Esports i
//     Joventut" pero no un listado público de instalaciones con nombre.
//   - Los textos de noticias están inspirados en titulares reales de la
//     portada de sollana.es a fecha de hoy (biblioteca, portal de empleo,
//     alertas por WhatsApp) pero reescritos, no son copia literal.
// -----------------------------------------------------------------------------

async function main(): Promise<void> {
  const municipality = await prisma.municipality.upsert({
    where: { slug: 'sollana' },
    // Sincroniza los campos de contenido investigado (zona AEMET, color) en
    // cada reseed, no solo en la creación — si no, un municipio ya existente
    // de una ejecución anterior se queda con datos viejos para siempre.
    update: {
      aemetZoneCode: '774604',
      primaryColor: null,
    },
    create: {
      id: SOLLANA_ID,
      slug: 'sollana',
      name: 'Sollana',
      province: 'Valencia',
      // Zona AEMET "Litoral sur de Valencia" — ver cabecera del fichero.
      aemetZoneCode: '774604',
      // Sollana usa el color por defecto de Poblex, no uno propio: null, no
      // un hex copiado. Un hex literal aquí se queda obsoleto cada vez que
      // se retoca la paleta de marca (coral → terracota → morado, los tres
      // en 2026) porque nada lo vuelve a sincronizar con
      // packages/poblex_design_system — pasó exactamente eso con el
      // `#AC3509` (acción coral) que había aquí hasta hoy. `null` siempre
      // sigue al valor por defecto vigente, sea cual sea.
      primaryColor: null,
      logoUrl: null,
      languages: ['es', 'va'],
      active: true,
    },
  });

  const passwordHash = await argon2.hash(DEMO_MANAGER_PASSWORD);
  const manager = await prisma.manager.upsert({
    where: { email: DEMO_MANAGER_EMAIL },
    // Re-seeding rotates the password to the current env value, so a leaked
    // one is revoked just by changing the variable and running the seed again.
    update: { passwordHash },
    create: {
      email: DEMO_MANAGER_EMAIL,
      passwordHash,
      displayName: 'Gestor demo Sollana',
    },
  });

  await prisma.managerMunicipality.upsert({
    where: {
      managerId_municipalityId: {
        managerId: manager.id,
        municipalityId: municipality.id,
      },
    },
    update: {},
    create: { managerId: manager.id, municipalityId: municipality.id },
  });

  await seedNews(municipality.id);
  await seedEvents(municipality.id);
  await seedAlert(municipality.id, manager.id);
  await seedSurveys(municipality.id);
  await seedForm(municipality.id);
  await seedDutyPharmacies(municipality.id);
  await seedBusinesses(municipality.id);
  await seedFacilities(municipality.id);
  await seedIncidents(municipality.id, manager.id);
  await seedReservations(municipality.id, manager.id);

  console.log('Seed completado:', {
    municipality: municipality.slug,
    manager: manager.email,
  });
}

async function seedNews(municipalityId: string): Promise<void> {
  if ((await prisma.news.count({ where: { municipalityId } })) > 0) return;

  const items: Prisma.NewsCreateManyInput[] = [
    {
      municipalityId,
      title: {
        es: 'Corte de agua programado en la Avinguda de la Constitució',
        va: "Tall d'aigua programat a l'Avinguda de la Constitució",
      },
      body: {
        es: 'El próximo martes de 9:00 a 14:00 habrá corte de suministro de agua potable en la Avinguda de la Constitució y calles adyacentes por trabajos de renovación de la red. Se recomienda hacer acopio la noche anterior.',
        va: "El pròxim dimarts de 9:00 a 14:00 hi haurà tall de subministrament d'aigua potable a l'Avinguda de la Constitució i carrers adjacents per treballs de renovació de la xarxa. Es recomana fer provisió la nit anterior.",
      },
      category: 'servicios',
      pinned: true,
      publishedAt: new Date(now - DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      title: {
        es: 'El Ayuntamiento estrena un servicio de avisos por WhatsApp',
        va: "L'Ajuntament estrena un servici d'avisos per WhatsApp",
      },
      body: {
        es: 'A partir de ahora, los vecinos que lo deseen pueden recibir los avisos municipales más importantes directamente por WhatsApp, además de por la app. La suscripción es voluntaria y se gestiona desde las oficinas municipales.',
        va: "A partir d'ara, els veïns que ho desitgen poden rebre els avisos municipals més importants directament per WhatsApp, a més de per l'app. La subscripció és voluntària i es gestiona des de les oficines municipals.",
      },
      category: 'servicios',
      pinned: true,
      publishedAt: new Date(now - 2 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      title: {
        es: 'Abierta la inscripción para el carnet de la Biblioteca Municipal',
        va: 'Oberta la inscripció per al carnet de la Biblioteca Municipal',
      },
      body: {
        es: 'La Biblioteca Municipal ha renovado su fondo con novedades editoriales. Quien todavía no tenga carnet puede solicitarlo en el propio mostrador con el DNI, sin cita previa.',
        va: 'La Biblioteca Municipal ha renovat el seu fons amb novetats editorials. Qui encara no tinga carnet pot sol·licitar-lo al mateix taulell amb el DNI, sense cita prèvia.',
      },
      category: 'cultura',
      pinned: false,
      publishedAt: new Date(now - 7 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      title: {
        es: 'En marcha el nuevo Portal de Empleo municipal',
        va: "En marxa el nou Portal d'Ocupació municipal",
      },
      body: {
        es: 'El área de Ocupació estrena un portal propio para facilitar el acceso al mercado laboral a los vecinos: ofertas, cursos de formación y orientación laboral en un solo sitio.',
        va: "L'àrea d'Ocupació estrena un portal propi per a facilitar l'accés al mercat laboral als veïns: ofertes, cursos de formació i orientació laboral en un sol lloc.",
      },
      category: 'empleo',
      pinned: false,
      publishedAt: new Date(now - 12 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      title: {
        es: 'Nuevo horario de la recogida de enseres',
        va: "Nou horari de la recollida d'estris",
      },
      body: {
        es: 'A partir de este mes, la recogida de enseres domésticos pasa a ser los primeros lunes de cada mes. Hay que dejar los objetos en la acera a partir de las 20:00 de la víspera y avisar previamente en las oficinas municipales.',
        va: "A partir d'aquest mes, la recollida d'estris domèstics passa a ser els primers dilluns de cada mes. Cal deixar els objectes a la vorera a partir de les 20:00 de la vespra i avisar prèviament a les oficines municipals.",
      },
      category: 'servicios',
      pinned: false,
      publishedAt: new Date(now - 3 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      // Solo en castellano: sirve para probar el fallback de idioma en la app.
      title: { es: 'Convocatoria de pleno ordinario' },
      body: {
        es: 'El pleno ordinario del Ayuntamiento se celebrará el último jueves de mes a las 20:00 en el salón de plenos. La sesión es pública y el orden del día está disponible en el tablón de anuncios.',
      },
      category: 'general',
      pinned: false,
      publishedAt: new Date(now - 10 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      title: {
        es: 'Programa de las Fiestas Patronales del Santíssim Crist de la Pietat',
        va: 'Programa de les Festes Patronals del Santíssim Crist de la Pietat',
      },
      body: {
        es: 'Del 9 al 24 de agosto, Sollana celebra sus fiestas mayores: la ofrenda del día 9, la procesión del Santíssim Crist de la Pietat el 10, la Nit de les Paelles el 14 y la semana taurina del 17 al 24. El programa completo estará disponible en el tablón de anuncios y en la Plaça Major.',
        va: 'Del 9 al 24 d’agost, Sollana celebra les seues festes majors: l’ofrena del dia 9, la processó del Santíssim Crist de la Pietat el 10, la Nit de les Paelles el 14 i la setmana taurina del 17 al 24. El programa complet estarà disponible al tauler d’anuncis i a la Plaça Major.',
      },
      category: 'general',
      pinned: true,
      publishedAt: new Date(now - 4 * DAY_MS),
      archived: false,
    },
    {
      municipalityId,
      // Archivada: sirve para probar el listado del gestor con includeArchived.
      title: { es: 'Campaña de vacunación de la gripe (finalizada)' },
      body: {
        es: 'La campaña de vacunación de la gripe del pasado invierno ya ha finalizado. Gracias a todos los vecinos que participaron.',
      },
      category: 'sanitaria',
      pinned: false,
      publishedAt: new Date(now - 200 * DAY_MS),
      archived: true,
    },
  ];

  await prisma.news.createMany({ data: items });
}

async function seedEvents(municipalityId: string): Promise<void> {
  if ((await prisma.event.count({ where: { municipalityId } })) > 0) return;

  // Centro del pueblo, no geocodificación exacta del edificio — ver
  // cabecera del fichero.
  const lat = 39.2779662;
  const lng = -0.3830231;

  const items: Prisma.EventCreateManyInput[] = [
    {
      municipalityId,
      title: {
        es: 'Mercado municipal semanal',
        va: 'Mercat municipal setmanal',
      },
      description: {
        es: 'Mercado ambulante en la Plaça Major con puestos de alimentación, textil y menaje.',
        va: 'Mercat ambulant a la Plaça Major amb parades d’alimentació, tèxtil i parament.',
      },
      startAt: new Date(now + 2 * DAY_MS),
      endAt: new Date(now + 2 * DAY_MS + 5 * 3_600_000),
      locationName: 'Plaça Major',
      lat,
      lng,
      category: 'mercado',
    },
    {
      municipalityId,
      title: {
        es: 'Taller de memoria para personas mayores',
        va: 'Taller de memòria per a persones majors',
      },
      description: {
        es: 'Sesión gratuita en el centro social. Plazas limitadas, hay que inscribirse en las oficinas municipales.',
        va: 'Sessió gratuïta al centre social. Places limitades, cal inscriure’s a les oficines municipals.',
      },
      startAt: new Date(now + 9 * DAY_MS),
      endAt: null,
      locationName: 'Centre social',
      lat: null,
      lng: null,
      category: 'social',
    },
    {
      municipalityId,
      title: {
        es: 'Curso intensivo de valenciano C1-C2',
        va: 'Curs intensiu de valencià C1-C2',
      },
      description: {
        es: 'Curso de preparación para los certificados C1 y C2 de la Junta Qualificadora, impartido en el Centre Cultural de Sollana. Plazas limitadas por inscripción previa.',
        va: 'Curs de preparació per als certificats C1 i C2 de la Junta Qualificadora, impartit al Centre Cultural de Sollana. Places limitades per inscripció prèvia.',
      },
      startAt: new Date(now + 20 * DAY_MS),
      endAt: null,
      locationName: 'Centre Cultural de Sollana',
      lat: null,
      lng: null,
      category: 'formacion',
    },
    {
      municipalityId,
      title: {
        es: 'Festividad de Santa María Magdalena (patrona)',
        va: 'Festivitat de Santa Maria Magdalena (patrona)',
      },
      description: {
        es: 'Celebración en honor a la patrona de Sollana, con misa y actos festivos. Da comienzo al largo periodo de fiestas locales del municipio.',
        va: 'Celebració en honor a la patrona de Sollana, amb missa i actes festius. Dona inici al llarg període de festes locals del municipi.',
      },
      startAt: new Date(Date.UTC(2027, 6, 22, 19, 0, 0)),
      endAt: new Date(Date.UTC(2027, 6, 22, 22, 0, 0)),
      locationName: 'Iglesia de la Magdalena',
      lat,
      lng,
      category: 'fiestas',
    },
    {
      municipalityId,
      title: {
        es: 'Festa major del Santíssim Crist de la Pietat',
        va: 'Festa major del Santíssim Crist de la Pietat',
      },
      description: {
        es: 'Día grande de las fiestas patronales: la imagen del Santíssim Crist de la Pietat es trasladada en procesión nocturna desde la iglesia de la Magdalena hasta la del Raval, donde pasa la noche.',
        va: 'Dia gran de les festes patronals: la imatge del Santíssim Crist de la Pietat és traslladada en processó nocturna des de l’església de la Magdalena fins a la del Raval, on passa la nit.',
      },
      startAt: new Date(Date.UTC(2027, 7, 10, 20, 0, 0)),
      endAt: new Date(Date.UTC(2027, 7, 10, 23, 30, 0)),
      locationName: 'Plaça Major',
      lat,
      lng,
      category: 'fiestas',
    },
    {
      municipalityId,
      title: { es: 'Nit de les Paelles', va: 'Nit de les Paelles' },
      description: {
        es: 'El Ayuntamiento sufraga los condimentos y delimita el casco antiguo para que, a partir de las 21:00, los vecinos cocinen y compartan sus paellas en la calle.',
        va: 'L’Ajuntament sufraga els condiments i delimita el casc antic perquè, a partir de les 21:00, els veïns cuinen i compartisquen les seues paelles al carrer.',
      },
      startAt: new Date(Date.UTC(2027, 7, 14, 21, 0, 0)),
      endAt: new Date(Date.UTC(2027, 7, 15, 1, 0, 0)),
      locationName: 'Casc antic',
      lat,
      lng,
      category: 'fiestas',
    },
    {
      municipalityId,
      title: {
        es: 'Semana taurina de las fiestas patronales',
        va: 'Setmana taurina de les festes patronals',
      },
      description: {
        es: 'Del 17 al 24 de agosto se instala una plaza de toros de madera en la Plaça Major, con sueltas de vaquillas y toros embolados.',
        va: 'Del 17 al 24 d’agost s’instal·la una plaça de bous de fusta a la Plaça Major, amb anellades de vaquetes i bous embolats.',
      },
      startAt: new Date(Date.UTC(2027, 7, 17, 18, 0, 0)),
      endAt: new Date(Date.UTC(2027, 7, 24, 23, 0, 0)),
      locationName: 'Plaça Major',
      lat,
      lng,
      category: 'fiestas',
    },
    {
      municipalityId,
      title: { es: 'Falles de Sollana', va: 'Falles de Sollana' },
      description: {
        es: 'Plantà, mascletades y cremà de las fallas del municipio, del 15 al 19 de marzo.',
        va: 'Plantà, mascletades i cremà de les falles del municipi, del 15 al 19 de març.',
      },
      startAt: new Date(Date.UTC(2027, 2, 15, 0, 0, 0)),
      endAt: new Date(Date.UTC(2027, 2, 19, 23, 59, 0)),
      locationName: 'Plaça Major i carrers del municipi',
      lat,
      lng,
      category: 'fiestas',
    },
    {
      municipalityId,
      // Ya celebrado: sirve para probar el filtro includePast del gestor.
      title: {
        es: 'Tallers sobre criança positiva (finalizado)',
        va: 'Tallers sobre criança positiva (finalitzat)',
      },
      description: {
        es: 'Talleres gratuitos para familias celebrados en el Centre Cultural de Sollana.',
        va: 'Tallers gratuïts per a famílies celebrats al Centre Cultural de Sollana.',
      },
      startAt: new Date(now - 30 * DAY_MS),
      endAt: new Date(now - 30 * DAY_MS + 2 * 3_600_000),
      locationName: 'Centre Cultural de Sollana',
      lat: null,
      lng: null,
      category: 'social',
    },
    {
      municipalityId,
      // Ya celebrado: sirve para probar el filtro includePast del gestor.
      title: { es: 'Charla sobre el Parc Natural de l’Albufera' },
      description: {
        es: 'Charla divulgativa sobre el entorno natural del municipio y las aves de la Albufera.',
      },
      startAt: new Date(now - 14 * DAY_MS),
      endAt: new Date(now - 14 * DAY_MS + 2 * 3_600_000),
      locationName: 'Casa de cultura',
      lat: null,
      lng: null,
      category: 'cultural',
    },
  ];

  await prisma.event.createMany({ data: items });
}

async function seedAlert(
  municipalityId: string,
  managerId: string,
): Promise<void> {
  if ((await prisma.alert.count({ where: { municipalityId } })) > 0) return;

  // Alerta MANUAL amarilla: lleva created_by obligatoriamente.
  await prisma.alert.create({
    data: {
      municipalityId,
      source: 'MANUAL',
      severity: 'AMARILLO',
      phenomenonType: 'METEOROLOGICO',
      phenomenon: 'Lluvias',
      body: {
        es: 'Se prevén lluvias intensas durante la tarde. Evita desplazamientos innecesarios por los caminos rurales.',
        va: 'Es preveuen pluges intenses durant la vesprada. Evita desplaçaments innecessaris pels camins rurals.',
      },
      startAt: new Date(now - 3_600_000),
      endAt: new Date(now + 12 * 3_600_000),
      aemetId: null,
      createdBy: managerId,
    },
  });

  // Alerta de origen AEMET, ya cerrada: demuestra el histórico de avisos
  // automáticos (createdBy null, aemetId presente) junto a las manuales.
  await prisma.alert.create({
    data: {
      municipalityId,
      source: 'AEMET',
      severity: 'NARANJA',
      phenomenonType: 'METEOROLOGICO',
      phenomenon: 'Tormentas y lluvias de carácter localmente fuerte',
      body: {
        es: 'Aviso naranja de AEMET por tormentas y lluvias que pueden acumular más de 40 mm en una hora en la zona del Litoral sur de Valencia.',
        va: 'Avís naranja d’AEMET per tempestes i pluges que poden acumular més de 40 mm en una hora a la zona del Litoral sud de València.',
      },
      startAt: new Date(now - 5 * DAY_MS),
      endAt: new Date(now - 4 * DAY_MS),
      aemetId: 'AEMET-774604-20261030-01',
      createdBy: null,
    },
  });

  // Alerta de incendio/evacuación para la demo comercial: Sollana en sí no
  // tiene riesgo real de incendio forestal (marjal y arrozales, Ribera
  // Baixa), pero el objetivo de negocio es enseñar en cualquier demo que la
  // app ya soporta este tipo de aviso con la máxima prioridad — pensado
  // para vender a un municipio con ese riesgo real. Sin endAt: se mantiene
  // vigente y el banner de Inicio la recoge de inmediato al abrir la app.
  await prisma.alert.create({
    data: {
      municipalityId,
      source: 'MANUAL',
      severity: 'ROJO',
      phenomenonType: 'INCENDIO',
      phenomenon: 'Incendio forestal — evacuación preventiva de la zona norte',
      body: {
        es: 'Incendio forestal activo cerca del término municipal. Protección Civil ha ordenado la evacuación preventiva de la zona norte. Sigue las indicaciones de los equipos de emergencia y evita la zona.',
        va: "Incendi forestal actiu prop del terme municipal. Protecció Civil ha ordenat l'evacuació preventiva de la zona nord. Segueix les indicacions dels equips d'emergència i evita la zona.",
      },
      startAt: new Date(now - 900_000),
      endAt: null,
      aemetId: null,
      createdBy: managerId,
    },
  });
}

async function seedSurveys(municipalityId: string): Promise<void> {
  if ((await prisma.survey.count({ where: { municipalityId } })) > 0) return;

  // Encuesta ABIERTA, sin resultados visibles: el caso principal.
  await prisma.survey.create({
    data: {
      municipalityId,
      question: {
        es: '¿Qué prefieres que se instale en el parque municipal?',
        va: 'Què prefereixes que s’instal·le al parc municipal?',
      },
      closesAt: new Date(now + 20 * DAY_MS),
      // Oculto mientras esté abierta: enseñar el recuento en vivo condiciona
      // el voto. Al cerrar se muestra igualmente.
      resultsVisible: false,
      options: {
        create: [
          {
            label: {
              es: 'Zona de juegos infantiles',
              va: 'Zona de jocs infantils',
            },
            position: 0,
          },
          {
            label: {
              es: 'Aparatos de gimnasia para mayores',
              va: 'Aparells de gimnàstica per a majors',
            },
            position: 1,
          },
          {
            label: { es: 'Más sombra y bancos', va: 'Més ombra i bancs' },
            position: 2,
          },
        ],
      },
    },
  });

  // Encuesta CERRADA con votos y resultados visibles: demuestra el recuento
  // final y la etiqueta "no vinculante" en un caso ya resuelto.
  const closedSurvey = await prisma.survey.create({
    data: {
      municipalityId,
      question: {
        es: '¿Qué actividad cultural prefieres para el Centre Cultural este trimestre?',
        va: 'Quina activitat cultural prefereixes per al Centre Cultural este trimestre?',
      },
      closesAt: new Date(now - 2 * DAY_MS),
      resultsVisible: true,
      options: {
        create: [
          {
            label: { es: 'Taller de teatro', va: 'Taller de teatre' },
            position: 0,
          },
          { label: { es: 'Cinefórum', va: 'Cinefòrum' }, position: 1 },
          {
            label: {
              es: 'Concierto de música tradicional',
              va: 'Concert de música tradicional',
            },
            position: 2,
          },
        ],
      },
    },
    include: { options: true },
  });

  const votesPerOption = [7, 4, 9];
  const votes: Prisma.SurveyVoteCreateManyInput[] = [];
  closedSurvey.options.forEach((option, index) => {
    for (let i = 0; i < votesPerOption[index]; i += 1) {
      votes.push({
        surveyId: closedSurvey.id,
        optionId: option.id,
        deviceId: randomUUID(),
        votedAt: new Date(now - (3 + i) * DAY_MS),
      });
    }
  });

  await prisma.surveyVote.createMany({ data: votes });
}

async function seedForm(municipalityId: string): Promise<void> {
  if ((await prisma.form.count({ where: { municipalityId } })) > 0) return;

  // El caso de uso del PRD: el censo de paellas que el gestor exporta a CSV.
  // Deadline fijado antes de la Nit de les Paelles real (14 de agosto).
  const form = await prisma.form.create({
    data: {
      municipalityId,
      title: {
        es: 'Inscripción a la Nit de les Paelles',
        va: 'Inscripció a la Nit de les Paelles',
      },
      description: {
        es: 'Rellena este formulario para apuntar a tu cuadrilla a la Nit de les Paelles del 14 de agosto. Una inscripción por dispositivo.',
        va: 'Ompli aquest formulari per a apuntar la teua colla a la Nit de les Paelles del 14 d’agost. Una inscripció per dispositiu.',
      },
      deadline: new Date(Date.UTC(2027, 7, 10, 23, 59, 0)),
      fields: {
        create: [
          {
            key: 'nombre_cuadrilla',
            label: { es: 'Nombre de la cuadrilla', va: 'Nom de la colla' },
            type: 'TEXT',
            required: true,
            options: Prisma.DbNull,
            position: 0,
          },
          {
            key: 'numero_comensales',
            label: { es: 'Número de comensales', va: 'Nombre de comensals' },
            type: 'NUMBER',
            required: true,
            options: Prisma.DbNull,
            position: 1,
          },
          {
            key: 'turno',
            label: { es: 'Turno preferido', va: 'Torn preferit' },
            type: 'SELECT',
            required: false,
            options: ['mañana', 'tarde'],
            position: 2,
          },
          {
            key: 'necesita_toma_electrica',
            label: {
              es: '¿Necesitas toma eléctrica?',
              va: 'Necessites presa elèctrica?',
            },
            type: 'BOOLEAN',
            required: false,
            options: Prisma.DbNull,
            position: 3,
          },
        ],
      },
    },
    include: { fields: true },
  });

  const fieldByKey = new Map(form.fields.map((field) => [field.key, field]));

  // Envíos de ejemplo: demuestran la exportación a CSV con datos ya cargados,
  // sin tener que rellenar el formulario en directo delante del alcalde.
  const submissions: Array<Record<string, string>> = [
    {
      nombre_cuadrilla: 'Colla del Carrer Rei Jaume I',
      numero_comensales: '18',
      turno: 'tarde',
      necesita_toma_electrica: 'true',
    },
    {
      nombre_cuadrilla: 'Colla Amics del Raval',
      numero_comensales: '12',
      turno: 'mañana',
      necesita_toma_electrica: 'false',
    },
    {
      nombre_cuadrilla: 'Colla Jove Sant Ramon',
      numero_comensales: '24',
      turno: 'tarde',
      necesita_toma_electrica: 'true',
    },
  ];

  for (const [index, answers] of submissions.entries()) {
    await prisma.formSubmission.create({
      data: {
        formId: form.id,
        deviceId: randomUUID(),
        submittedAt: new Date(now - (10 - index) * DAY_MS),
        answers: {
          create: Object.entries(answers).map(([key, value]) => ({
            fieldId: fieldByKey.get(key)!.id,
            value,
          })),
        },
      },
    });
  }
}

async function seedDutyPharmacies(municipalityId: string): Promise<void> {
  if ((await prisma.dutyPharmacy.count({ where: { municipalityId } })) > 0) {
    return;
  }

  // Carga MANUAL por diseño: no hay API oficial abierta en la Comunidad
  // Valenciana y no se hace scraping de terceros para un dato sanitario. La
  // página de farmacias de sollana.es carga el listado por JavaScript y no
  // se ha podido leer para verificar nombres reales — ver cabecera del
  // fichero. TODO(demo): sustituir por el calendario real del Colegio de
  // Farmacéuticos de Valencia antes de abrir la app a vecinos reales.
  const today = new Date();
  const startOfDay = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );

  const rows: Prisma.DutyPharmacyCreateManyInput[] = Array.from(
    { length: 7 },
    (_, offset) => ({
      municipalityId,
      date: new Date(startOfDay + offset * DAY_MS),
      pharmacyName:
        offset % 2 === 0 ? 'Farmàcia Avinguda Constitució' : 'Farmàcia Plaça',
      address:
        offset % 2 === 0 ? 'Avinguda de la Constitució, 12' : 'Plaça Major, 3',
      phone: offset % 2 === 0 ? '961 000 001' : '961 000 002',
      schedule: '09:00 - 22:00',
    }),
  );

  await prisma.dutyPharmacy.createMany({ data: rows });
}

async function seedBusinesses(municipalityId: string): Promise<void> {
  if ((await prisma.business.count({ where: { municipalityId } })) > 0) {
    return;
  }

  // TODO(demo): salvo la Cooperativa Agrícola (entidad real, ver economía en
  // la cabecera del fichero), el resto son comercios plausibles pero NO
  // verificados contra un directorio real — sustituir antes de la demo al
  // alcalde, igual que el resto de contenido marcado como pendiente.
  const rows: Prisma.BusinessCreateManyInput[] = [
    {
      municipalityId,
      name: 'Cooperativa Agrícola de Sollana',
      category: 'agricultura',
      description: {
        es: 'Cooperativa agrícola del municipio, dedicada al comercio de semillas, plantas y animales pequeños, en una zona de regadío de arroz, naranjos y maíz con agua del Júcar.',
        va: 'Cooperativa agrícola del municipi, dedicada al comerç de llavors, plantes i animals petits, en una zona de regadiu d’arròs, taronges i blat de moro amb aigua del Xúquer.',
      },
      // Sin dirección ni teléfono: entidad real pero sin datos de contacto
      // verificados, mejor no inventarlos.
      address: null,
      phone: null,
      email: null,
      website: null,
      schedule: null,
      active: true,
    },
    {
      municipalityId,
      name: 'Bar Casa Pepe',
      category: 'bar',
      description: {
        es: 'Bar de toda la vida en el centro del pueblo, tapas y menú diario.',
        va: 'Bar de tota la vida al centre del poble, tapes i menú diari.',
      },
      address: 'Carrer Francesc de Vinatea, 8',
      phone: '961 000 010',
      email: null,
      website: null,
      schedule: '08:00 - 23:00',
      active: true,
    },
    {
      municipalityId,
      name: 'Panadería Forn de la Plaça',
      category: 'alimentacion',
      description: Prisma.DbNull,
      address: 'Plaça Major, 5',
      phone: null,
      email: null,
      website: null,
      schedule: '07:00 - 14:00',
      active: true,
    },
    {
      municipalityId,
      name: 'Perruqueria Marisa',
      category: 'peluqueria',
      description: {
        es: 'Peluquería unisex, cita previa por teléfono o WhatsApp.',
      },
      address: 'Carrer Joanot Martorell, 22',
      phone: '961 000 011',
      email: 'info@perruqueriamarisa.example',
      website: 'https://perruqueriamarisa.example',
      schedule: 'L-V 9:00-13:00 y 16:00-20:00',
      active: true,
    },
    {
      municipalityId,
      name: 'Taller Mecànic Ribera',
      category: 'taller',
      description: Prisma.DbNull,
      address: 'Polígon Industrial, nau 4',
      phone: '961 000 012',
      email: null,
      website: null,
      schedule: null,
      active: true,
    },
    {
      municipalityId,
      name: 'Ferreteria Sollana (cerrada)',
      category: 'servicios',
      description: Prisma.DbNull,
      address: null,
      phone: null,
      email: null,
      website: null,
      schedule: null,
      // Ejemplo de comercio despublicado: sirve para probar el filtro
      // "incluir desactivados" del backoffice y que no aparezca en la app.
      active: false,
    },
  ];

  await prisma.business.createMany({ data: rows });
}

// TODO(demo): nombres de instalación plausibles, no un directorio real de
// instalaciones municipales de Sollana — la web oficial confirma que existe
// área de "Esports i Joventut" pero no publica un listado con nombres. Sigue
// el aviso "SIGUE SIN VERIFICAR" de la cabecera del fichero.
async function seedFacilities(municipalityId: string): Promise<void> {
  if ((await prisma.facility.count({ where: { municipalityId } })) > 0) {
    return;
  }

  const weekdayHours = { open: '09:00', close: '22:00' };
  const weekendHours = { open: '09:00', close: '14:00' };
  const fullWeek = {
    mon: weekdayHours,
    tue: weekdayHours,
    wed: weekdayHours,
    thu: weekdayHours,
    fri: weekdayHours,
    sat: weekendHours,
    sun: null,
  };

  const rows: Prisma.FacilityCreateManyInput[] = [
    {
      municipalityId,
      name: { es: 'Pista de pádel municipal', va: 'Pista de pàdel municipal' },
      description: {
        es: 'Pista cubierta junto al polideportivo.',
        va: 'Pista coberta al costat del poliesportiu.',
      },
      category: 'Pádel',
      imageUrl: null,
      slotDurationMinutes: 60,
      openingHours: fullWeek,
      feeNote: Prisma.DbNull,
      maxAdvanceBookingDays: 14,
      active: true,
    },
    {
      municipalityId,
      name: { es: 'Pista de tenis municipal', va: 'Pista de tennis municipal' },
      description: Prisma.DbNull,
      category: 'Tenis',
      imageUrl: null,
      slotDurationMinutes: 60,
      openingHours: fullWeek,
      feeNote: Prisma.DbNull,
      maxAdvanceBookingDays: 14,
      active: true,
    },
    {
      municipalityId,
      name: {
        es: 'Pabellón Polideportivo Municipal',
        va: 'Pavelló Poliesportiu Municipal',
      },
      description: {
        es: 'Pista polideportiva cubierta para fútbol sala, baloncesto y voleibol, con graderío.',
        va: 'Pista poliesportiva coberta per a futbol sala, bàsquet i voleibol, amb graderia.',
      },
      category: 'Polideportivo',
      imageUrl: null,
      slotDurationMinutes: 60,
      openingHours: fullWeek,
      feeNote: Prisma.DbNull,
      maxAdvanceBookingDays: 14,
      active: true,
    },
    {
      municipalityId,
      name: {
        es: 'Zona de barbacoa municipal',
        va: 'Zona de barbacoa municipal',
      },
      description: {
        es: 'Zona de barbacoa con mesas, en el área recreativa del río.',
        va: 'Zona de barbacoa amb taules, a l’àrea recreativa del riu.',
      },
      category: 'Barbacoa',
      imageUrl: null,
      slotDurationMinutes: 180,
      openingHours: {
        mon: null,
        tue: null,
        wed: null,
        thu: null,
        fri: weekdayHours,
        sat: { open: '09:00', close: '23:00' },
        sun: { open: '09:00', close: '23:00' },
      },
      feeNote: {
        es: '3€/hora, se abona en el ayuntamiento antes de la reserva.',
        va: '3€/hora, s’abona a l’ajuntament abans de la reserva.',
      },
      maxAdvanceBookingDays: 30,
      active: true,
    },
  ];

  await prisma.facility.createMany({ data: rows });
}

async function seedIncidents(
  municipalityId: string,
  managerId: string,
): Promise<void> {
  if ((await prisma.incident.count({ where: { municipalityId } })) > 0) {
    return;
  }

  const lat = 39.2779662;
  const lng = -0.3830231;

  // RECIBIDO, sin tocar todavía.
  await prisma.incident.create({
    data: {
      municipalityId,
      deviceId: randomUUID(),
      category: 'alumbrado',
      description:
        'Farola fundida en la Avinguda de la Constitució, a la altura del número 20. Lleva así más de una semana.',
      photoUrl: null,
      photoPurgeAt: null,
      lat: lat + 0.001,
      lng: lng + 0.001,
      status: 'RECIBIDO',
      statusHistory: {
        create: [
          {
            status: 'RECIBIDO',
            note: null,
            changedAt: new Date(now - 2 * DAY_MS),
            changedBy: managerId,
          },
        ],
      },
    },
  });

  // EN_CURSO: ya atendida, con nota del gestor.
  await prisma.incident.create({
    data: {
      municipalityId,
      deviceId: randomUUID(),
      category: 'viario',
      description:
        'Bache grande en el Carrer Rei Jaume I que dificulta el paso de carritos de bebé y sillas de ruedas por la acera.',
      photoUrl: null,
      photoPurgeAt: null,
      lat: lat - 0.0015,
      lng: lng + 0.0008,
      status: 'EN_CURSO',
      statusHistory: {
        create: [
          {
            status: 'RECIBIDO',
            note: null,
            changedAt: new Date(now - 6 * DAY_MS),
            changedBy: managerId,
          },
          {
            status: 'EN_CURSO',
            note: 'Programado el bacheo para la próxima semana junto con el resto de incidencias de la zona.',
            changedAt: new Date(now - 2 * DAY_MS),
            changedBy: managerId,
          },
        ],
      },
    },
  });

  // RESUELTA: ciclo completo, útil para probar el historial completo.
  const resolvedPurgeAt = new Date(now - 30 * DAY_MS + 365 * DAY_MS);
  await prisma.incident.create({
    data: {
      municipalityId,
      deviceId: randomUUID(),
      category: 'arbolado',
      description:
        'Rama baja en la Plaça Joan Fuster que golpea a los peatones más altos al pasar por la acera.',
      photoUrl: null,
      photoPurgeAt: resolvedPurgeAt,
      lat: lat + 0.0006,
      lng: lng - 0.0012,
      status: 'RESUELTA',
      createdAt: new Date(now - 30 * DAY_MS),
      statusHistory: {
        create: [
          {
            status: 'RECIBIDO',
            note: null,
            changedAt: new Date(now - 30 * DAY_MS),
            changedBy: managerId,
          },
          {
            status: 'EN_CURSO',
            note: 'Brigada municipal avisada para la poda.',
            changedAt: new Date(now - 27 * DAY_MS),
            changedBy: managerId,
          },
          {
            status: 'RESUELTA',
            note: 'Rama podada. Incidencia cerrada.',
            changedAt: new Date(now - 25 * DAY_MS),
            changedBy: managerId,
          },
        ],
      },
    },
  });

  // RECIBIDO, segunda sin tocar: para que la bandeja no muestre un único
  // estado en la demo.
  await prisma.incident.create({
    data: {
      municipalityId,
      deviceId: randomUUID(),
      category: 'limpieza',
      description:
        'Acumulación de bolsas de basura fuera del contenedor en el Carrer Joanot Martorell, posiblemente por desbordamiento.',
      photoUrl: null,
      photoPurgeAt: null,
      lat: lat - 0.0008,
      lng: lng - 0.0005,
      status: 'RECIBIDO',
      statusHistory: {
        create: [
          {
            status: 'RECIBIDO',
            note: null,
            changedAt: new Date(now - 6 * 3_600_000),
            changedBy: managerId,
          },
        ],
      },
    },
  });
}

async function seedReservations(
  municipalityId: string,
  managerId: string,
): Promise<void> {
  if ((await prisma.reservation.count({ where: { municipalityId } })) > 0) {
    return;
  }

  const padel = await prisma.facility.findFirst({
    where: { municipalityId, category: 'Pádel' },
  });
  const tenis = await prisma.facility.findFirst({
    where: { municipalityId, category: 'Tenis' },
  });
  const barbacoa = await prisma.facility.findFirst({
    where: { municipalityId, category: 'Barbacoa' },
  });

  // Reservas de ejemplo deliberadamente alejadas de "mañana": el hueco del
  // día de la demo se deja libre a propósito para reservar en directo
  // delante del alcalde.
  if (padel) {
    await prisma.reservation.create({
      data: {
        facilityId: padel.id,
        municipalityId,
        deviceId: randomUUID(),
        slotStart: new Date(now - 3 * DAY_MS + 18 * 3_600_000),
        slotEnd: new Date(now - 3 * DAY_MS + 19 * 3_600_000),
      },
    });
  }

  if (tenis) {
    await prisma.reservation.create({
      data: {
        facilityId: tenis.id,
        municipalityId,
        deviceId: randomUUID(),
        slotStart: new Date(now + 6 * DAY_MS + 10 * 3_600_000),
        slotEnd: new Date(now + 6 * DAY_MS + 11 * 3_600_000),
      },
    });
  }

  // Cancelación de ejemplo: demuestra el flujo de cancelación con nota del
  // gestor en el backoffice (la fila original ya no existe, solo el rastro).
  if (barbacoa) {
    await prisma.reservationCancellation.create({
      data: {
        facilityId: barbacoa.id,
        municipalityId,
        deviceId: randomUUID(),
        slotStart: new Date(now + 4 * DAY_MS + 9 * 3_600_000),
        slotEnd: new Date(now + 4 * DAY_MS + 12 * 3_600_000),
        cancelledBy: managerId,
        cancelNote:
          'Zona cedida para el montaje de las fiestas, se avisa y reembolsa a la vecina que había reservado.',
        cancelledAt: new Date(now - DAY_MS),
      },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
