import { Check, Menu } from "lucide-react";
import { Amostras, FarmIcon, tamanhoMenu } from "@/components/FarmIcons";
import { modulos } from "../icones/modulos";
import { alternativas, grupos, type Grupo, type Selecao } from "./alternativas";

export function combinacao(selecao: Selecao) {
  return grupos.map((g) => alternativas[g][selecao[g]].codigo).join(" · ");
}

interface Props {
  selecao: Selecao;
  escolher: (g: Grupo, indice: Selecao[Grupo]) => void;
  campo: boolean;
  fechar: () => void;
}
export function Escolhas({ selecao, escolher, campo, fechar }: Props) {
  function mostrarMenu() {
    fechar();
    // Aciona o mesmo controle que abre o menu no telefone ou expande a barra no computador.
    const botao = document.querySelector<HTMLButtonElement>(
      window.matchMedia("(width < 1024px)").matches
        ? 'button[aria-label="Abrir menu"]'
        : 'button[aria-label="Expandir menu"]',
    );
    botao?.click();
  }
  return (
    <>
      <div className="opcoes-085">
        <p>
          Escolha um desenho por módulo. A faixa preta mostra o tamanho do menu
          ({tamanhoMenu} px).
        </p>
        {grupos.map((g) => (
          <section key={g} aria-label={modulos[g]}>
            <h2>{modulos[g]}</h2>
            <div className="alternativas-085">
              {([0, 1, 2] as const).map((i) => {
                const op = alternativas[g][i];
                const ativo = selecao[g] === i;
                return (
                  <button
                    key={op.codigo}
                    type="button"
                    aria-label={modulos[g] + " " + op.codigo + " · " + op.nome}
                    aria-pressed={ativo}
                    onClick={() => escolher(g, i)}
                  >
                    <Amostras.Provider value={{ [g]: op }}>
                      <span className="ampliado-085">
                        <FarmIcon motivo={g} size={80} />
                        <span>
                          <strong>{op.codigo}</strong> {op.nome}
                        </span>
                        {ativo && (
                          <Check
                            className="escolha-085"
                            aria-hidden="true"
                            size={18}
                            strokeWidth={3}
                          />
                        )}
                      </span>
                      <span className="real-085">
                        <FarmIcon motivo={g} size={tamanhoMenu} />
                        <span>{modulos[g]}</span>
                      </span>
                    </Amostras.Provider>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <footer className="resultado-085">
        <output aria-label="Combinação em teste">{combinacao(selecao)}</output>
        <button type="button" onClick={campo ? fechar : mostrarMenu}>
          {!campo && <Menu size={18} aria-hidden="true" />}
          {campo ? "Ver no caderno" : "Ver no menu"}
        </button>
      </footer>
    </>
  );
}
