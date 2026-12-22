import Link from "next/link";

export default function ImpressumPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-bold">Impressum</h1>

      <div className="prose prose-neutral dark:prose-invert">
        <h2>Angaben gemäß § 5 TMG</h2>
        <p>[Name und Adresse hier eintragen]</p>

        <h2>Kontakt</h2>
        <p>E-Mail: [kontakt@beispiel.de]</p>

        <h2>Haftungsausschluss</h2>
        <p>
          Die Inhalte dieser Seite wurden mit größter Sorgfalt erstellt.
          Für die Richtigkeit, Vollständigkeit und Aktualität der Inhalte können wir
          jedoch keine Gewähr übernehmen.
        </p>
      </div>

      <div className="mt-8 flex gap-4">
        <Link href="/" className="text-primary underline underline-offset-4 hover:text-primary/80">
          Zurück zur Startseite
        </Link>
        <Link href="/datenschutz" className="text-primary underline underline-offset-4 hover:text-primary/80">
          Datenschutzerklärung
        </Link>
      </div>
    </main>
  );
}
