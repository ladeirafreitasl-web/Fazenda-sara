// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { variantes } from "../galeria/reproducao/variantes";
import { Amostras, Breeding, tamanhoMenu } from "../src/components/FarmIcons";

it("usa a opção C de Reprodução sem o seletor da galeria", () => {
  const aprovada = variantes.find((v) => v.codigo === "C");
  expect(aprovada).toBeDefined();
  const { container, unmount } = render(
    <>
      <Breeding />
      <Breeding size={tamanhoMenu} />
      <Amostras.Provider value={{ reproducao: aprovada }}>
        <Breeding size={tamanhoMenu} />
      </Amostras.Provider>
    </>,
  );
  const [ficha, menu, referencia] = container.querySelectorAll("svg");
  expect(referencia.dataset.amostra).toBe("C");
  expect(menu.getAttribute("width")).toBe("28");
  for (const icone of [ficha, menu]) {
    expect(icone.dataset.amostra).toBeUndefined();
    expect(icone.innerHTML).toBe(referencia.innerHTML);
  }
  unmount();
});
