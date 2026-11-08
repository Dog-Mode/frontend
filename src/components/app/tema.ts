export type Tema = "dark" | "light";

export const CHAVE_TEMA = "dogmode.tema";

/** Guarded read: a stale or tampered value, or blocked storage, falls back to the dark default. */
export function lerTema(): Tema {
  try {
    return window.localStorage.getItem(CHAVE_TEMA) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function gravarTema(tema: Tema): void {
  document.documentElement.dataset.theme = tema;
  try {
    window.localStorage.setItem(CHAVE_TEMA, tema);
  } catch (e) {
    console.warn("Theme not persisted", e);
  }
}

/** Runs before paint (inline in <head>) so the light theme never flashes dark. */
export const SCRIPT_TEMA = `try{if(localStorage.getItem("${CHAVE_TEMA}")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;
