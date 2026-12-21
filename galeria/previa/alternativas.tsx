import type { ReactNode } from "react";

// Matriz de 40 unidades compartilhada com FarmIcon. Cada vazado usa o
// próprio fundo do controle, inclusive sobre o degradê da navegação.
function Tinta({ d }: { d: string }) {
  return <path d={d} stroke="none" fill="currentColor" fillRule="evenodd" />;
}
function Espelho({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(40 0) scale(-1 1)">{children}</g>
    </>
  );
}

// Testa larga, orelha lateral em ponta, chifre curto e mufla em primeiro plano.
const rebanho = [
  {
    codigo: "R1",
    nome: "Nelore",
    arte: (
      <>
        <path d="M13 28C13 23.8 8.4 22 9.5 16l1.3-5q.4-2.7 4-3.6c3.6-1.9 6.8-1.9 10.4 0q3.6.9 4 3.6l1.3 5c1.1 6-3.5 7.8-3.5 12" />
        <Espelho>
          <Tinta
            d="M15.9 7.6Q8.9 8.3 7.3 1.4C5.9 9.2 10.6 11 13.5 10.7Z
    M11.9 13.5Q7.6 11 .5 13.7q2.7 7.8 9.5 4.5Z
    M12 17.1q2.6-1.6 4.4.7-3.4 2.7-4.4-.7Z"
          />
        </Espelho>
        <path d="M12.2 28.5c1.8-4 13.8-4 15.6 0 2 5-.2 7.8-7.8 7.8s-9.8-2.8-7.8-7.8Z" />
        <Espelho>
          <Tinta d="M14.4 30c.6-1.4 3.5.2 3.6 2.6-3.4 0-4.2-1.4-3.6-2.6Z" />
        </Espelho>
      </>
    ),
  },
  {
    codigo: "R2",
    nome: "Mocho",
    arte: (
      <>
        <path d="M12.6 28.6 9.3 18.3Q8.1 14 11 10.1Q20 .4 29 10q2.9 3.7 1.7 8.3l-3.3 10.3" />
        <Espelho>
          <path d="M10.5 11.7Q7.3 8.5 2 9q-.2 7.8 7.1 8.4" />
          <Tinta d="M11.6 16q2.9-1.9 4.6 1.2-4.1 1.9-4.6-1.2Z" />
        </Espelho>
        <Tinta
          d="M10 30.5Q10 24 15 24q5 1 10 0 5 0 5 6.5 0 4.5-5 5.7-5 1.5-10 0-5-1.2-5-5.7Z
     M13.5 28q3.5-1 4.3 3.5-4.8.3-4.3-3.5Zm13 0q-3.5-1-4.3 3.5 4.8.3 4.3-3.5Z"
        />
      </>
    ),
  },
  {
    codigo: "R3",
    nome: "Chifres",
    arte: (
      <>
        <Espelho>
          <Tinta
            d="M17 9C12 8.8 8.4 6.6 6.4 1.2 4.2 9.5 10.6 13.5 14.4 12Z
     M12 15C6.2 12 3.3 13.1.8 14.3 2.7 19.3 8 21.7 12 18Z"
          />
        </Espelho>
        <Tinta
          d="M9.4 18Q8.4 7 20 6.4 31.6 7 30.6 18c-.4 4.6-3.4 6.9-3.6 9Q20 24 13 27 9.7 22.5 9.4 18Z
     M11.8 16q3.6-2.3 5.2 1.6-4.5 2-5.2-1.6Zm16.4 0q-3.6-2.3-5.2 1.6 4.5 2 5.2-1.6Z
     "
        />
        <path d="M11.4 31.1Q11.4 26 20 26t8.6 5.1q0 5.8-8.6 5.8t-8.6-5.8ZM16.4 31.4l.5.3m6.2 0 .5-.3" />
      </>
    ),
  },
] as const;

