export const COMPANY_NAME = "Agropecuária Vale das Araras";

export function CompanyName() {
  return (
    <span className="brand-type">
      <span className="brand-line">Agropecuária</span>{" "}
      <span className="brand-name">
        Vale <em>das</em> Araras
      </span>
    </span>
  );
}

// O símbolo oficial e as curvas de relevo são elementos independentes.
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <img src="/marca-escura.svg" width="52" height="52" alt="" />
      {!compact && <CompanyName />}
    </span>
  );
}

export function Relief() {
  return (
    <svg
      className="relief"
      aria-hidden="true"
      viewBox="0 0 1000 200"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
    >
      {Array.from({ length: 14 }, (_, i) => (
        <path
          key={i}
          vectorEffect="non-scaling-stroke"
          d={`M-20 ${86 + i * 10} C175 ${183 + i * 6} 322 ${45 + i * 14} 510 ${103 + i * 10} S788 ${149 + i * 7} 1030 ${35 + i * 15}`}
        />
      ))}
    </svg>
  );
}
