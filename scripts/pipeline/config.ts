/** Ρυθμίσεις του pipeline. Οτιδήποτε αλλάζει εδώ, αλλάζει τις νέες προγνώσεις από εκεί και πέρα, όχι τις παλιές. */

/** Το σημείο της πρόγνωσης. */
export const LOCATION = { name: "Θεσσαλονίκη, κέντρο", lat: 40.64, lon: 22.94 } as const;

/** Open-Meteo: ποιο μοντέλο του API αντιστοιχεί σε κάθε κλειδί του `MODELS`. */
export const OPEN_METEO_MODELS = {
  ecmwf: "ecmwf_ifs",
  gfs: "gfs_seamless",
  icon: "icon_seamless",
} as const;
