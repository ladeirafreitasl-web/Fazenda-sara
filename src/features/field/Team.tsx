import { useState } from "react";
import type { z } from "zod";
import { Card, CardTitle } from "../../components/ui/card";
import { teamSchema, type Session } from "../../domain/field";
import { request } from "./api";

const labels: Record<string, string> = {
  animals: "Animais",
  weights: "Pesagens",
  lots: "Lotes",
  close: "encerrar",
  reopen: "reativar",
  movements: "Movimentações",
  identifications: "Identificações",
  read: "consultar",
  edit: "editar ficha",
  exit: "registrar saída",
  create: "cadastrar",
  offline: "usar offline",
};
export function Team({ session, p }: { session: Session; p: string }) {
  const [team, setTeam] = useState<z.infer<typeof teamSchema>>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load(change?: object) {
    setBusy(true);
    try {
      setTeam(
        teamSchema.parse(
          await request(
            change ? "team/update" : "team",
            { p, ...change },
            session,
          ),
        ),
      );
      setMessage(change ? "Acesso atualizado." : "");
    } catch {
      setTeam(undefined);
      setMessage(
        "Confira o vínculo e entre novamente como titular com o segundo fator.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-4 p-6">
      <CardTitle>Equipe</CardTitle>
      <p>
        Para administrar acessos, entre com o segundo fator nos últimos dez
        minutos. Suspender um vínculo revoga todas as suas permissões.
      </p>
      <button type="button" disabled={busy} onClick={() => void load()}>
        Consultar funcionários
      </button>
      <p
        role="status"
        className="notice empty:hidden"
        data-tone={team ? "success" : "danger"}
      >
        {message}
      </p>
      {team && !team.members.length && <p>Nenhum funcionário vinculado.</p>}
      {team?.members.map((member) => (
        <form
          className="space-y-4 border-t pt-4"
          key={member.id + member.revision}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const enabled = data.has("enabled");
            void load({
              member: member.id,
              revision: member.revision,
              enabled,
              capabilities: enabled ? data.getAll("capabilities") : [],
            });
          }}
        >
          <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-3 font-semibold">{member.name}</legend>
            <label className="col-span-full">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={member.active}
              />{" "}
              Vínculo ativo
            </label>
            {team.catalog.map((right) => (
              <label key={right}>
                <input
                  type="checkbox"
                  name="capabilities"
                  value={right}
                  defaultChecked={member.permissions.includes(right)}
                />{" "}
                {right === "lots.edit"
                  ? "Lotes · editar"
                  : right
                      .split(".")
                      .map((part) => labels[part])
                      .join(" · ")}
              </label>
            ))}
          </fieldset>
          <button disabled={busy}>Salvar permissões</button>
        </form>
      ))}
    </Card>
  );
}
