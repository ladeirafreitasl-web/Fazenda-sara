import { useState, useEffect, type FormEvent } from "react";
import { Check, Plus, Trash2, FolderOpen } from "lucide-react";
import { LandMap, OverviewIcon } from "@/components/FarmIcons";
import {
  farmSchema,
  saveFarmSchema,
  unitTypes,
  type Farm as FarmInfo,
  type FarmDetail,
} from "../../domain/farm";
import type { Session } from "../../domain/field";
import { request } from "./api";

const empty: FarmDetail = {
  managers: "",
  location: "",
  area: "",
  productive: "",
  production: "",
  capacity: "",
  notes: "",
  units: [],
  documents: [],
};
export function Farm({
  session,
  p,
  rename,
}: {
  session: Session;
  p: string;
  rename: (name: string) => void;
}) {
  const [farm, setFarm] = useState<FarmInfo>();
  const [detail, setDetail] = useState(empty);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    request("farm", { p }, session)
      .then((value) => {
        const result = farmSchema.parse(value);
        if (live) {
          setFarm(result);
          setDetail(result.detail ?? empty);
        }
      })
      .catch(() => {
        if (live)
          setMessage(
            "Não foi possível abrir a configuração. Confira a conexão e a sessão.",
          );
      });
    return () => {
      live = false;
    };
  }, [session, p]);
  function field(
    k: Exclude<keyof FarmDetail, "documents" | "units">,
    label: string,
    numeric = false,
  ) {
    return (
      <label>
        {label}
        <input
          value={detail[k]}
          maxLength={numeric ? 13 : 2000}
          inputMode={numeric ? "decimal" : "text"}
          onChange={(e) =>
            setDetail({
              ...detail,
              [k]: numeric ? e.target.value.replace(",", ".") : e.target.value,
            })
          }
        />
      </label>
    );
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = saveFarmSchema.safeParse({
      p,
      expected: farm?.version,
      farm_name: new FormData(e.currentTarget).get("name"),
      detail,
    });
    if (!parsed.success) {
      setMessage(
        "Confira as áreas e capacidades. Use valores positivos com até três casas decimais. A área produtiva deve caber na área total.",
      );
      return;
    }
    setBusy(true);
    try {
      const result = farmSchema.parse(
        await request("farm/update", parsed.data, session),
      );
      setFarm(result);
      setDetail(result.detail ?? empty);
      rename(result.name);
      setMessage("Configuração salva e conferida no servidor.");
    } catch {
      setMessage(
        "Alterações sem confirmação. Verifique a conexão, a versão da ficha e o segundo fator recente.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!farm)
    return (
      <p
        role="status"
        className="notice"
        data-tone={message ? "danger" : undefined}
      >
        {message || "Consultando a propriedade…"}
      </p>
    );
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="space-y-5">
        <section className="sheet">
          <h2>
            <OverviewIcon />
            Dados da propriedade
          </h2>
          <div className="fields">
            <label>
              Nome da propriedade
              <input
                required
                name="name"
                maxLength={160}
                defaultValue={farm.name}
              />
            </label>
            <label>
              Proprietária
              <input value={farm.owner} readOnly />
            </label>
            {field("managers", "Responsáveis")}
            {field("location", "Localização")}
            {field("production", "Sistema de produção")}
            {field("area", "Área total (ha)", true)}
            {field("productive", "Área produtiva (ha)", true)}
            {field("capacity", "Capacidade de lotação (UA)", true)}
          </div>
          <small>
            A titularidade está ligada à conta administradora. Os nomes de
            responsáveis são informativos e não concedem acesso.
          </small>
        </section>
        <section className="sheet">
          <h2>
            <LandMap />
            Divisões e instalações
          </h2>
          {detail.units.map((u, i) => {
            const change = (patch: Partial<typeof u>) =>
              setDetail({
                ...detail,
                units: detail.units.map((item, j) =>
                  j === i ? { ...item, ...patch } : item,
                ),
              });
            return (
              <div key={i} className="unit">
                <label>
                  Tipo
                  <select
                    value={u.kind}
                    onChange={(e) =>
                      change({ kind: e.target.value as typeof u.kind })
                    }
                  >
                    {unitTypes.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Nome
                  <input
                    value={u.name}
                    required
                    maxLength={100}
                    onChange={(e) => change({ name: e.target.value })}
                  />
                </label>
                <label>
                  Área (ha)
                  <input
                    value={u.area}
                    inputMode="decimal"
                    onChange={(e) =>
                      change({ area: e.target.value.replace(",", ".") })
                    }
                  />
                </label>
                <label>
                  Lotação (UA)
                  <input
                    value={u.capacity}
                    inputMode="decimal"
                    onChange={(e) =>
                      change({ capacity: e.target.value.replace(",", ".") })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="critical"
                  aria-label={"Remover divisão " + (i + 1)}
                  onClick={() =>
                    setDetail({
                      ...detail,
                      units: detail.units.filter((_, j) => i !== j),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            );
          })}
          <button
            className="outline"
            type="button"
            onClick={() =>
              setDetail({
                ...detail,
                units: [
                  ...detail.units,
                  { kind: "Divisão", name: "", area: "", capacity: "" },
                ],
              })
            }
          >
            <Plus />
            Adicionar área ou instalação
          </button>
        </section>
        <section className="sheet">
          <h2>
            <FolderOpen />
            Observações e documentos
          </h2>
          <label>
            Observações
            <textarea
              rows={3}
              maxLength={2000}
              value={detail.notes}
              onChange={(e) => setDetail({ ...detail, notes: e.target.value })}
            />
          </label>
          {detail.documents.map((value, i) => (
            <div key={i} className="actions">
              <label className="grow">
                Referência do documento
                <input
                  required
                  maxLength={200}
                  value={value}
                  onChange={(e) =>
                    setDetail({
                      ...detail,
                      documents: detail.documents.map((t, j) =>
                        j === i ? e.target.value : t,
                      ),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="critical"
                aria-label={"Remover referência " + (i + 1)}
                onClick={() =>
                  setDetail({
                    ...detail,
                    documents: detail.documents.filter((_, j) => i !== j),
                  })
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
          <button
            className="outline"
            type="button"
            onClick={() =>
              setDetail({ ...detail, documents: [...detail.documents, ""] })
            }
          >
            <Plus />
            Adicionar referência
          </button>
          <small>
            Registre o título ou a localização no arquivo físico. O envio de
            arquivos privados ainda não está disponível.
          </small>
        </section>
        <p>
          Salvar exige conexão e segundo fator verificado nos últimos dez
          minutos.
        </p>
        <button className="primary">
          <Check />
          Salvar configuração
        </button>
      </fieldset>
      <p role="status" className="mt-3 notice empty:hidden">
        {message}
      </p>
    </form>
  );
}
