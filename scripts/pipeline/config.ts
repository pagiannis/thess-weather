/** Ρυθμίσεις του pipeline. Οτιδήποτε αλλάζει εδώ, αλλάζει τις νέες προγνώσεις από εκεί και πέρα, όχι τις παλιές. */

/** Το σημείο της πρόγνωσης. */
export const LOCATION = { name: "Θεσσαλονίκη, κέντρο", lat: 40.64, lon: 22.94 } as const;

/** Open-Meteo: ποιο μοντέλο του API αντιστοιχεί σε κάθε κλειδί του `MODELS`. */
export const OPEN_METEO_MODELS = {
  ecmwf: "ecmwf_ifs",
  gfs: "gfs_seamless",
  icon: "icon_seamless",
} as const;

/** Meteostat: ο σταθμός των μετρήσεων (WMO 16622, LGTS). */
export const STATION = { id: "16622", name: "Αεροδρόμιο Μακεδονία" } as const;

/**
 * Πηγές του Meteostat που είναι μετρήσεις. Μια τιμή κρατιέται μόνο αν όλες οι πηγές της είναι εδώ.
 * Ό,τι άλλο (π.χ. `dwd_mosmix`, που είναι μοντέλο) γίνεται `null`: τα κενά δεν συμπληρώνονται από μοντέλο.
 */
export const OBSERVED_SOURCES = new Set(["ghcnh", "ghcnd", "isd_lite", "metar", "synop", "dwd_poi", "dwd_hourly", "dwd_daily"]);
