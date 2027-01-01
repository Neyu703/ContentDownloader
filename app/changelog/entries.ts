export interface ChangelogEntry {
  /** Matches app.json's expo.version exactly. */
  version: string;
  /** ISO date (YYYY-MM-DD) of the release. */
  date: string;
  notes: { de: string[]; en: string[] };
}

/** Bundled release notes shown in the changelog modal — newest first. Append one entry per release. */
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: "1.37.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Downloads lassen sich für eine Uhrzeit planen. Einen geplanten Download kannst du sofort starten, verschieben oder abbrechen.",
        "Du kannst Kanälen und Playlists folgen: Neue Videos werden alle sechs Stunden von selbst geladen.",
        "Die Web-Version nutzt am Rechner das ganze Fenster, mit Navigation an der Seite und Downloads in mehreren Spalten.",
        "„In anderem Format laden“ behält Untertitel, Tonspur und die Aufteilung nach Kapiteln.",
        "Direkt nach dem Start abgebrochene Downloads blockieren keinen Platz mehr, sodass die nächsten weiter laden.",
      ],
      en: [
        "Downloads can be planned for a time of day. A planned download can be started now, moved or cancelled.",
        "Follow a channel or playlist: its new videos are downloaded on their own every six hours.",
        "The web version uses the whole window on a computer, with the navigation at the side and downloads in several columns.",
        "Downloading in another format keeps subtitles, audio track and the split into chapters.",
        "Downloads cancelled right after their start no longer block a slot, so the next ones keep loading.",
      ],
    },
  },
  {
    version: "1.36.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Laufende Downloads verbrauchen am Handy weniger Akku: Benachrichtigung und App werden seltener aktualisiert, solange niemand hinschaut.",
      ],
      en: [
        "Running downloads use less battery on the phone: the notification and the app are updated less often while nobody is looking.",
      ],
    },
  },
  {
    version: "1.35.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Aufnahmen von Livestreams bleiben erhalten, wenn Android die App schließt oder der Server neu startet.",
        "Playlists laden in der gewählten Qualität, nicht in der des gerade gezeigten Videos.",
        "Erneut laden übernimmt auch GIF, Kapitel, Tonspur und Untertitel und prüft bei einem Livestream, ob er noch läuft.",
        "Ist nur eine Seite gestört, kommt gleich die Fehlermeldung. Gewartet wird nur noch, wenn wirklich keine Verbindung da ist.",
        "Verschiedene Videos von Facebook und Bandcamp gelten nicht mehr als dasselbe.",
        "Pausierte Downloads behalten im Web ihre Dateien, und abgelaufene werden beim ZIP als abgelaufen angezeigt.",
      ],
      en: [
        "Recordings of live streams are kept when Android closes the app or the server restarts.",
        "Playlists download in the chosen quality, not in that of the video shown.",
        "Downloading again also keeps GIF, chapters, audio track and subtitles, and checks whether a live stream is still running.",
        "If only one site is down, its error shows at once. Downloads wait only while there is really no connection.",
        "Different videos from Facebook and Bandcamp are no longer taken for the same one.",
        "Paused downloads keep their files on the web, and expired ones are shown as expired when making a ZIP.",
      ],
    },
  },
  {
    version: "1.34.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Kürzere Einstellungen: Vorn steht, was du oft änderst. Alles Seltene liegt nach Themen sortiert unter „Erweitert“.",
        "Suche in den Einstellungen: Sie findet jede Einstellung, auch über andere Wörter und mit Tippfehler. Schalter lassen sich direkt im Ergebnis umlegen.",
        "Zurück führt genau dahin, wo du warst.",
      ],
      en: [
        "Shorter settings: what you change often comes first. Everything rare is sorted by topic under “Advanced”.",
        "Search in the settings: it finds every setting, also by other words and with a typo. Switches work right in the results.",
        "Going back leads to exactly where you were.",
      ],
    },
  },
  {
    version: "1.33.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Neue App-Icons: acht Motive mit je vier Variationen, mit Vorschau auf hellem und dunklem Startbildschirm. Sanduhr, Mondnacht, Ernte und Klassisch sind durch ähnliche neue Icons ersetzt.",
      ],
      en: [
        "New app icons: eight motifs with four variations each, previewed on a light and a dark home screen. Hourglass, Moonlit night, Harvest and Classic are replaced by similar new icons.",
      ],
    },
  },
  {
    version: "1.32.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Android: „Nur im WLAN herunterladen“ in den Einstellungen. Downloads warten dann auf WLAN und gehen von selbst weiter. Einzelne lassen sich trotzdem über mobile Daten laden.",
        "Android: Beendete Downloads lassen sich nach 7, 30 oder 90 Tagen automatisch löschen (unter „Speicher“). Ohne dein Zutun bleibt alles wie bisher.",
      ],
      en: [
        "Android: “Download over Wi-Fi only” in the settings. Downloads then wait for Wi-Fi and go on by themselves. Single ones can still use mobile data.",
        "Android: ended downloads can be deleted automatically after 7, 30 or 90 days (under “Storage”). Unless you choose that, everything stays as it was.",
      ],
    },
  },
  {
    version: "1.31.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Logins für mehrere Seiten: Neben YouTube lassen sich auch Instagram, TikTok, X und andere hinterlegen. Jeder Login lässt sich einzeln entfernen.",
      ],
      en: [
        "Logins for several sites: besides YouTube you can store Instagram, TikTok, X and others. Each login can be removed on its own.",
      ],
    },
  },
  {
    version: "1.30.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Breite Fenster und große Tablets: Downloads stehen in zwei Spalten.",
        "Windows: Reaper meldet, wenn ein neues Setup da ist.",
        "Web: Lange Adressen in Fehlermeldungen laufen nicht mehr über den Rand.",
      ],
      en: [
        "Wide windows and large tablets: downloads stand in two columns.",
        "Windows: Reaper says when a new setup is out.",
        "Web: long addresses in error messages no longer run over the edge.",
      ],
    },
  },
  {
    version: "1.29.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Android: Ein Widget für den Startbildschirm öffnet Reaper gleich mit dem kopierten Link.",
        "Statistik: Die Einstellungen zeigen, wie viel du schon geladen hast und von welchen Seiten. Alles bleibt auf deinem Gerät.",
        "Die leere Liste erklärt beim ersten Start die drei Schritte zum ersten Download.",
        "Große Systemschrift: Texte brechen um, statt abgeschnitten zu werden.",
        "Einstellungen: Kurze Werte wie „Aus“ werden neben langen Zeilen nicht mehr gekürzt.",
      ],
      en: [
        "Android: a home screen widget opens Reaper with the copied link already in place.",
        "Statistics: the settings show how much you have downloaded and from which sites. Everything stays on your device.",
        "On the first start, the empty list explains the three steps to the first download.",
        "Large system text: texts wrap instead of being cut off.",
        "Settings: short values such as “Off” are no longer shortened beside long rows.",
      ],
    },
  },
  {
    version: "1.28.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Windows: Ein einziges Setup bringt alles mit, was die Web-Version braucht. Reaper startet per Doppelklick und auf Wunsch zusammen mit Windows.",
        "Web: Downloads überstehen einen Neustart des Servers und laufen danach weiter.",
        "Web: Eine fertige Playlist lässt sich als eine ZIP-Datei speichern.",
        "Web: Ein Lesezeichen schickt die offene Seite an Reaper, und die Web-App lässt sich wie ein Programm installieren.",
        "Web: Die Einstellungen zeigen, ob yt-dlp, ffmpeg und das YouTube-Token da sind.",
      ],
      en: [
        "Windows: a single setup brings everything the web version needs. Reaper starts with a double click and, if you like, together with Windows.",
        "Web: downloads survive a restart of the server and go on afterwards.",
        "Web: a finished playlist can be saved as one ZIP file.",
        "Web: a bookmark sends the open page to Reaper, and the web app can be installed like a program.",
        "Web: the settings show whether yt-dlp, ffmpeg and the YouTube token are there.",
      ],
    },
  },
  {
    version: "1.27.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Livestreams aufnehmen: Reaper nimmt ab dem Start auf, bis du die Aufnahme beendest oder der Stream endet. Bricht er ab, bleibt das Aufgenommene erhalten.",
        "Android: Wenn ein Download keine Datei ergibt, steht jetzt eine verständliche Meldung da.",
      ],
      en: [
        "Record live streams: Reaper records from the start until you end the recording or the stream ends. If it breaks off, what was recorded is kept.",
        "Android: a download that produces no file now shows an understandable message.",
      ],
    },
  },
  {
    version: "1.26.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Voreinstellungen: Leg in den Einstellungen Format, Qualität und auf Android einen Unterordner fest und wähl sie auf der Startseite mit einem Tipp.",
        "Ausschnitte bis 30 Sekunden gibt es jetzt auch als GIF.",
      ],
      en: [
        "Presets: set a format, a quality and on Android a subfolder in the settings, and choose them on the start page with one tap.",
        "Parts of up to 30 seconds are now available as a GIF too.",
      ],
    },
  },
  {
    version: "1.25.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Lade nur einen Ausschnitt: Gib Anfang und Ende an, zum Beispiel 0:30 bis 1:15.",
        "Untertitel: Wähl eine Sprache, dann stecken sie im Video. Du kannst sie auch einzeln als SRT-Datei speichern.",
        "Einstellungen, Gleiche Lautstärke: Macht alle Audiodateien gleich laut.",
      ],
      en: [
        "Download only a part: enter where it starts and ends, such as 0:30 to 1:15.",
        "Subtitles: choose a language to have them in the video, or save them on their own as an SRT file.",
        "Settings, Same loudness: makes all audio files equally loud.",
      ],
    },
  },
  {
    version: "1.24.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Such direkt in Reaper: Schreib einen Titel statt eines Links ins Feld und wähl YouTube oder SoundCloud.",
        "Neue Seiten: Facebook, Reddit, Pinterest und Bandcamp. Alle stehen in den Einstellungen unter „Unterstützte Seiten“.",
        "Andere Seiten kannst du jetzt trotzdem versuchen.",
        "Kanäle und Profile von YouTube, SoundCloud und Vimeo öffnen sich als Liste, aus der du auswählst.",
      ],
      en: [
        "Search right in Reaper: type a title instead of a link and choose YouTube or SoundCloud.",
        "New sites: Facebook, Reddit, Pinterest and Bandcamp. All of them are listed in the settings under “Supported sites”.",
        "You can now try any other site all the same.",
        "Channels and profiles on YouTube, SoundCloud and Vimeo open as a list to pick from.",
      ],
    },
  },
  {
    version: "1.23.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Eine Playlist ist jetzt ein Eintrag mit ihrem Gesamtfortschritt. Tipp darauf, um die einzelnen Downloads zu sehen, und speichere alle auf einmal.",
        "Spiel eine fertige Datei direkt ab: über „…“ am Download, auf Android auch im Verlauf.",
        "Wisch einen fertigen Download zur Seite, um ihn von der Liste zu nehmen.",
        "Die Qualität zeigt nur noch, was das Video wirklich hat, jetzt auch 1440p und 4K.",
        "Einstellungen, Gleichzeitige Downloads: Lass einen bis vier auf einmal laufen.",
        "Android: Hast du einen Link kopiert, bietet Reaper ihn beim Öffnen an.",
        "Android: Das Handy vibriert kurz, wenn ein Download fertig ist oder fehlschlägt. Das kannst du in den Einstellungen abschalten.",
        "Tablets: Im Querformat und neben einer anderen App stehen Formular und Downloads nebeneinander. Beim Drehen bleibt alles, wo es war.",
        "Im Browser: 28 neue animierte Hintergründe.",
        "Screenreader sagen an, wenn ein Download startet, fertig ist oder fehlschlägt.",
      ],
      en: [
        "A playlist is now one entry with its overall progress. Tap it to see the single downloads, and save all of them at once.",
        "Play a finished file right away: under “…” on the download, on Android in the history too.",
        "Swipe a finished download aside to take it off the list.",
        "The quality only lists what the video really has, now with 1440p and 4K.",
        "Settings, Downloads at the same time: let one to four run.",
        "Android: if you have copied a link, Reaper offers it when you open the app.",
        "Android: the phone vibrates briefly when a download is done or fails. You can switch this off in the settings.",
        "Tablets: in landscape and next to another app, form and downloads stand side by side. Turning keeps everything where it was.",
        "In the browser: 28 new animated backgrounds.",
        "Screen readers say when a download starts, is done or fails.",
      ],
    },
  },
  {
    version: "1.22.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Teil einen Mix oder ein Album mit Kapiteln in einzelne, nummerierte Titel auf. Ohne Aufteilen bleiben die Kapitel als Sprungmarken in der Datei.",
        "Ändere Titel, Künstler und Album einer fertigen Musikdatei, bevor du sie speicherst. Du findest das unter „…“ am Download.",
        "Videos mit mehreren Sprachen: Such dir die Tonspur aus.",
        "Playlists: Auf Wunsch stehen die Nummern vorn im Dateinamen, auf Android auch alles in einem eigenen Ordner. Das stellst du in den Einstellungen ein.",
        "Einstellungen, Speicher: zeigt, wie viel Platz die Downloads belegen, und räumt auf. Passt ein Download nicht mehr, warnt Reaper vorher.",
        "„Nicht in den Verlauf“ hält Downloads aus dem Verlauf und ihre Titel aus den Benachrichtigungen.",
        "Einstellungen, Download-Engine: zeigt die Version von yt-dlp und aktualisiert sie auf Knopfdruck.",
        "Geht etwas schief, kannst du den Fehlerbericht speichern oder teilen.",
        "Entfernst du einen fertigen Download, verschwindet auch seine Datei in der App. Gespeicherte Kopien bleiben.",
        "Android: Ein Download steht sofort in der Liste, auch während yt-dlp noch vorbereitet wird.",
      ],
      en: [
        "Split a mix or an album with chapters into single, numbered tracks. Without splitting, the chapters stay in the file as marks to jump to.",
        "Change title, artist and album of a finished music file before you save it. You find this under “…” on the download.",
        "Videos in several languages: pick the audio track.",
        "Playlists: if you like, the numbers go in front of the file names, and on Android everything into a folder of its own. You choose this in the settings.",
        "Settings, Storage: shows how much space the downloads take and tidies up. If a download no longer fits, Reaper warns you first.",
        "“Keep out of the history” leaves downloads out of the history and their titles out of notifications.",
        "Settings, Download engine: shows the version of yt-dlp and updates it at the press of a button.",
        "If something goes wrong, you can save or share the error report.",
        "Removing a finished download also deletes its file inside the app. Saved copies stay.",
        "Android: a download is listed at once, even while yt-dlp is still being prepared.",
      ],
    },
  },
  {
    version: "1.21.0",
    date: "2027-01-01",
    notes: {
      de: [
        "Die Vorschau zeigt, wie groß der Download in der gewählten Qualität etwa wird und welche Auflösung das Video hat.",
        "Einstellungen, Dateinamen: Setz den Namen aus Titel, Kanal, Datum und Qualität zusammen.",
        "Einstellungen, Werbung im Video entfernen: schneidet Sponsoren, Vorspann und Abspann aus YouTube-Downloads, wenn du es anschaltest.",
        "Einstellungen, Überall abspielbar: lädt Videos so, dass auch Fernseher und ältere Handys sie abspielen.",
        "M4A und Opus übernehmen den Ton der Quelle, statt ihn noch einmal umzuwandeln. Das geht schneller und klingt so gut wie die Quelle.",
      ],
      en: [
        "The preview shows roughly how large the download gets in the chosen quality, and the video's resolution.",
        "Settings, File names: put the name together from title, channel, date and quality.",
        "Settings, Remove ads inside videos: cuts sponsors, intros and outros out of YouTube downloads once you switch it on.",
        "Settings, Plays everywhere: loads videos in a way TVs and older phones can play too.",
        "M4A and Opus take over the source's sound instead of converting it once more. That is faster and sounds as good as the source.",
      ],
    },
  },
  {
    version: "1.20.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Halte einen Download an und setz ihn später dort fort, wo er stand. Auf Android geht das auch in der Benachrichtigung.",
        "Ist das Internet weg, warten Downloads und laufen von selbst weiter, statt fehlzuschlagen.",
        "Zieh einen wartenden Download mit dem Pfeil nach vorn.",
        "Brich alle Downloads auf einmal ab, mit Rückgängig, oder starte alle fehlgeschlagenen neu.",
        "Android: Wer einen Download beim automatischen Speichern abbricht, behält keine halbe Datei mehr.",
      ],
      en: [
        "Pause a download and resume it later where it stopped. On Android the notification can do it too.",
        "Without internet, downloads wait and go on by themselves instead of failing.",
        "Move a waiting download to the front with the arrow.",
        "Cancel all downloads at once, with undo, or start all failed ones again.",
        "Android: cancelling a download while it is saved automatically leaves no file behind any more.",
      ],
    },
  },
  {
    version: "1.19.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Neues App-Icon: eine Sense, deren Stiel der Download-Pfeil ist.",
        "Unter Einstellungen, App-Icon stehen neun Icons zur Wahl. Auf dem Handy wechselt damit das Icon auf dem Startbildschirm, im Browser das im Tab.",
        "Android: Auch die Benachrichtigung zeigt das neue Zeichen.",
      ],
      en: [
        "New app icon: a scythe with the download arrow as its handle.",
        "Settings, App icon offers nine icons to choose from. On the phone it changes the icon on the home screen, in the browser the one on the tab.",
        "Android: notifications show the new mark too.",
      ],
    },
  },
  {
    version: "1.18.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Web: Öffne Reaper auch am Handy oder Tablet im eigenen WLAN. Du schaltest das in den Einstellungen am Computer ein und scannst dort den QR-Code. Ohne Code kommt kein Gerät hinein, und jedes verbundene kannst du wieder entfernen.",
        "Web: Von Haus aus ist der Server nur noch auf dem Computer selbst erreichbar.",
      ],
      en: [
        "Web: open Reaper on a phone or tablet in your own Wi-Fi too. You switch it on in the settings on the computer and scan the QR code there. No device gets in without a code, and you can remove every connected one.",
        "Web: by default the server can now only be reached on the computer itself.",
      ],
    },
  },
  {
    version: "1.17.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Schlägt ein Download fehl, steht da jetzt, warum und was hilft: privat, altersbeschränkt, im Land gesperrt, gelöscht, Speicher voll und mehr. Hilft eine Anmeldung, importierst du die Cookies direkt dort.",
        "Android: Fertige Downloads speicherst, teilst und spielst du direkt aus der Benachrichtigung. Auch fehlgeschlagene werden gemeldet.",
        "Android: Titel, Bild, Kanal und Länge stehen schon vor dem Download da.",
        "Android: Scheitert die Einrichtung, zum Beispiel ohne Internet, startet ein Knopf sie neu.",
      ],
      en: [
        "When a download fails, the app now says why and what helps: private, age-restricted, blocked in your country, deleted, storage full and more. If a login helps, you import the cookies right there.",
        "Android: save, share and play finished downloads right from the notification. Failed ones are announced too.",
        "Android: title, picture, channel and length show before the download.",
        "Android: if the setup fails, for example without internet, a button starts it again.",
      ],
    },
  },
  {
    version: "1.16.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Verlauf: nach Format und Seite filtern, nach Datum oder Titel sortieren, mehrere Einträge auf einmal laden, anheften oder entfernen.",
        "Fertige Downloads und Einträge im Verlauf lassen sich in einem anderen Format laden. Den Link kannst du öffnen, kopieren und teilen.",
        "Playlists: suchen, einen Bereich wählen und mit einem Tipp auslassen, was du schon geladen hast.",
        "Links lassen sich nacheinander sammeln und werden auch mitten in einem Text gefunden. Bei einem Video aus einer Playlist fragt die App, was du meinst.",
        "Ein Hinweis zeigt, wann und in welchem Format du einen Link schon geladen hast.",
        "Die Sicherung enthält jetzt auch deine Einstellungen.",
        "Neuer Hintergrund „Eigenes Bild“, mit einstellbarer Unschärfe.",
        "Android: Die App meldet höchstens einmal am Tag, wenn es eine neue Version gibt. Das lässt sich abschalten.",
      ],
      en: [
        "History: filter by format and site, sort by date or title, download, pin or remove several entries at once.",
        "Finished downloads and history entries can be downloaded in another format. Their link can be opened, copied and shared.",
        "Playlists: search, pick a range and leave out with one tap what you have downloaded before.",
        "Links can be collected one after another and are found in the middle of a text too. For a video inside a playlist the app asks which one you mean.",
        "A hint shows when and in which format you downloaded a link before.",
        "The backup now holds your settings too.",
        "New background “Your own picture”, with adjustable blur.",
        "Android: the app says at most once a day when a new version is out. This can be switched off.",
      ],
    },
  },
  {
    version: "1.15.0",
    date: "2026-12-31",
    notes: {
      de: [
        "Die App heißt jetzt Reaper und sieht komplett neu aus: aufgeräumter Startbildschirm, Einstellungen in Gruppen, Dialoge als Blätter von unten und weiche Animationen.",
        "18 Farbthemen, jeweils hell und dunkel, und eine Galerie mit Hintergründen.",
        "Neuer Schalter „Automatisch speichern“: Fertige Dateien landen ohne weiteren Tipp im Downloads-Ordner oder werden im Browser heruntergeladen.",
        "Android: Nach dem Teilen eines Links fragt die App direkt nach Audio oder Video und startet mit einem Tipp.",
        "Playlists: „Alle auswählen“ meint jetzt wirklich alle Einträge, auch die noch nicht geladenen.",
        "Die Download-Liste ist nach dem Schließen der App oder dem Neuladen der Seite noch da. Unterbrochene Downloads lassen sich neu starten.",
        "Neue Formate: Opus, FLAC und M4A. Das Vorschaubild lässt sich einzeln speichern.",
        "Verlauf: Suche, Favoriten sowie Export und Import.",
        "Android: Die App ist nur noch halb so groß und lädt von YouTube auch auf langsamen Handys zuverlässig.",
        "Android: Eine Benachrichtigung meldet fertige Downloads, und das Teilen eines Links an die offene App bringt sie nicht mehr zum Absturz.",
      ],
      en: [
        "The app is now called Reaper and looks completely new: a tidier Home screen, settings in groups, dialogs as sheets from the bottom and smooth animations.",
        "18 colour themes, each in light and dark, and a gallery of backgrounds.",
        "New switch “Save automatically”: finished files land in the downloads folder without another tap, or are downloaded by the browser.",
        "Android: after sharing a link the app asks for audio or video right away and starts with one tap.",
        "Playlists: “Select all” now really means every entry, including those not loaded yet.",
        "The download list is still there after closing the app or reloading the page. Interrupted downloads can be started again.",
        "New formats: Opus, FLAC and M4A. The thumbnail can be saved on its own.",
        "History: search, favourites, export and import.",
        "Android: the app is only half as large and downloads from YouTube reliably on slow phones too.",
        "Android: a notification reports finished downloads, and sharing a link to the open app no longer crashes it.",
      ],
    },
  },
  {
    version: "1.14.0",
    date: "2026-12-23",
    notes: {
      de: ["Neues App-Icon."],
      en: ["New app icon."],
    },
  },
  {
    version: "1.13.0",
    date: "2026-12-23",
    notes: {
      de: [
        "Neuer Verlauf-Tab: fertige Downloads bleiben gelistet und lassen sich erneut laden, einzeln entfernen oder komplett löschen (mit Rückgängig).",
        "Android: Links lassen sich über „Teilen“ an die App schicken. Sie landen im URL-Feld, der Download startet erst beim Antippen.",
        "Nicht unterstützte Links werden schon beim Eingeben erkannt.",
        "Neu in den Einstellungen: Darstellung anpassen (Größe von Formular und Job-Karten, angezeigte Download-Infos). Die Einstellungen sind jetzt in Gruppen gegliedert.",
        "Übersichtlicherer Startbildschirm und kompaktere Job-Karten mit aufklappbaren Details.",
        "Bessere Lesbarkeit und Bedienung: höhere Kontraste, sichtbarer Fokusrahmen; in der Web-Version startet Enter den Download.",
        "Behoben: Beim Tab-Wechsel scheint der vorige Bildschirm nicht mehr durch, Tab-Beschriftungen werden nicht mehr abgeschnitten und ein fehlerhafter Hintergrund bringt die App nicht mehr zum Absturz.",
        "Web-Version: yt-dlp wird zuverlässig aktuell gehalten, auch gegen 403-Fehler bei YouTube.",
        "Die App läuft jetzt auch direkt im Browser über GitHub Pages; heruntergeladen wird dabei über den ContentDownloader-Server auf dem eigenen Computer.",
      ],
      en: [
        "New History tab: finished downloads stay listed and can be downloaded again, removed one by one or cleared entirely (with undo).",
        "Android: links can be shared into the app. They are filled into the URL field, and the download starts only when you tap the button.",
        "Unsupported links are flagged while you type, before you start a download.",
        "New in Settings: customize the display (form and job card size, which download details are shown). Settings are now grouped into sections.",
        "A cleaner Home screen and more compact job cards with expandable details.",
        "Better readability and controls: higher contrast and a visible focus ring; on the web, Enter starts the download.",
        "Fixed: the previous screen no longer shows through when switching tabs, tab labels are no longer clipped, and a failing background no longer crashes the app.",
        "Web version: yt-dlp is reliably kept up to date, which also addresses YouTube 403 errors.",
        "The app now also runs directly in the browser via GitHub Pages; downloads go through the ContentDownloader server on your own computer.",
      ],
    },
  },
  {
    version: "1.12.0",
    date: "2026-09-08",
    notes: {
      de: [
        "YouTube-Cookies lassen sich jetzt importieren (Einfügen, Hochladen oder Drag-and-Drop einer cookies.txt) für altersbeschränkte oder anmeldepflichtige Videos.",
        "Download-Fortschritt wird jetzt zusätzlich in der Server-Konsole mitprotokolliert.",
        "Neu in den Einstellungen: anpassbare animierte Hintergründe (Aero Shards, Ghost Fibers) mit Farb-, Skalierungs- und Geschwindigkeitsreglern, die über Neustarts hinweg gespeichert bleiben.",
        "Bedienelemente zeigen jetzt Hover-/Press-Feedback und sind für Screenreader zugänglich (korrekte Rollen und ARIA-Status).",
      ],
      en: [
        "YouTube cookies can now be imported (paste, upload, or drag-and-drop a cookies.txt) for age-restricted or login-only videos.",
        "Download progress is now also mirrored to the server's own console.",
        "New in Settings: customizable animated backgrounds (Aero Shards, Ghost Fibers) with color/scale/speed controls that persist across restarts.",
        "Interactive controls now show hover/press feedback and are accessible to screen readers (correct roles and ARIA state).",
      ],
    },
  },
  {
    version: "1.11.0",
    date: "2026-09-07",
    notes: {
      de: [
        "Bessere automatische Titel für Instagram/TikTok-Downloads, wenn yt-dlp nur einen Platzhalter liefert.",
        "Der Titel eines fertigen Downloads lässt sich vor dem Speichern/Teilen direkt bearbeiten.",
        "Diagnose-Logs protokollieren jetzt yt-dlp-/ffmpeg-Version und den kompletten Befehl pro Download.",
        "Playlist-Auswahl bleibt jetzt korrekt, auch wenn ein Video erneut zur selben Playlist hinzugefügt wird.",
        "Tab-Leiste zeigt jetzt Symbole für Start und Einstellungen.",
      ],
      en: [
        "Better automatic titles for Instagram/TikTok downloads when yt-dlp only returns a placeholder.",
        "A finished download's title can now be edited directly before saving or sharing.",
        "Diagnostic logs now record the yt-dlp/ffmpeg version and the full command for each download.",
        "Playlist selection now stays correct even when a video is re-added to the same playlist.",
        "The tab bar now shows icons for Home and Settings.",
      ],
    },
  },
  {
    version: "1.10.0",
    date: "2026-09-05",
    notes: {
      de: [
        "Unterstützung für weitere Plattformen neben YouTube: TikTok, Instagram, Twitter/X, SoundCloud, Vimeo und Twitch.",
        "Neuer Einstellungen-Bereich: das zuletzt genutzte Format/Qualität wird jetzt gemerkt statt bei jedem Start auf „Audio/320“ zurückzuspringen.",
        "Umschaltbares Design (hell/dunkel/Systemeinstellung).",
        "Android: Download-Ordner frei wählbar statt fest auf den öffentlichen Downloads-Ordner.",
        "Die Job-Liste scrollt jetzt korrekt innerhalb ihrer Karte statt über den Rand hinauszulaufen.",
      ],
      en: [
        "Support for more platforms beyond YouTube: TikTok, Instagram, Twitter/X, SoundCloud, Vimeo and Twitch.",
        "New Settings area: the last-used format/quality is now remembered instead of resetting to \"Audio/320\" on every launch.",
        "Switchable theme (light/dark/system).",
        "Android: choose the downloads folder instead of always saving to the public Downloads collection.",
        "The job list now scrolls correctly inside its card instead of spilling past the edge.",
      ],
    },
  },
  {
    version: "1.9.0",
    date: "2026-09-03",
    notes: {
      de: [
        "Neuer Einstellungen-Tab mit umschaltbarer Sprache (Deutsch/Englisch/Systemsprache).",
        "Änderungsprotokoll: erscheint automatisch nach einem Update und kann jederzeit in den Einstellungen erneut geöffnet werden.",
        "Die App ist jetzt komplett zweisprachig (Deutsch/Englisch) — inklusive Server- und Android-Meldungen.",
      ],
      en: [
        "New Settings tab with a switchable language (German/English/system language).",
        "Changelog: shows automatically after an update and can be reopened anytime from Settings.",
        "The app is now fully bilingual (German/English) — including server and Android messages.",
      ],
    },
  },
  {
    version: "1.8.0",
    date: "2026-09-03",
    notes: {
      de: [
        "YouTube-Links ohne „https://“ (z. B. youtube.com/watch?v=...) werden jetzt korrekt erkannt.",
      ],
      en: [
        "YouTube links without \"https://\" (e.g. youtube.com/watch?v=...) are now recognized correctly.",
      ],
    },
  },
  {
    version: "1.7.0",
    date: "2026-09-03",
    notes: {
      de: [
        "Mehrere Links auf einmal einfügen: jede Zeile wird als eigener Download gestartet.",
        "Playlist-Links innerhalb einer solchen Mehrfach-Eingabe werden übersprungen und gemeldet.",
      ],
      en: [
        "Paste multiple links at once: each line starts its own download.",
        "Playlist links inside a multi-link paste are skipped and reported.",
      ],
    },
  },
  {
    version: "1.6.0",
    date: "2026-09-03",
    notes: {
      de: [
        "Fehler beim Auswählen aller Videos in einer Playlist behoben.",
        "Leere Detail-Box wird nicht mehr angezeigt.",
        "Android-Downloads zeigen jetzt ebenfalls ein Vorschaubild.",
      ],
      en: [
        "Fixed the playlist \"select all\" toggle.",
        "The empty details box is no longer shown when there's nothing to display.",
        "Android downloads now show a thumbnail too.",
      ],
    },
  },
  {
    version: "1.5.0",
    date: "2026-09-03",
    notes: {
      de: [
        "Automatischer Wiederholungsversuch bei vorübergehenden Download-Fehlern.",
      ],
      en: [
        "Automatic retry on transient download failures.",
      ],
    },
  },
  {
    version: "1.4.0",
    date: "2026-09-02",
    notes: {
      de: [
        "Playlist-Download (Web + Android): Playlist-Link einfügen für eine Auswahlliste mit Checkboxen pro Video, „Alle auswählen/abwählen“ und einer endlos scrollenden Liste für große Playlists.",
        "Heruntergeladene Playlist-Einträge erscheinen als eine gruppierte Aufgabe mit Live-Fortschritt „N/M fertig“.",
        "Die Beschriftung des Download-Buttons passt sich jetzt an Format und Auswahlanzahl an.",
      ],
      en: [
        "Playlist download (web + Android): paste a playlist link to get a picker with per-video checkboxes, select-all/none toggle, and an infinite-scrolling list for large playlists.",
        "Downloaded playlist items show as one grouped job with a live \"N/M done\" progress header.",
        "The download button label now adapts to format and selection count.",
      ],
    },
  },
  {
    version: "1.3.0",
    date: "2026-08-20",
    notes: {
      de: [
        "Videos, die eine YouTube-Anmeldung erfordern (z. B. altersbeschränkt), zeigen jetzt eine klare Meldung statt der rohen yt-dlp-Fehlerausgabe.",
      ],
      en: [
        "Videos that require a signed-in YouTube account (e.g. age-restricted) now show a clear message instead of yt-dlp's raw error dump.",
      ],
    },
  },
  {
    version: "1.2.0",
    date: "2026-08-20",
    notes: {
      de: [
        "Formular und Download-Liste wechseln auf breiten Bildschirmen zu einer zweispaltigen Ansicht, sobald ein Download läuft.",
        "Abgebrochene Downloads verschwinden sofort aus der Liste, statt bis zum Klick auf „Fertige entfernen“ liegen zu bleiben.",
      ],
      en: [
        "Form and job list switch to a side-by-side two-column layout on wide screens once a download is running.",
        "Cancelled downloads disappear from the list immediately instead of lingering until \"clear finished\" is clicked.",
      ],
    },
  },
  {
    version: "1.1.0",
    date: "2026-08-19",
    notes: {
      de: [
        "Video-Vorschau (Vorschaubild/Titel/Dauer) vor Downloadstart.",
        "MP3-Downloads enthalten jetzt ID3-Tags und Cover.",
        "Live-ETA, einklappbares Detail-Panel pro Download, geschätzte Endgröße für Audio-Downloads.",
        "Enter-Taste im URL-Feld startet den Download.",
        "Schnellere Vorschau-Abfragen.",
      ],
      en: [
        "Video preview (thumbnail/title/duration) before a download starts.",
        "MP3 downloads embed ID3 tags and cover art.",
        "Live download ETA, collapsible per-job details panel, estimated final size for audio jobs.",
        "Enter key in the URL field starts the download.",
        "Faster preview lookups.",
      ],
    },
  },
  {
    version: "1.0.0",
    date: "2026-08-19",
    notes: {
      de: [
        "Erste Android-Version.",
        "YouTube-Audio- (MP3) und Video-Downloader (MP4).",
        "Download-Warteschlange direkt auf dem Gerät, kein Server nötig.",
      ],
      en: [
        "First Android release.",
        "YouTube audio (MP3) / video (MP4) downloader.",
        "On-device download queue, no server needed.",
      ],
    },
  },
];
