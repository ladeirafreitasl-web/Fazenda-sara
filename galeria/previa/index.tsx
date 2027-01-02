import { simulateLots } from "./lotes";
import { InvalidEntry, prepareBatch } from "@/sync/field";
import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/App";
import { Workspace } from "@/features/field/Workspace";
import type { Vault } from "@/data/local/vault";
import { Amostras } from "@/components/FarmIcons";
import { Galeria, anteriores } from "./Galeria";
import { Prova } from "../reproducao/Prova";
import { dados, demoReviews, escopo, sessao, propriedade } from "./dados";

import type { FieldProps } from "@/features/field/shell";
function Campo({ shell }: FieldProps) {
  const interactive = !!import.meta.env.VITE_PREVIA_INTEGRADA;
  const [sample, update] = useState(() =>
    import.meta.env.VITE_COLETIVA
      ? { ...demoReviews(), reviews: [] }
      : interactive
        ? demoReviews()
        : dados,
  );
  const serial = useRef(10000);
  const [online, connect] = useState(true);
  const [aviso, avisar] = useState("");
  const somenteLeitura = () =>
    avisar("Amostra visual. Nenhuma alteração foi salva ou enviada.");
  // Workspace lê o escopo e o rótulo de demonstração. Nem o cofre nem
  // as ações de gravação e sincronização são inicializados nesta prévia.
  return (
    <div
      onSubmitCapture={(e) => {
        if (
          interactive &&
          (e.target as Element).closest(
            ".sync-center, .id-edit, .animal-form, .profile-weighing, .weighing-form, .lot-change, .lot-create",
          )
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        somenteLeitura();
      }}
    >
      <Workspace
        shell={shell}
        initialArea={
          import.meta.env.VITE_PREVIA_LOTES && location.hash !== "#campo"
            ? "Lotes"
            : "Rebanho"
        }
        vault={
          {
            scope: escopo,
            timeZone: "America/Sao_Paulo",
            id: "DEMONSTRAÇÃO",
            expires: Date.now() + 86400000,
          } as Vault
        }
        data={sample}
        simulation={
          !interactive
            ? undefined
            : {
                online,
                simulate(entries) {
                  const next = structuredClone(sample);
                  // O HTML funciona também sem crypto.randomUUID em origens de avaliação.
                  const exampleId = () =>
                    "00000000-0000-4000-8000-" +
                    String(serial.current++).padStart(12, "0");
                  try {
                    prepareBatch(next, escopo, entries, exampleId);
                  } catch (error) {
                    avisar(
                      error instanceof InvalidEntry
                        ? error.message
                        : "Confira os campos da simulação.",
                    );
                    return false;
                  }
                  update(next);
                  return true;
                },
                reset() {
                  update(demoReviews());
                  connect(true);
                  avisar("");
                },
                toggle() {
                  connect(!online);
                  avisar("");
                },
                sync() {
                  if (!online) return;
                  update(simulateLots(sample));
                  avisar(
                    "Conferência simulada. Nenhum dado saiu deste arquivo.",
                  );
                },
                decide(item, note) {
                  if (!online) return;
                  update({
                    ...sample,
                    reviews: sample.reviews?.map((r) =>
                      r === item
                        ? {
                            ...r,
                            decision: {
                              by: escopo.actor_id,
                              at: new Date().toISOString(),
                              seq: sample.base.seq,
                              note,
                            },
                          }
                        : r,
                    ),
                  });
                  avisar(
                    "Decisão simulada. A proposta original está em Decisões registradas.",
                  );
                },
              }
        }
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
  const [anterior, trocar] = useState(false);
  const [campo, setCampo] = useState(
    location.hash === "#campo" ||
      (!!import.meta.env.VITE_PREVIA_LOTES && location.hash !== "#painel"),
  );
  useEffect(() => {
    const route = () => {
      setCampo(
        location.hash === "#campo" ||
          (!!import.meta.env.VITE_PREVIA_LOTES && location.hash !== "#painel"),
      );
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
  const tela = campo ? <Campo /> : <App Field={Campo} preview />;
  if (import.meta.env.VITE_PREVIA_FINAL) {
    if (!campo) return tela;
    return (
      <>
        <div className="fita-085">
          <a href="#painel">Voltar ao painel</a>
          <span>Demonstração · somente leitura</span>
        </div>
        {tela}
      </>
    );
  }
  if (import.meta.env.VITE_PROVA_REPRODUCAO)
    return <Prova campo={campo}>{tela}</Prova>;
  return (
    <>
      <Galeria campo={campo} anterior={anterior} trocar={trocar} />
      <Amostras.Provider value={anterior ? anteriores : {}}>
        {tela}
      </Amostras.Provider>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  import.meta.env.VITE_PREVIA_INTEGRADA ? (
    <App Field={Campo} preview />
  ) : (
    <Previa />
  ),
);
