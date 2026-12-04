import type { NewspaperEdition } from '../types';

export const NEWSPAPER_EDITION: NewspaperEdition = {
  masthead: 'Il Quotidiano',
  subMasthead: 'ANNO XI · EDIZIONE SPECIALE ILLUSTRATA · MILANO — PARIGI',
  editionLine: 'ANNO XI · N. 142 · EDIZIONE SPECIALE',
  dateLine: 'SABATO, 14 LUGLIO 1900',
  priceBox: 'CENT. 10',
  bannerHeadline: 'ESPOSIZIONE UNIVERSALE 1900: IL TRIONFO DEL NUOVO SECOLO',
  bannerSubhead:
    'Tra padiglioni illuminati a giorno, progresso industriale e arte nuova, Parigi apre le porte al Novecento sotto gli occhi di tutta Europa',
  frontCoverHeadline: 'SCANDALO',
  frontCoverSubhead: 'ESPOSIZIONE UNIVERSALE · LA BELLE ÉPOQUE IN MOSTRA',
  frontCoverDeck:
    'Corrispondenze speciali dalla Senna, il trionfo della luce elettrica e il colloquio esclusivo con Alphonse Mucha',
  frontCoverImageUrl: '/images/front-page/madame-x.jpg',
  frontCoverCaptionTitle: 'Ritratto di Madame X (Madame X), John Singer Sargent (1884).',
  frontCoverCaptionNote:
    '(Maison Félix la casa di alta moda parigina guidata dallo stilista Émile Martin Poussineau.)',
  sections: [
    {
      id: 'metropoli-nuovo-secolo',
      order: 1,
      page: 'left',
      kicker: 'CORRIERE PARIGINO — ANNO 1900',
      headline: 'LA METROPOLI DEL NUOVO SECOLO: PARIGI RINNOVA LO SPAZIO E IL TEMPO',
      byline: 'Dal nostro inviato',
      lead: 'Dai viali alberati al metrò sotterraneo: il nuovo volto della Città Luce. A Parigi, in questo memorabile 1900, non ci si limita a costruire: si muta profondamente il modo stesso in cui la vita viene vissuta.',
      paragraphs: [
        "I Grands Boulevards, ampi viali alberati e monumentali nati dalle grandi opere urbanistiche del secolo scorso tra il centro e il nord della capitale, sono oggi il cuore pulsante della metropoli. Lungo questi corsi s'incrociano folla elegante, carrozze e caffè, osservati con pacata curiosità dal flâneur.",
        "Così, tra nuovi trasporti, bagliori elettrici e strade mai così brulicanti, Parigi non è più soltanto una nobile cornice d'eleganza: è una grande metropoli moderna in cui spazio, tempo e abitudini quotidiane si vanno riorganizzando.",
      ],
      splitParts: [
        {
          images: [
            {
              url: '/images/section-1/01-grands-boulevards.jpg',
              caption: 'I Grands Boulevards',
            },
            {
              url: '/images/section-1/02-galerie-vivienne.jpg',
              caption: 'Galerie Vivienne',
            },
          ],
          blocks: [
            {
              heading: 'Dai viali alberati al metrò sotterraneo: il nuovo volto della Città Luce.',
              text: 'A Parigi, in questo memorabile 1900, non ci si limita a costruire: si muta profondamente il modo stesso in cui la vita viene vissuta.',
            },
            {
              heading: 'Il trionfo dei Grands Boulevards e dei Passages',
              text: "I Grands Boulevards, ampi viali alberati e monumentali nati dalle grandi opere urbanistiche del secolo scorso tra il centro e il nord della capitale, sono oggi il cuore pulsante della metropoli. Lungo questi corsi s’incrociano folla elegante, carrozze e caffè, osservati con pacata curiosità dal flâneur, che passeggia senza fretta cogliendo i segni di una società in pieno mutamento. Accanto agli spazi aperti, i Passages Couverts — tra cui spicca la celebre Galerie Vivienne, con la sua volta in ferro e vetro e i pavimenti a mosaico — offrono un riparo signorile dalla pioggia e dal frastuono del traffico, dove indugiare davanti a vetrine di gran lusso.",
            },
          ],
        },
        {
          images: [
            {
              url: '/images/section-1/03-colonne-morris.jpg',
              caption: 'Colonne Morris',
            },
            {
              url: '/images/section-1/04-trottoir-roulant.jpg',
              caption: 'Trottoir Roulant · 1900',
            },
            {
              url: '/images/section-1/05-metropolitain.jpg',
              caption: 'Il Métropolitain',
            },
          ],
          blocks: [
            {
              heading: 'La conquista della sera',
              text: "Con l’avvento dei lampioni elettrici, perfino la geografia della notte cambia: l’ombra arretra, i viali restano animati ben più a lungo e la città acquista un aspetto singolarmente vivo. Lungo i marciapiedi, le Colonne Morris dipinte di verde trasformano la strada in uno spazio di pronto annuncio, tappezzate di manifesti variopinti che bandiscono gli spettacoli e animano gli svaghi della cittadinanza.",
            },
            {
              heading: 'La rivoluzione del movimento',
              text: "È tuttavia nella rapidità degli spostamenti che la trasformazione urbana si avverte con maggiore forza. Mentre l’Esposizione Universale sbalordisce i visitatori giunti da ogni nazione con il Trottoir Roulant — prodigioso tappeto mobile sopraelevato che trasporta le persone senza fatica come un’immagine dell’avvenire — è il nuovo Métropolitain a ridisegnare davvero la mappa quotidiana di Parigi, accorciando le distanze e collegando i quartieri a un ritmo affatto nuovo.",
            },
          ],
          closingNote:
            "Così, tra nuovi trasporti, bagliori elettrici e strade mai così brulicanti, Parigi non è più soltanto una nobile cornice d’eleganza: è una grande metropoli moderna in cui spazio, tempo e abitudini quotidiane si vanno riorganizzando.",
        },
      ],
      pullQuote: "«Parigi è una grande metropoli moderna in cui spazio, tempo e abitudini quotidiane si vanno riorganizzando.»",
      rect: { u: 0.04, v: 0.23, w: 0.92, h: 0.39 },
      dotAnchor: { u: 0.93, v: 0.26 },
    },
    {
      id: 'chronique-parisienne-1900',
      order: 3,
      page: 'left',
      kicker: 'EDIZIONE SPECIALE — PRIMAVERA 1900  |  PREZZO: 15 CENTESIMI',
      headline: 'LE CHRONIQUE PARISIENNE',
      subtitle: 'Corrispondenze dai salotti, dagli atelier e dai boulevard della capitale',
      lead: 'Dai palcoscenici alle passeggiate al Bois de Boulogne, i couturier trasformano la silhouette femminile in una nuvola di leggerezza.',
      paragraphs: [
        "Sebbene molti associno ancora la moda del nuovo secolo alla rigida linea a \"S\" imposta dal busto, la vera avanguardia parigina abita in Rue de la Paix.",
      ],
      threePartChronicle: {
        parts: [
          {
            title: 'OLTRE IL CORSETTO: LA RIVOLUZIONE DELLA SETA DI PAQUIN E DOUCET',
            deck: 'Dai palcoscenici alle passeggiate al Bois de Boulogne, i couturier trasformano la silhouette femminile in una nuvola di leggerezza.',
            body: 'Sebbene molti associno ancora la moda del nuovo secolo alla rigida linea a "S" imposta dal busto, la vera avanguardia parigina abita in Rue de la Paix. Jeanne Paquin, prima donna a dominare l\'alta moda internazionale, ha liberato gli abiti dalla pesantezza vittoriana combinando chiffon impalpabili, mussole plissettate, tonalità pastello e pizzo irlandese in rilievo, indispensabili per le corse ad Auteuil. Al numero 21, Jacques Doucet — sarto prediletto di dive come Sarah Bernhardt — costruisce invece le sue vesti come quadri impressionisti: sovrappone tulle, organza e merletti di Valenciennes, creando abiti fluttuanti che trasformano le attrici in icone viventi della Belle Époque.',
            images: [
              {
                url: '/images/section-3/01-mode-auteuil.jpg',
                caption: 'Corse ad Auteuil · 1900',
                cropYBias: 0.14,
              },
              {
                url: '/images/section-3/02-paquin-doucet-robe.jpg',
                caption: 'Atelier Paquin & Doucet',
                cropYBias: 0.12,
              },
            ],
          },
          {
            title: "PIETRA CHE SI FA ONDA: DAL CASTEL BÉRANGER A MAXIM'S",
            deck: "L'Art Nouveau abbandona le linee rette, conquistando facciate e locali notturni.",
            body: "Oltre alle celebri pensiline della metropolitana, Hector Guimard rivoluziona l'architettura domestica con il Castel Béranger (XVI arrondissement), premiato come miglior facciata di Parigi: pietra da taglio, mattoni smaltati turchesi e balconi ondulati in ferro battuto rifiutano ogni simmetria classica in favore di curve organiche. La stessa febbre decorativa accende le notti di Rue Royale al ristorante Maxim's, appena rinnovato per l'Esposizione Universale. Qui, immensi specchi in mogano intagliato moltiplicano i riflessi delle vetrate ambrate e delle sinuose modanature a colpo di frusta (coup de fouet), avvolgendo l'ambiente in un movimento continuo.",
            images: [
              {
                url: '/images/section-3/03-castel-beranger.jpg',
                caption: 'Castel Béranger · Hector Guimard',
                cropYBias: 0.62,
              },
            ],
          },
          {
            title: "LA POESIA DEL VETRO E DELLO SMALTO: L'ARTE DI RENÉ LALIQUE",
            deck: 'Addio ai diamanti: trionfano la natura, la luce traslucida e la metamorfosi.',
            body: "«Il valore di un gioiello non risiede nel peso dell'oro, ma nel genio dell'artista». Con questo manifesto René Lalique conquista l'Esposizione Universale e Place Vendôme, trasformando l'alta gioielleria in scultura simbolista. Al posto delle rigide montature di pietre preziose, Lalique utilizza materiali insoliti come il corno scolpito, i vetri opalescenti e gli smalti traslucidi (plique-à-jour), che lasciano filtrare la luce come vetrate gotiche. Nasce così un bestiario onirico e botanico fatto di libellule dalle ali iridate, pavoni, pipistrelli e orchidee appassite.",
            images: [
              {
                url: '/images/section-3/04-lalique-libellula.jpg',
                caption: 'René Lalique · Smalto plique-à-jour',
                fit: 'contain',
              },
            ],
          },
        ],
        rubricaTitle: "RUBRICA MONDANA — APPUNTI DALL'ESPOSIZIONE",
        rubricaItems: [
          {
            label: 'Da non perdere:',
            text: "La visita notturna al Palais de l'Électricité al Campo di Marte, illuminato da oltre cinquemila lampadine multicolori.",
          },
          {
            label: 'Il consiglio del cronista:',
            text: "L'appuntamento per ammirare le ultime creazioni in seta dal vivo è ogni domenica pomeriggio lungo l'Avenue des Acacias.",
          },
        ],
      },
      rect: { u: 0.04, v: 0.64, w: 0.92, h: 0.32 },
      dotAnchor: { u: 0.93, v: 0.67 },
    },
    {
      id: 'cabaret-notti-parigine',
      order: 2,
      page: 'right',
      kicker: 'LE NOTTI DI MONTMARTRE · 1900',
      headline: 'CABARET, ASSENZIO E DANZE PROIBITE: IL VOLTO RIBELLE DELLE NOTTI PARIGINE',
      lead: 'Quando cala la sera, Parigi si trasforma: fra luci soffuse, musica e fumo dei caffè, la notte diviene il palcoscenico d’una nuova libertà, dove l’Eros entra in atto.',
      paragraphs: [
        'È nei cabaret che la capitale rivela la sua indole più audace. Sull’altura di Montmartre, tra ombre, assenzio e note musicali, la libertà trova finalmente la propria ribalta.',
      ],
      horizontalGallery: {
        images: [
          {
            url: '/images/section-2/01-cabaret-notte.jpg',
            caption: 'Notti di Cabaret',
          },
          {
            url: '/images/section-2/02-chat-noir-ombre.jpg',
            caption: 'Le Chat Noir · Ombre',
          },
          {
            url: '/images/section-2/03-cabaret-enfer.jpg',
            caption: "Cabaret de l'Enfer",
          },
          {
            url: '/images/section-2/04-moulin-rouge-cancan.jpg',
            caption: 'Moulin Rouge · Cancan',
          },
        ],
        partOneBlocks: [
          {
            text: "Quando cala la sera, Parigi si trasforma: fra luci soffuse, musica e fumo dei caffè, la notte diviene il palcoscenico d’una nuova libertà, dove l’Eros entra in atto. È nei cabaret che la capitale rivela la sua indole più audace. Sorti come ritrovi di musica, teatro e danza, questi locali sono ormai fucine di ardita sperimentazione artistica, ove la satira s’intreccia all’erotismo e alla provocazione, e all’intrattenimento s’accosta una fiera polemica contro la morale borghese e le convenzioni sociali.",
          },
          {
            text: "Sull’altura di Montmartre, fra chansonniers, spettacoli e vivaci conversazioni, mondi sociali affatto diversi s’incontrano e, per qualche ora, le distanze paiono attenuarsi. Parigi non si appaga più di divertirsi: osa, trasgredisce e inventa; e nei suoi ritrovi notturni, tra ombre, assenzio e note musicali, la libertà trova finalmente la propria ribalta.",
          },
        ],
        partTwoBlocks: [
          {
            heading: 'Dove le ombre diventano arte',
            text: 'Fra poesia, satira e varietà, il cabaret Le Chat Noir si segnala per il singolare teatro delle ombre: sagome ritagliate e animate dalla luce danno vita a suggestive rappresentazioni in cui persino l’oscurità si fa spettacolo.',
          },
          {
            heading: 'L’Inferno in scena',
            text: 'Inaugurato nel 1892 sempre a Montmartre, il Cabaret de l’Enfer muta l’immaginario demoniaco in vera esperienza teatrale. La sua facciata, simile alle fauci spalancate d’un mostro, accoglie gli avventori in un universo di fiamme e suggestioni infernali, mentre camerieri in veste di diavoli e scenografie provocatorie compiono l’opera sotto il motto: «Entrez et soyez damnés!».',
          },
          {
            heading: 'Il Nulla',
            text: 'Tra le attrazioni più eccentriche della Parigi notturna, il Cabaret du Néant fa del macabro il proprio punto di forza. Le sue rappresentazioni scherzano con la morte, la vecchiaia e la caducità dell’esistenza, volgendone le inquietudini in uno spettacolo ironico e sorprendente: perfino il Nulla reclama qui il suo palcoscenico.',
          },
          {
            heading: 'Il rosso della notte parigina',
            text: 'Aperto il 6 ottobre 1889 a Montmartre, il Moulin Rouge s’è imposto rapidamente tra i simboli più celebri della vita notturna della capitale. Fra musica, varietà e le travolgenti esibizioni di cancan, questo locale incarna appieno lo spirito festoso, audace e anticonformista del nostro tempo. E finché le sue pale rosse girano, Parigi non conosce sonno.',
          },
        ],
      },
      rect: { u: 0.04, v: 0.145, w: 0.92, h: 0.315 },
      dotAnchor: { u: 0.93, v: 0.175 },
    },
    {
      id: 'colloquio-alphonse-mucha',
      order: 4,
      page: 'right',
      headline: "L'arte che veste la città: a colloquio con Alphonse Mucha",
      subtitle:
        "Nel cuore dell'Esposizione Universale del 1900, il maestro boemo racconta come i suoi manifesti abbiano trasformato i boulevard parigini in una galleria d'arte a cielo aperto.",
      lead: '',
      paragraphs: [],
      dialogue: [
        {
          question:
            "Maestro Mucha, camminando lungo i boulevard in questi mesi dell'Esposizione Universale, è impossibile non restare incantati dai vostri manifesti. Com'è iniziato questo straordinario successo a Parigi?",
          answer:
            'Tutto è nato quasi per caso, alla fine del 1894, grazie a un incontro che ha cambiato la mia vita: quello con la divina Sarah Bernhardt. Aveva bisogno urgente di un manifesto per il suo spettacolo Gismonda al Théâtre de la Renaissance. Lavorai febbrilmente durante le feste di Natale, abbandonando i canoni tradizionali. Quando il manifesto apparve sui muri di Parigi il primo gennaio, la città sembrò fermarsi: la gente staccava i fogli dai muri per collezionarli! Da quel momento è nato un sodalizio artistico meraviglioso con Sarah, per la quale ho disegnato non solo manifesti, ma anche scene, costumi e gioielli.',
        },
        {
          question:
            "Le vostre figure femminili, avvolte da linee sinuose, fiori e capelli fluenti, sono diventate il simbolo stesso dello stile nuovo, l'Art Nouveau. Qual è la vostra filosofia artistica?",
          answer:
            "Io non amo le etichette, preferisco pensare che l'arte debba portare bellezza nella vita quotidiana di tutti, non restare chiusa nei musei per pochi privilegiati. Nei miei lavori m'ispiro alle forme della natura, alle linee curve dei fiori e alle geometrie bizantine della mia terra d'origine, la Boemia. Quando disegno un manifesto per uno spettacolo teatrale, per i biscotti Lefèvre-Utile o per le cartine da sigarette Job, il mio scopo è elevare un oggetto comune attraverso l'armonia e la grazia.",
        },
        {
          question:
            "Anche quest'anno siete protagonista assoluto all'Esposizione Universale del 1900. A cosa state lavorando in questo momento?",
          answer:
            "È un anno entusiasmante per Parigi. Ho avuto l'onore di decorare il Padiglione della Bosnia-Erzegovina qui all'Esposizione, un lavoro che mi ha permesso di celebrare la storia e le tradizioni dei popoli slavi, a cui sono profondamente legato. Inoltre, ho collaborato con il gioielliere Georges Fouquet per creare gioielli scultorei indossati dalla stessa Bernhardt. Parigi oggi brilla di luce elettrica e di idee nuove: l'arte e l'industria finalmente dialogano per rendere più bello il mondo moderno.",
        },
      ],
      subDescription:
        "Nell'intervista sono inseriti riferimenti precisi all'anno 1900, come l'Esposizione Universale di Parigi (dove Mucha decorò realmente il padiglione della Bosnia-Erzegovina) e la collaborazione con l'orafo Georges Fouquet.",
      caption: 'Alphonse Mucha — Gismonda (Sarah Bernhardt, Parigi 1894).',
      illustrationType: 'art-nouveau-mucha',
      imageUrl: '/images/section-4/gismonda-mucha.jpg',
      rect: { u: 0.04, v: 0.48, w: 0.92, h: 0.48 },
      dotAnchor: { u: 0.93, v: 0.51 },
    },
  ],
  floatingPhrases: [
    'IL QUOTIDIANO · 1900',
    'ESPOSIZIONE UNIVERSALE',
    'PARIGI · BELLE ÉPOQUE',
    "L'ARTE VESTE LA CITTÀ",
    'ALPHONSE MUCHA',
    'ART NOUVEAU · 1900',
    'BOULEVARD PARIGINI',
    'SARAH BERNHARDT · GISMONDA',
    'THÉÂTRE DE LA RENAISSANCE',
    'PADIGLIONE BOSNIA-ERZEGOVINA',
    'GEORGES FOUQUET',
    'LUCE ELETTRICA E IDEE NUOVE',
    'ARMONIA E GRAZIA',
    'GALLERIA A CIELO APERTO',
    'EDIZIONE SPECIALE ILLUSTRATA',
    'STAMPA DEL NOVECENTO',
    'LINEE SINUOSE E FIORI',
    'MILANO · PARIGI · 1900',
    "L'ARTE E L'INDUSTRIA",
    'MANIFESTI LITOGRAFICI',
    'ANNO XI · N. 142',
    'BELLEZZA QUOTIDIANA',
    'GEOMETRIE BIZANTINE',
    'CRONACA DELLA BELLE ÉPOQUE',
  ],
};
