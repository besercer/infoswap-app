const MESSAGES: Record<string, string> = {
  MAX_CHILDREN_EXCEEDED:
    "Megaprompt nicht erstellt: Der Eintrag hat schon 20 Unterpunkte. Lösche einen und versuche es erneut.",
  MAX_DEPTH_EXCEEDED:
    "Megaprompt nicht erstellt: Auf dieser Ebene sind keine weiteren Unterpunkte möglich.",
  INPUT_TOO_LARGE:
    "Megaprompt nicht erstellt: Eintrag und Unterpunkte sind zusammen zu lang (max. 60.000 Zeichen). Kürze einzelne Unterpunkte.",
  LLM_TIMEOUT:
    "Megaprompt nicht erstellt: Die KI hat nicht rechtzeitig geantwortet. Versuche es in einer Minute erneut.",
  LLM_UNAVAILABLE:
    "Megaprompt nicht erstellt: Die KI ist gerade nicht erreichbar. Versuche es später erneut.",
  LLM_EMPTY:
    "Megaprompt nicht erstellt: Die KI hat keinen Text geliefert. Versuche es erneut.",
  MEGAPROMPT_DISABLED: "Megaprompt ist auf diesem Server nicht eingerichtet.",
  MEGAPROMPT_SOURCE: "Aus einem Megaprompt lässt sich kein weiterer Megaprompt erzeugen.",
};

const FALLBACK = "Megaprompt konnte nicht erstellt werden. Versuche es erneut.";

/**
 * Maps the endpoint's errorCode to a user-facing message. The 429 text comes from
 * the server because it carries the remaining wait time.
 */
export function megapromptErrorMessage(errorCode: unknown, serverMessage: unknown): string {
  if (typeof errorCode === "string" && errorCode in MESSAGES) return MESSAGES[errorCode];
  if (typeof serverMessage === "string" && serverMessage) return serverMessage;
  return FALLBACK;
}
