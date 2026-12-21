import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { Brand, Relief } from "@/components/Identity";
import { Dashboard } from "@/features/dashboard/Dashboard";
import { modulos, type Modulo } from "./icones";
import {
  Amostra,
  conceitos,
  familias,
  ids,
  nomes,
  type Familia,
} from "./modelos";
import { FamiliaPainel } from "./painel";

const abas = ["Comparar", "Menu lateral", "Dashboard"] as const;
type Aba = (typeof abas)[number];
const tamanhos = [20, 24, 28, 32];
const numero = (id: Modulo) => String(ids.indexOf(id) + 1).padStart(2, "0");
type Selecao = {
  id: Modulo;
  familia: Familia;
  size: number;
  escolher: (id: Modulo, familia: Familia) => void;
};

function Familias({ familia, id, escolher }: Selecao) {
  return (
    <div
      className="segmentos familias"
      role="group"
      aria-label="Família de ícones"
    >
      {familias.map((f) => (
        <button
          type="button"
          key={f}
          aria-label={
            f === "Atual" ? "Atual" : "Proposta " + f + " · " + nomes[f]
          }
          aria-pressed={familia === f}
          onClick={() => escolher(id, f)}
        >
          {f !== "Atual" && <b>{f}</b>}
          {nomes[f]}
        </button>
      ))}
    </div>
  );
}

function Estados({ id, familia }: Selecao) {
  return (
    <div className="estados">
      {["Normal", "Selecionado", "Pressionado", "Desabilitado"].map((nome) => (
        <div key={nome}>
          <span data-estado={nome}>
            <Amostra id={id} familia={familia} size={24} />
          </span>
          {nome}
        </div>
      ))}
    </div>
  );
}

function Detalhe({
  selecao,
  ampliar,
  fechar,
}: {
  selecao: Selecao;
  ampliar?: () => void;
  fechar?: () => void;
}) {
  const { id, familia, escolher } = selecao;
  function andar(delta: number) {
    escolher(ids[(ids.indexOf(id) + ids.length + delta) % ids.length], familia);
  }
  return (
    <article className="ficha-icone" aria-label="Detalhe do ícone">
      <div className="prova">
        <Relief />
        <div className="serie">
          <span>
            {numero(id)} / {ids.length}
          </span>
          <span>
            {familia === "Atual" ? "Versão atual" : "Proposta " + familia}
          </span>
        </div>
        <button
          className="prova-acao"
          type="button"
          aria-label={fechar ? "Fechar detalhe" : "Ampliar ícone"}
          onClick={fechar ?? ampliar}
        >
          {fechar ? <X size={22} /> : <Maximize2 size={18} />}
        </button>
        <div className="prova-centro">
          <button
            type="button"
            aria-label="Módulo anterior"
            onClick={() => andar(-1)}
          >
            <ChevronLeft size={21} />
          </button>
          <Amostra id={id} familia={familia} size={148} />
          <button
            type="button"
            aria-label="Próximo módulo"
            onClick={() => andar(1)}
          >
            <ChevronRight size={21} />
          </button>
        </div>
        <h2 aria-live="polite">{modulos[id]}</h2>
      </div>
      <div className="descricao">
        <Familias {...selecao} />
        <p>
          {familia === "Atual"
            ? "Ícone usado na navegação da versão aprovada, etapa 08.4."
            : conceitos[id]}
        </p>
        <Estados {...selecao} />
      </div>
    </article>
  );
}

