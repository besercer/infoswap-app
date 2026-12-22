export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="text-center">
        <h1 className="mb-2 text-2xl font-semibold">Du bist offline</h1>
        <p className="text-muted-foreground">
          Infoswap benötigt eine Internetverbindung. Bitte prüfe deine Verbindung und versuche es erneut.
        </p>
      </div>
    </div>
  );
}
