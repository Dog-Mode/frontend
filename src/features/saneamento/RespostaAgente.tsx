import { Fragment, type ReactNode } from "react";

/** **negrito** and `codigo` inside a line, without ever injecting HTML from the model's text. */
function emLinha(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((parte, i) => {
    if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) {
      return (
        <strong key={i} className="font-semibold text-text">
          {parte.slice(2, -2)}
        </strong>
      );
    }
    if (parte.startsWith("`") && parte.endsWith("`") && parte.length > 2) {
      return (
        <code key={i} className="type-code text-text">
          {parte.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{parte}</Fragment>;
  });
}

/**
 * The agent answers in short Markdown (bold headings and "-" lists, as its prompt asks). Only those
 * two constructs are drawn; anything else stays plain text.
 */
export function RespostaAgente({ texto }: { texto: string }) {
  const blocos = texto.trim().split(/\n\s*\n/);
  return (
    <div className="flex max-w-[72ch] flex-col gap-3 text-body text-muted">
      {blocos.map((bloco, i) => {
        const linhas = bloco.split("\n").map((l) => l.trimEnd()).filter(Boolean);
        const itens = linhas.filter((l) => /^\s*[-*] /.test(l));
        const texto = linhas.filter((l) => !/^\s*[-*] /.test(l));
        return (
          <div key={i} className="flex flex-col gap-1.5">
            {texto.map((l, j) => (
              <p key={j}>{emLinha(l.replace(/^#+\s*/, ""))}</p>
            ))}
            {itens.length > 0 ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-faint">
                {itens.map((l, j) => (
                  <li key={j}>{emLinha(l.replace(/^\s*[-*] /, ""))}</li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
