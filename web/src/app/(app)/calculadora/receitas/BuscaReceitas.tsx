"use client";

export function BuscaReceitas() {
  function aoDigitar(e: React.ChangeEvent<HTMLInputElement>) {
    const termo = e.target.value.trim().toLowerCase();
    document.querySelectorAll<HTMLElement>("[data-receita-nome]").forEach((el) => {
      const nome = el.dataset.receitaNome ?? "";
      el.style.display = nome.includes(termo) ? "" : "none";
    });
  }

  return (
    <input
      type="text"
      onChange={aoDigitar}
      placeholder="Buscar receita pelo nome..."
      className="w-full rounded-full border border-borda bg-painel-claro px-4 py-2 text-sm text-texto focus:outline-none focus:ring-2 focus:ring-terracota/40"
    />
  );
}
