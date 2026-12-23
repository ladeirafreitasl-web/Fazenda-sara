import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import {
  Amostras,
  FarmIcon,
  tamanhoMenu,
  type Motivo,
} from "@/components/FarmIcons";
import { gravuras } from "@/components/gravuras";
import { setAppearance, useAppearance } from "@/lib/appearance";
import { modulos, ids, type Modulo } from "../icones/modulos";
import { alternativas } from "./alternativas";

// A prévia anterior abria com R1, S1 e P1. Os demais desenhos vinham da biblioteca original.
const anteriores = Object.fromEntries(
  (Object.keys(gravuras) as Motivo[]).map((motivo) => {
    const padrao =
      motivo === "rebanho" || motivo === "sanidade" || motivo === "reproducao"
        ? alternativas[motivo][0]
        : null;
    return [
      motivo,
      {
        codigo: padrao?.codigo ?? "anterior",
        arte: (px: number) => (
          <g
            fill="none"
            fillRule="nonzero"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={px < 18 ? 3 : px < 24 ? 2.7 : px < 32 ? 2.45 : 2.2}
          >
            {padrao?.arte ?? gravuras[motivo](px >= 32)}
          </g>
        ),
      },
    ];
  }),
);
export { anteriores };

function Par({ id, size }: { id: Modulo; size: number }) {
  return (
    <>
      <Amostras.Provider value={anteriores}>
        <FarmIcon motivo={id} size={size} />
      </Amostras.Provider>
      <FarmIcon motivo={id} size={size} />
    </>
  );
}
interface Props {
  campo: boolean;
  anterior: boolean;
  trocar: (anterior: boolean) => void;
}

export function Galeria({ campo, anterior, trocar }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(tamanhoMenu);
  const [id, setId] = useState<Modulo>("rebanho");
  const pos = ids.indexOf(id);
  const { preference } = useAppearance();
  const escuro =
    preference === "dark" ||
    (preference === "system" &&
      document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    if (document.body.hasAttribute("data-galeria")) dialog.current?.showModal();
  }, []);
  function percorrer(passo: number) {
    const i = (pos + passo + ids.length) % ids.length;
    setId(ids[i]);
    lista.current?.children[i]?.scrollIntoView({ block: "nearest" });
  }
  function abrirMenu() {
    trocar(false);
    dialog.current?.close();
    if (campo) return;
    const seletor = window.matchMedia("(width < 1024px)").matches
      ? 'button[aria-label="Abrir menu"]'
      : 'button[aria-label="Expandir menu"]';
    document.querySelector<HTMLButtonElement>(seletor)?.click();
  }
  return (
    <>
      <div className="fita-085">
        {campo ? (
          <a href="#painel">
            <ArrowLeft size={16} /> Painel
          </a>
        ) : (
          <span className="rodada-085">Prévia 08.5</span>
        )}
        {campo && (
          <span className="somente-leitura">
            Demonstração · somente leitura
          </span>
        )}
        <div
          className="troca-085"
          role="group"
          aria-label="Ícones da interface"
        >
          <button
            type="button"
            aria-pressed={anterior}
            onClick={() => trocar(true)}
          >
            Anterior
          </button>
          <button
            type="button"
            aria-pressed={!anterior}
            onClick={() => trocar(false)}
          >
            Nova
          </button>
        </div>
        <button type="button" onClick={() => dialog.current?.showModal()}>
          <Columns2 size={17} aria-hidden />
          Comparar ícones
        </button>
      </div>
      <dialog
        ref={dialog}
        className="comparar-085"
        aria-label="Galeria de ícones"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="galeria-085">
          <header>
            <span className="eyebrow">Ícones · 08.5</span>
            <button
              type="button"
              aria-label={escuro ? "Usar tema claro" : "Usar tema escuro"}
              onClick={() => setAppearance(escuro ? "light" : "dark")}
            >
              {escuro ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <button
              type="button"
              aria-label="Fechar comparação"
              onClick={() => dialog.current?.close()}
            >
              <X size={22} />
            </button>
          </header>
          <section className="detalhe-085">
            <div className="titulo-085">
              <button
                type="button"
                aria-label="Módulo anterior"
                onClick={() => percorrer(-1)}
              >
                <ChevronLeft size={22} />
              </button>
              <div aria-live="polite">
                <span>
                  {String(pos + 1).padStart(2, "0")} / {ids.length}
                </span>
                <h2>{modulos[id]}</h2>
              </div>
              <button
                type="button"
                aria-label="Próximo módulo"
                onClick={() => percorrer(1)}
              >
                <ChevronRight size={22} />
              </button>
            </div>
            <div className="par-085">
              <Par id={id} size={122} />
              <span>Anterior</span>
              <strong>Nova proposta</strong>
            </div>
            <div className="menu-real-085">
              <div className="nav-link">
                <FarmIcon motivo={id} size={tamanhoMenu} />
                {modulos[id]}
              </div>
              <small>{tamanhoMenu} px</small>
            </div>
            <button type="button" className="abrir-085" onClick={abrirMenu}>
              {campo ? <ArrowLeft size={18} /> : <Menu size={18} />}
              {campo ? "Voltar ao caderno" : "Ver no menu"}
            </button>
          </section>
          <section className="amostras-085">
            <div
              className="escalas-085"
              role="group"
              aria-label="Tamanho da lista"
            >
              {[20, 24, 28, 32].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={size === n}
                  onClick={() => setSize(n)}
                >
                  {n} px
                </button>
              ))}
            </div>
            <div className="rotulos-085">
              <span>Módulo</span>
              <span>Anterior</span>
              <span>Nova</span>
            </div>
            <div ref={lista} className="linhas-085">
              {ids.map((chave) => (
                <button
                  type="button"
                  key={chave}
                  aria-pressed={id === chave}
                  onClick={() => setId(chave)}
                >
                  <span>{modulos[chave]}</span>
                  <Par id={chave} size={size} />
                </button>
              ))}
            </div>
          </section>
        </div>
      </dialog>
    </>
  );
}
