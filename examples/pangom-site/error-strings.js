/** Demo copy of the console pages. {path} and {product} are placeholders. */
export const ERROR_STRINGS = Object.freeze({
  de: {
    notFound: {
      kicker: '404 · nicht gefunden', title: 'Hier ist nichts.',
      body: 'Der Pfad {path} führt ins Leere. Vielleicht ein alter Link, ein Tippfehler, oder die Seite ist einfach noch nicht gebaut.',
      bodyProduct: 'Diese Ressource bei {product} ({path}) ist leider nicht mehr vorhanden. Komm gern zurück zum Angebot.',
      ok: 'OK — zur Startseite', okProduct: 'OK — zurück zu {product}', search: 'Bei {product} suchen'
    },
    forbidden: {
      kicker: '403 · Zugriff verweigert', title: 'Das dürfen Sie nicht sehen.',
      body: 'Der Pfad {path} ist für Sie gesperrt. Kein Fehler unsererseits — diese Ressource ist absichtlich nicht öffentlich.',
      bodyProduct: 'Diese Ressource bei {product} ({path}) ist nicht für die Öffentlichkeit bestimmt. Komm gern zurück zum Angebot.',
      ok: 'OK — zur Startseite', okProduct: 'OK — zurück zu {product}',
      escalate: 'Ich will’s trotzdem sehen →', escalateFinal: 'Ich will’s IMMER NOCH sehen →'
    },
    steps: [
      { kicker: 'Stufe 1/5', title: 'Nein.', body: 'Ihre Anfrage wurde weitergeleitet. Die Antwort bleibt dieselbe.' },
      { kicker: 'Stufe 2/5', title: 'Immer noch nein.', body: 'Ihre Beharrlichkeit wurde zur Kenntnis genommen.' },
      { kicker: 'Stufe 3/5', title: 'Eine Akte wurde angelegt.', body: 'Sie ist noch sehr dünn.' },
      { kicker: 'Stufe 4/5', title: 'Die Bodenstation ist wach.', body: 'Begeistert ist dort niemand.' },
      { kicker: 'Stufe 5/5', title: 'Letzte Warnung.', body: 'Die nächste Stufe hat Konsequenzen.' }
    ],
    halt: {
      intro: 'Ihr Bildschirm wurde angehalten, um größeren Schaden zu verhindern.\n\nURSACHE: Sie haben nicht aufgehört zu klicken.',
      stop: '*** STOP: 0x00000403 (ACCESS_STILL_DENIED)',
      dump: 'Das Problem ist keines.',
      footer: 'Zum Zurücksetzen beliebige Taste drücken oder klicken.'
    }
  },
  en: {
    notFound: {
      kicker: '404 · not found', title: 'There’s nothing here.',
      body: 'The path {path} leads nowhere. Maybe an old link, a typo, or the page just isn’t built yet.',
      bodyProduct: 'This resource on {product} ({path}) is unfortunately no longer available. Feel free to head back.',
      ok: 'OK — go to homepage', okProduct: 'OK — back to {product}', search: 'Search {product}'
    },
    forbidden: {
      kicker: '403 · access denied', title: 'You’re not allowed to see this.',
      body: 'The path {path} is locked for you. Not an error on our end — this resource is intentionally not public.',
      bodyProduct: 'This resource on {product} ({path}) is not meant for the public. Feel free to head back.',
      ok: 'OK — go to homepage', okProduct: 'OK — back to {product}',
      escalate: 'I want to see it anyway →', escalateFinal: 'I STILL want to see it →'
    },
    steps: [
      { kicker: 'Level 1/5', title: 'No.', body: 'Your request was forwarded. The answer stays the same.' },
      { kicker: 'Level 2/5', title: 'Still no.', body: 'Your persistence has been noted.' },
      { kicker: 'Level 3/5', title: 'A file has been opened.', body: 'It is still very thin.' },
      { kicker: 'Level 4/5', title: 'Ground control is awake.', body: 'Nobody there is thrilled.' },
      { kicker: 'Level 5/5', title: 'Final warning.', body: 'The next level has consequences.' }
    ],
    halt: {
      intro: 'Your screen has been halted to prevent further damage.\n\nCAUSE: you did not stop clicking.',
      stop: '*** STOP: 0x00000403 (ACCESS_STILL_DENIED)',
      dump: 'The problem is not a problem.',
      footer: 'Press any key or click to reset.'
    }
  }
});
