# Καιρός Θεσσαλονίκης ⛈️

Ερασιτεχνικό ημερολόγιο κακοκαιριών για τη Θεσσαλονίκη. Πρώτα γράφεται η πρόγνωση και μετά ο απολογισμός, οπότε φαίνεται πόσο πέτυχε κάθε πρόγνωση.

## Ξεκίνημα

```bash
npm install
npm run dev        # http://localhost:4321
```

Για να ανέβει στο GitHub:

```bash
git init && git add -A && git commit -m "Initial scaffold"
git branch -M main
git remote add origin git@github.com:pagiannis/thess-weather.git
git push -u origin main
```

Μετά, στο Vercel κάνεις **Import Project** από το GitHub. Το Astro αναγνωρίζεται αυτόματα, δεν χρειάζεται ρύθμιση.

## Ροή ενός επεισοδίου

1. `npm run new -- 2026-12-14 "Καταιγίδες Κυριακής"`. Το επεισόδιο δημιουργείται σε `status: watch` και `draft: true`.
2. Γράφεις την **Πρόγνωση**, συμπληρώνεις `forecast` με εύρη, βάζεις `draft: false` και `status: forecast`. Κάνε commit και push. **Από εδώ και πέρα η πρόγνωση δεν αλλάζει.**
3. Αν αλλάξει το σενάριο, γράφεις στις **Ενημερώσεις** με ημερομηνία.
4. Αφού περάσει, συμπληρώνεις `outcome` με τιμές σταθμού και `verdict`, βάζεις `status: verified` και γράφεις τον **Απολογισμό**.

Σβήσε τα δύο αρχεία `*-paradeigma-*.md` όταν γράψεις το πρώτο πραγματικό επεισόδιο.

Λεπτομέρειες για το schema και τις συμβάσεις υπάρχουν στο [CLAUDE.md](./CLAUDE.md).
