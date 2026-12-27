import { commandSchema } from "@/domain/field";
import { projection } from "@/sync/field";
import { useState, useEffect } from "react";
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
    interactive ? demoReviews() : dados,
  );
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
          (e.target as Element).closest(".sync-center, .id-edit")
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
                identify(entries) {
                  const entry = entries[0];
                  if (entry.kind !== "identifications") return somenteLeitura();
                  const { kind, ...detail } = entry;
                  const { actor_id, device_id, access_revision, property_id } =
                    escopo;
                  const current = projection(sample).animals.find(
                    (a) => a.id === detail.animal_id,
                  );
                  if (!current) return;
                  const n = sample.outbox.length;
                  const exampleId = (i: number) =>
                    "00000000-0000-4000-8000-" +
                    String(10000 + i).padStart(12, "0");
                  const prior = [...sample.outbox]
                    .reverse()
                    .find(
                      (c) =>
                        "animal_id" in c.data &&
                        c.data.animal_id === detail.animal_id,
                    );
                  const cmd = commandSchema.parse({
                    actor_id,
                    device_id,
                    access_revision,
                    property_id,
                    kind,
                    schema_version: 1,
                    op_id: exampleId(n * 2),
                    depends_on: prior?.op_id ?? null,
                    occurred_at: new Date().toISOString(),
                    data: {
                      ...detail,
                      base_version: current.version,
                      id: exampleId(n * 2 + 1),
                    },
                  });
                  update({ ...sample, outbox: [...sample.outbox, cmd] });
                  avisar(
                    "Simulação local. Recarregue a página para restaurar as identificações.",
                  );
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
                  update({ ...sample, lastSync: Date.now() });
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
