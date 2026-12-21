import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, X } from "lucide-react";
import { App } from "@/App";
import { Workspace } from "@/features/field/Workspace";
import type { Vault } from "@/data/local/vault";
import { Amostras, FarmIcon } from "@/components/FarmIcons";
import { modulos, ids, type Modulo } from "../icones/modulos";
import { gravuras } from "@/components/gravuras";
import { alternativas, type Selecao } from "./alternativas";
import { Escolhas, combinacao } from "./Escolhas";
import { existentes } from "../anterior";
import { dados, escopo, sessao, propriedade } from "./dados";

function Trio({ id, size }: { id: Modulo; size: number }) {
  const Anterior = existentes[id];
  return (
    <>
      <Anterior size={size} aria-hidden="true" />
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={size < 24 ? 2.5 : size < 28 ? 2.25 : 2.05}
      >
        {gravuras[id](size >= 28)}
      </svg>
      <FarmIcon motivo={id} size={size} />
    </>
  );
}

function Avaliacao({
  campo,
  selecao,
  alterar,
}: {
  campo: boolean;
  selecao: Selecao;
  alterar: (selecao: Selecao) => void;
}) {
  const [familia, verFamilia] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState(24);
  const [id, setId] = useState<Modulo>("rebanho");
  return (
    <>
      <div className="fita-085">
        {campo ? (
          <a href="#painel">
            <ArrowLeft size={17} />
            Painel
          </a>
        ) : (
          <span title="Combinação em teste">{combinacao(selecao)}</span>
        )}
        {campo && (
          <span className="somente-leitura">
            Demonstração · somente leitura
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            verFamilia(false);
            dialog.current?.showModal();
          }}
        >
          <FarmIcon motivo="configuracoes" size={18} />
          Comparar ícones
        </button>
      </div>
      <dialog
        ref={dialog}
        className="comparar-085"
        aria-label="Comparação de ícones"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div>
          <header className="topo-085">
            <div className="titulo-085">
              <div className="modos-085">
                <button
                  type="button"
                  aria-pressed={!familia}
                  onClick={() => verFamilia(false)}
                >
                  Alternativas
                </button>
                <button
                  type="button"
                  aria-pressed={familia}
                  onClick={() => verFamilia(true)}
                >
                  Família
                </button>
              </div>
              <button
                type="button"
                aria-label="Fechar comparação"
                onClick={() => dialog.current?.close()}
              >
                <X size={22} />
              </button>
            </div>
          </header>
          {!familia ? (
            <Escolhas
              selecao={selecao}
              escolher={(chave, i) => alterar({ ...selecao, [chave]: i })}
              campo={campo}
              fechar={() => dialog.current?.close()}
            />
          ) : (
            <>
              <header>
                <h2 aria-live="polite">{modulos[id]}</h2>
                <div className="trio-085">
                  <Trio id={id} size={80} />
                </div>
                <div className="nomes-085">
                  <span>08.4</span>
                  <span>08.5 anterior</span>
                  <strong>Em teste</strong>
                </div>
                <div
                  className="escalas-085"
                  role="group"
                  aria-label="Tamanho das amostras"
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
              </header>
              <div className="rotulos-085">
                <span>Módulo</span>
                <span>08.4</span>
                <span>08.5</span>
                <span>Em teste</span>
              </div>
              <div className="linhas-085">
                {ids.map((chave) => (
                  <button
                    type="button"
                    key={chave}
                    aria-label={modulos[chave]}
                    aria-pressed={id === chave}
                    onClick={() => setId(chave)}
                  >
                    <span>{modulos[chave]}</span>
                    <Trio id={chave} size={size} />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

function Campo() {
  const [aviso, avisar] = useState("");
  const somenteLeitura = () =>
    avisar("Amostra visual. Nenhuma alteração foi salva ou enviada.");
  // Workspace lê o escopo e o rótulo de demonstração. Nem o cofre nem
  // as ações de gravação e sincronização são inicializados nesta prévia.
  return (
    <div
      onSubmitCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
        somenteLeitura();
      }}
    >
      <Workspace
        vault={
          {
            scope: escopo,
            id: "DEMONSTRAÇÃO",
            expires: Date.now() + 86400000,
          } as Vault
        }
        data={dados}
        name={propriedade}
        session={sessao}
        busy={false}
        message={aviso}
        notify={avisar}
        refresh={somenteLeitura}
        run={async () => somenteLeitura()}
        logout={async () => {
          location.hash = "painel";
        }}
      />
    </div>
  );
}
function Previa() {
  const [selecao, alterar] = useState<Selecao>({
    rebanho: 0,
    sanidade: 0,
    reproducao: 0,
  });
  const [campo, setCampo] = useState(location.hash === "#campo");
  useEffect(() => {
    const route = () => {
      setCampo(location.hash === "#campo");
      window.scrollTo(0, 0);
    };
    function navegar(event: MouseEvent) {
      const link =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (link?.getAttribute("href") === "/campo") {
        event.preventDefault();
        location.hash = "campo";
      }
    }
    window.addEventListener("hashchange", route);
    document.addEventListener("click", navegar);
    return () => {
      window.removeEventListener("hashchange", route);
      document.removeEventListener("click", navegar);
    };
  }, []);
  return (
    <Amostras.Provider
      value={{
        rebanho: alternativas.rebanho[selecao.rebanho],
        sanidade: alternativas.sanidade[selecao.sanidade],
        reproducao: alternativas.reproducao[selecao.reproducao],
      }}
    >
      <Avaliacao campo={campo} selecao={selecao} alterar={alterar} />
      {campo ? <Campo /> : <App />}
    </Amostras.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Previa />);