const sanidade = [
  {
    codigo: "S1",
    nome: "Proteção",
    arte: (
      <>
        <path d="M6 11q0 19 14 26 14-7 14-26" />
        <Espelho>
          <Tinta
            d="M18 8.9Q7.9 10 4.4 1.7 2.1 13.5 15.6 11.8Z
      M6 12.8Q3 12.4.5 14.4 1.5 20 7 19Z"
          />
        </Espelho>
        <path d="M13.5 10.8Q20 5.4 26.5 10.8" />
        <Tinta d="M17.6 15h4.8v4.6H27v4.8h-4.6V29h-4.8v-4.6H13v-4.8h4.6Z" />
      </>
    ),
  },
  {
    codigo: "S2",
    nome: "Emblema",
    arte: (
      <>
        <path d="M20 2.5Q13 7 5 7v10c0 9 6.6 16.6 15 20.6C28.4 33.6 35 26 35 17V7Q27 7 20 2.5Z" />
        <Tinta
          d="M18 8h4v4h4v4h-4v4h-4v-4h-4v-4h4Z
     M15.4 23q4.6-2.7 9.2 0 2.6-2.9 5-2.4-.6 4.5-5.1 4.8L23 31h-6l-1.5-5.6Q11 25 10.4 20.6q2.4-.5 5 2.4Z"
        />
      </>
    ),
  },
  {
    codigo: "S3",
    nome: "Guarda",
    arte: (
      <>
        <Tinta
          d="M6 11q5-.1 7-2l7-4.4 7 4.4q2 1.9 7 2v5.2Q33 31 20 37 7 31 6 16.2Z
    M17.6 12h4.8v5.4h5.3v4.8h-5.3v5.4h-4.8v-5.4h-5.3v-4.8h5.3Z"
        />
        <Espelho>
          <Tinta
            d="M14 9C9 8 5.5 6.3 4.4 1.2Q1 10.3 9.4 13Z
      M8 14q-4.2-1-7.8 1.3Q2.4 21.4 8.5 20Z"
          />
        </Espelho>
      </>
    ),
  },
] as const;

const reproducao = [
  {
    codigo: "P1",
    nome: "Ao pé",
    arte: (
      <>
        <path d="M4.5 26l.3-6.7C3 14 3 7 10 7l7.7.4Q21 1.6 26.8 7l4 .2 6.5 6.7-.9 3.5-5.1-.3-4.7-3-4.5 3-.1 4.2M18.8 18q-4.7 1.5-10-.5l-.5 8.3" />
        <Tinta d="M27 10q-3.3-5.5-7.7-2.1Q21.5 12 27 10ZM29 8q3-2.1 2.8-5.7 4.5 4.7-1 7.4ZM33.2 16.9l1.2-5.9 3.9 2.7-1 4.3ZM4 10Q1 11 .7 22l2.1-2Z" />
        <Tinta d="M11 28q2-5.8 5-4.8 5 1 8.3 1l7.5-.6q4 .3 4 4.4l-.1 9h-2.4l-1.4-5.8q-5 1.6-10.6 0l-.8 5.8H18l-1.2-8.3-4.9 1.9Z M17 24q-2.8-2.8-5.6-2.3 1 3.9 5.6 2.3Z" />
      </>
    ),
  },
  {
    codigo: "P2",
    nome: "Encontro",
    arte: (
      <>
        <path d="M2 11Q7 6 12 7.5q4-2.3 8.1 1.6l6 9.6c1.8 4.7-4.6 7.5-8 3.5l-5.2-3.1Q10.6 26.6 3 29" />
        <Tinta d="M13 13c-3-1.9-7.3-2.3-11.7.7 3.4 5.6 9.5 4.5 11.7-.7ZM15.4 7.7q5.1-1.9 5.2-6.6 3.9 5.8-1.7 9ZM14 13q3-1 4.5 2.7-4 1-4.5-2.7ZM20.8 23.6q-.1-5 4.6-6.2l1.8 3-2.3 3.8Z" />
        <Tinta d="M38.8 30q-5.6-6.8-11.2-2.8l-8.5 1.4c-1.1 4.6 2.9 6.4 8.1 5.2q3 1.4 3.1 4.5h8.5L36 31Zm-11-1.5 2.3-1.2.8 2.2-2.5.6Z M30 26q2.1-5.9 8.8-4.3-2 5.7-8.8 4.3Z" />
      </>
    ),
  },
  {
    codigo: "P3",
    nome: "Juntos",
    arte: (
      <>
        <Tinta
          d="M1.4 33.5Q3.7 26 2.5 19C1.6 9 4.2 6.8 11 7.5l6.8.4q4.4-7 10 .3l4.3.5 6.6 6.7-.8 4.4-5.7-.4-3.8-2.3-2.4 3H13q-5 .2-6.4 5L5.2 33.5Z
     M26 11q-3-3-7.1-1.5 1.3 4 7.1 1.5ZM30 8.6q2.5-2 2.1-6.2 4.8 4.8 0 8.1ZM30 12h2v2h-2Z"
        />
        <path d="M9.6 36q2-3 1-6-.8-5.9 3.8-5.9l5.6.4q3-2.6 6-.2l5.8 3.7-.6 3.4-6.2-1.5L24 36m.4-6q-3.4 2.5-10.2.9L13 36" />
        <Tinta d="M23.5 25q-3.2-1-5.8 0 3 3.5 5.8 0Z" />
      </>
    ),
  },
] as const;
export const grupos = ["rebanho", "sanidade", "reproducao"] as const;
export type Grupo = (typeof grupos)[number];
export const alternativas = { rebanho, sanidade, reproducao };
export type Selecao = Record<Grupo, 0 | 1 | 2>;
