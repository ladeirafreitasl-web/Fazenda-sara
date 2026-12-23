import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Menu, Moon, Sun, X } from "lucide-react";
import { Amostras, Breeding, tamanhoMenu } from "@/components/FarmIcons";
import { setAppearance, useAppearance } from "@/lib/appearance";
import { variantes, type Variante } from "./variantes";

export function Prova({
  campo,
  children,
}: {
  campo: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [atual, escolher] = useState<Variante>(variantes[0]);
  const { preference } = useAppearance();
  const escuro =
    preference === "dark" ||
    (preference === "system" &&
      document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function aplicar() {
    dialog.current?.close();
    if (campo) return;
    const abrir = window.matchMedia("(width < 1024px)").matches
      ? 'button[aria-label="Abrir menu"]'
      : 'button[aria-label="Expandir menu"]';
    document.querySelector<HTMLButtonElement>(abrir)?.click();
  }

  return (
    <>
      <div className="fita-085">
        {campo ? (
          <>
            <a href="#painel">
              <ArrowLeft size={16} />
              Painel
            </a>
            <span className="somente-leitura">
              Demonstração · somente leitura
            </span>
          </>
        ) : (
          <span className="rodada-085">Prévia 08.5 · Reprodução</span>
        )}
        <div
          className="troca-085"
          role="group"
          aria-label="Ícone de Reprodução"
        >
          {variantes.map((v) => (
            <button
              key={v.codigo}
              aria-pressed={v === atual}
              onClick={() => escolher(v)}
            >
              {v.codigo}
            </button>
          ))}
        </div>
        <button onClick={() => dialog.current?.showModal()}>
          Comparar opções
        </button>
      </div>
      <dialog
        ref={dialog}
        className="comparar-085 prova-repro"
        aria-labelledby="titulo-prova"
      >
        <header>
          <span className="eyebrow">Prévia 08.5</span>
          <button
            onClick={() => setAppearance(escuro ? "light" : "dark")}
            aria-label={escuro ? "Tema claro" : "Tema escuro"}
          >
            {escuro ? <Sun size={19} /> : <Moon size={19} />}
            <span>{escuro ? "Tema claro" : "Tema escuro"}</span>
          </button>
          <button
            onClick={() => dialog.current?.close()}
            aria-label="Fechar comparação"
          >
            <X size={21} />
          </button>
        </header>
        <div className="prova-corpo">
          <h2 id="titulo-prova">Reprodução</h2>
          <p>Escolha uma silhueta para testar no menu a {tamanhoMenu} px.</p>
          <div className="prova-opcoes">
            {variantes.map((v) => (
              <button
                key={v.codigo}
                aria-pressed={v === atual}
                aria-label={`Alternativa ${v.codigo} · ${v.nome}`}
                onClick={() => escolher(v)}
              >
                <span className="prova-nome">
                  {v.codigo} · {v.nome}{" "}
                  {v === atual && <Check aria-hidden size={18} />}
                </span>
                <Amostras.Provider value={{ reproducao: v }}>
                  <Breeding size={144} />
                  <span className="nav-link">
                    <Breeding size={tamanhoMenu} />
                    Reprodução
                  </span>
                </Amostras.Provider>
              </button>
            ))}
          </div>
          <footer>
            <span aria-live="polite">Opção {atual.codigo} selecionada</span>
            <button className="abrir-085" onClick={aplicar}>
              {campo ? <ArrowLeft size={18} /> : <Menu size={18} />}
              {campo ? "Voltar ao caderno" : "Ver no menu"}
            </button>
          </footer>
        </div>
      </dialog>
      <Amostras.Provider value={{ reproducao: atual }}>
        {children}
      </Amostras.Provider>
    </>
  );
}