function Comparar({ selecao, abrir }: { selecao: Selecao; abrir: () => void }) {
  return (
    <table className="comparacao">
      <caption className="sr-only">
        Ícones dos 13 módulos em {selecao.size} pixels
      </caption>
      <thead>
        <tr>
          <th scope="col">Módulo</th>
          {familias.map((f) => (
            <th key={f} scope="col">
              {f === "Atual" ? (
                "Atual"
              ) : (
                <>
                  <b>{f}</b>
                  <span>{nomes[f]}</span>
                </>
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {ids.map((id) => (
          <tr key={id} data-ativo={selecao.id === id}>
            <th scope="row">
              <button
                type="button"
                onClick={() => {
                  selecao.escolher(id, selecao.familia);
                  abrir();
                }}
              >
                <span>{numero(id)}</span>
                {modulos[id]}
              </button>
            </th>
            {familias.map((f) => (
              <td key={f}>
                <button
                  type="button"
                  aria-label={modulos[id] + " · " + nomes[f]}
                  aria-pressed={selecao.id === id && selecao.familia === f}
                  onClick={() => {
                    selecao.escolher(id, f);
                    abrir();
                  }}
                >
                  <span>
                    <Amostra id={id} familia={f} size={selecao.size} />
                  </span>
                </button>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Menu({ id, familia, size, escolher }: Selecao) {
  function item(modulo: Modulo) {
    const caderno = modulo === "caderno";
    return (
      <button
        key={modulo}
        type="button"
        className={caderno ? "field-shortcut" : "nav-link"}
        aria-current={modulo === id ? "page" : undefined}
        onClick={() => escolher(modulo, familia)}
      >
        {caderno && <Relief />}
        <Amostra id={modulo} familia={familia} size={size} />
        <span>{modulos[modulo]}</span>
        {caderno ? (
          <ArrowUpRight size={18} />
        ) : (
          <ChevronRight
            size={15}
            className={modulo === id ? "active-arrow" : "nav-arrow"}
          />
        )}
      </button>
    );
  }
  return (
    <div className="menu-ensaio">
      <div className="brand-row">
        <Brand />
      </div>
      <nav aria-label="Simulação do menu lateral">
        {item("visao")}
        <p className="nav-heading">Pecuária</p>
        {ids.slice(1, 6).map(item)}
        <p className="nav-heading">Gestão</p>
        {ids.slice(6, 10).map(item)}
        <div className="nav-divider" />
        {item("administracao")}
        {item("configuracoes")}
        {item("caderno")}
      </nav>
    </div>
  );
}

function Galeria() {
  const [aba, setAba] = useState<Aba>("Comparar");
  const [dark, setDark] = useState(false);
  const [id, setId] = useState<Modulo>("rebanho");
  const [familia, setFamilia] = useState<Familia>("A");
  const [size, setSize] = useState(28);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const ampliar = () => modal.current?.showModal();
  const selecao: Selecao = {
    id,
    familia,
    size,
    escolher: (m, f) => {
      setId(m);
      setFamilia(f);
    },
  };
  const painel = aba === "Dashboard";
  const menu = aba === "Menu lateral";
  const switchTab = (a: Aba) => {
    setAba(a);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <header className="barra-galeria">
        <div className="margens">
          <Brand />
          <nav aria-label="Vistas da galeria">
            {abas.map((a) => (
              <button
                key={a}
                type="button"
                aria-current={a === aba ? "page" : undefined}
                onClick={() => switchTab(a)}
              >
                {a}
              </button>
            ))}
          </nav>
          <button
            type="button"
            aria-label={dark ? "Usar tema claro" : "Usar tema escuro"}
            className="trocar-tema"
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
            <span>Tema {dark ? "claro" : "escuro"}</span>
          </button>
        </div>
      </header>
      <main className={painel ? "mostra-painel" : "margens galeria"}>
        <div className="titulo-galeria">
          <div>
            <span className="eyebrow">
              {painel ? "Dados de demonstração" : "Estudo 08.5 · 13 módulos"}
            </span>
            <h1>
              {painel ? (
                <>
                  Ícones no <em>dashboard</em>
                </>
              ) : menu ? (
                <>
                  Menu <em>lateral</em>
                </>
              ) : (
                <>
                  Iconografia <em>de campo</em>
                </>
              )}
            </h1>
          </div>
          {!painel && (
            <div className="tamanhos">
              <span>Tamanho</span>
              <div
                className="segmentos"
                role="group"
                aria-label="Tamanho dos ícones"
              >
                {tamanhos.map((n) => (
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
            </div>
          )}
          {painel && <Familias {...selecao} />}
        </div>
        {painel ? (
          <FamiliaPainel.Provider value={familia}>
            <Dashboard />
          </FamiliaPainel.Provider>
        ) : (
          <div className={"mostruario" + (menu ? " com-menu" : "")}>
            {menu ? (
              <Menu {...selecao} />
            ) : (
              <Comparar
                selecao={selecao}
                abrir={() => {
                  if (matchMedia("(max-width: 759px)").matches) ampliar();
                }}
              />
            )}
            <aside className="inspecao">
              <Detalhe selecao={selecao} ampliar={ampliar} />
            </aside>
          </div>
        )}
        <dialog
          className="ampliacao"
          ref={modal}
          aria-label="Ícone ampliado"
          onClick={(e) => {
            if (e.target === e.currentTarget) modal.current?.close();
          }}
        >
          <Detalhe selecao={selecao} fechar={() => modal.current?.close()} />
        </dialog>
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Galeria />);
