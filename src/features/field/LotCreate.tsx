import { Plus } from "lucide-react";
import type { Save } from "./AnimalForm";
export function LotCreate({
  total,
  save,
  busy,
}: {
  total: number;
  save: Save;
  busy: boolean;
}) {
  return (
    <details className="sheet lot-create" open={!total || undefined}>
      <summary>
        <Plus /> Novo lote
      </summary>
      <form
        className="actions"
        key={total}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          save([
            {
              kind: "lots",
              code: String(f.get("code")).trim().toUpperCase(),
              name: String(f.get("name")).trim(),
            },
          ]);
        }}
      >
        <label>
          Código
          <input name="code" maxLength={32} required />
        </label>
        <label className="grow">
          Nome do lote
          <input name="name" maxLength={100} required />
        </label>
        <button className="primary" disabled={busy}>
          <Plus />
          Criar lote
        </button>
      </form>
    </details>
  );
}
