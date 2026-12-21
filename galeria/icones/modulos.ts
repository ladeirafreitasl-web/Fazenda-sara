export const modulos = {
  visao: "Visão geral",
  rebanho: "Rebanho",
  reproducao: "Reprodução",
  sanidade: "Sanidade",
  manejo: "Manejo",
  pastagens: "Pastagens",
  estoque: "Estoque",
  financeiro: "Financeiro",
  relatorios: "Relatórios",
  mapas: "Mapas",
  administracao: "Administração",
  configuracoes: "Configurações",
  caderno: "Caderno de campo",
} as const;

export type Modulo = keyof typeof modulos;
export const ids = Object.keys(modulos) as Modulo[];
