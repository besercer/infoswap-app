import Link from "next/link";

export default function DatenschutzPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-bold">Datenschutzerklärung</h1>

      <div className="prose prose-neutral dark:prose-invert">
        <h2>1. Verantwortlicher</h2>
        <p>
          [Name und Adresse des Verantwortlichen hier eintragen]
        </p>

        <h2>2. Erhobene Daten</h2>
        <p>
          Wir erheben und verarbeiten folgende personenbezogene Daten:
        </p>
        <ul>
          <li><strong>E-Mail-Adresse:</strong> Zur Identifikation und Anmeldung</li>
          <li><strong>Anzeigename:</strong> Zur Personalisierung</li>
          <li><strong>Verschlüsselte Inhalte:</strong> Texte und Dateien, die du speicherst (AES-256-GCM verschlüsselt)</li>
          <li><strong>Audit-Logs:</strong> Sicherheitsrelevante Aktionen (Login, Account-Änderungen)</li>
        </ul>

        <h2>3. Zweck der Verarbeitung</h2>
        <p>
          Die Daten werden ausschließlich zur Bereitstellung des Dienstes verarbeitet —
          dem Austausch von Texten und Dateien zwischen deinen eigenen Geräten.
        </p>

        <h2>4. Verschlüsselung</h2>
        <p>
          Alle Inhalte (Texte und Dateien) werden serverseitig mit AES-256-GCM verschlüsselt.
          Auch Administratoren können deine Inhalte nicht einsehen.
        </p>

        <h2>5. Cookies</h2>
        <p>
          Wir verwenden ausschließlich funktionale Session-Cookies (httpOnly, Secure, SameSite).
          Es werden keine Tracking- oder Analyse-Cookies eingesetzt.
          Eine Cookie-Einwilligung ist daher nicht erforderlich (§ 25 Abs. 2 TTDSG).
        </p>

        <h2>6. Weitergabe an Dritte</h2>
        <p>
          Deine Daten werden nicht an Dritte weitergegeben. Es werden keine Analytics,
          Tracker oder CDNs eingebunden.
        </p>
        <p>
          <strong>Einzige Ausnahme — Megaprompt:</strong> Wenn du an einem Eintrag
          „Megaprompt erstellen&ldquo; drückst, werden der Text dieses Eintrags und
          seiner Unterpunkte (bei Dateien nur der Dateiname) unverschlüsselt an die
          OpenAI-API (OpenAI, L.L.C., USA) übertragen, um daraus einen Prompt zu
          erzeugen. Das passiert nur auf deinen Klick und nur für diesen einen Eintrag.
          Die Anfrage wird mit <code>store: false</code> gestellt, also nicht für
          spätere Konversationen gespeichert; OpenAI kann API-Daten laut eigenen
          Angaben bis zu 30 Tage zur Missbrauchserkennung aufbewahren. Rechtsgrundlage
          ist Art. 6 Abs. 1 lit. b DSGVO (von dir ausgelöste Funktion). Ist die Funktion
          auf diesem Server nicht eingerichtet, erscheint der Button nicht.
        </p>

        <h2>7. Deine Rechte (DSGVO Art. 15-21)</h2>
        <ul>
          <li><strong>Auskunft (Art. 15):</strong> Du kannst jederzeit deine gespeicherten Daten einsehen.</li>
          <li><strong>Datenübertragbarkeit (Art. 20):</strong> Unter Einstellungen kannst du alle Daten als JSON exportieren.</li>
          <li><strong>Löschung (Art. 17):</strong> Du kannst deinen Account und alle Daten jederzeit löschen.</li>
          <li><strong>Berichtigung (Art. 16):</strong> Du kannst deinen Anzeigenamen und dein Passwort ändern.</li>
        </ul>

        <h2>8. Speicherdauer</h2>
        <p>
          Deine Daten werden gespeichert, bis du sie löschst oder deinen Account löschst.
          Optional kannst du ein Ablaufdatum pro Eintrag festlegen.
        </p>

        <h2>9. Hosting</h2>
        <p>
          Diese Anwendung wird selbst gehostet auf einem Server in Deutschland.
        </p>
      </div>

      <div className="mt-8">
        <Link href="/" className="text-primary underline underline-offset-4 hover:text-primary/80">
          Zurück zur Startseite
        </Link>
      </div>
    </main>
  );
}
