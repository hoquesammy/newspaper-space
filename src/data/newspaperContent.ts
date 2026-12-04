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
  frontCoverHeadline: 'PARIGI 1900',
  frontCoverSubhead: 'ESPOSIZIONE UNIVERSALE · LA BELLE ÉPOQUE IN MOSTRA',
  frontCoverDeck:
    'Corrispondenze speciali dalla Senna, il trionfo della luce elettrica e il colloquio esclusivo con Alphonse Mucha',
  sections: [
    {
      id: 'esposizione-universale-1900',
      order: 1,
      page: 'left',
      kicker: 'SEZIONE 01 · IN ATTESA DI CONTENUTO',
      headline: "L'ESPOSIZIONE UNIVERSALE INAUGURA IL NUOVO SECOLO",
      byline: 'Dal nostro inviato speciale · Parigi',
      lead: "Con oltre cinquanta milioni di visitatori attesi lungo la Senna, l'Esposizione Universale del 1900 celebra l'incontro tra scienza, architettura e arti decorative.",
      paragraphs: [
        "Dal Palazzo dell'Elettricità al monumentale Pont Alexandre III, ogni padiglione racconta la fiducia in un futuro di progresso e armonia tra le nazioni europee.",
        'Questa prima sezione è predisposta come testo dimostrativo italiano: verrà sostituita con il contenuto definitivo della prima parte della presentazione.',
      ],
      pullQuote: '«Il nuovo secolo si apre sotto il segno della luce e dell’ingegno umano.»',
      caption: 'Illustrazione dimostrativa — Padiglioni e luci lungo i boulevard del 1900.',
      illustrationType: 'crowd-celebration',
      rect: { u: 0.04, v: 0.23, w: 0.92, h: 0.35 },
      dotAnchor: { u: 0.93, v: 0.26 },
    },
    {
      id: 'belle-epoque-boulevard',
      order: 2,
      page: 'left',
      kicker: 'SEZIONE 02 · IN ATTESA DI CONTENUTO',
      headline: 'LA BELLE ÉPOQUE: LUCE ELETTRICA E VITA NEI BOULEVARD',
      byline: 'Cronaca culturale · Redazione Esteri',
      lead: 'I grandi viali parigini si trasformano in un teatro quotidiano di caffè letterari, teatri affollati e nuove invenzioni che cambiano il ritmo delle città.',
      paragraphs: [
        'La metropolitana appena inaugurata, il cinematografo dei fratelli Lumière e la stampa illustrata avvicinano il pubblico a una stagione di straordinaria vitalità culturale.',
        'Questa seconda sezione è predisposta come testo dimostrativo italiano: verrà aggiornata con il testo definitivo della seconda parte della presentazione.',
      ],
      pullQuote: '«Le strade diventano il salotto luminoso della modernità europea.»',
      caption: 'Illustrazione dimostrativa — Cronologia della modernità di fine Ottocento.',
      illustrationType: 'timeline-strip',
      rect: { u: 0.04, v: 0.61, w: 0.92, h: 0.35 },
      dotAnchor: { u: 0.93, v: 0.64 },
    },
    {
      id: 'manifesto-art-nouveau',
      order: 3,
      page: 'right',
      kicker: 'SEZIONE 03 · IN ATTESA DI CONTENUTO',
      headline: "IL MANIFESTO ILLUSTRATO: L'ARTE SCENDE PER STRADA",
      byline: 'Rubrica d’Arte e Costume',
      lead: "Grazie alla litografia a colori, i muri delle capitali europee si vestono di linee sinuose, motivi floreali e figure eleganti accessibili a ogni passante.",
      paragraphs: [
        "L'Art Nouveau rompe gli schemi accademici dell'Ottocento portando l'estetica negli oggetti di uso quotidiano, dalle vetrine ai teatri, fino ai celebri manifesti pubblicitari.",
        'Questa terza sezione è predisposta come testo dimostrativo italiano: verrà completata non appena arriverà il testo della terza parte.',
      ],
      pullQuote: '«La bellezza esce dalle gallerie per incontrare lo sguardo della folla.»',
      caption: 'Illustrazione dimostrativa — Stampa e fotografia artistica a Parigi.',
      illustrationType: 'press-camera',
      rect: { u: 0.04, v: 0.15, w: 0.92, h: 0.30 },
      dotAnchor: { u: 0.93, v: 0.18 },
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
      caption: 'Immagine dimostrativa — Manifesto in stile Art Nouveau, Parigi 1900.',
      illustrationType: 'art-nouveau-mucha',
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
