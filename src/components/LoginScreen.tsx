"use client";
import { useState } from "react";
import dynamic from "next/dynamic";

const Plantation3D = dynamic(() => import("@/components/plantation/Plantation3D"), { ssr: false });

export default function LoginScreen() {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!login || !senha) return;
    setLoading(true);
    // TODO: chamar a autenticação corporativa aqui (API, SSO, etc.)
    setTimeout(() => setLoading(false), 1500);
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0a1420] font-sans">
      {/* A fazenda viva (clima real) é o fundo inteiro */}
      <Plantation3D height="100%" />

      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-y-auto p-4 sm:justify-end sm:pr-[7vw]">
        <form
          onSubmit={submit}
          className="pointer-events-auto relative my-auto w-full max-w-[560px] overflow-hidden rounded-[28px] border border-white/60 bg-[#f4f5f0] px-7 pb-8 pt-7 shadow-[0_30px_80px_rgba(5,20,10,0.45)] sm:px-[56px] sm:pb-10"
        >
          {/* faixa inclinada do topo */}
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[128px] bg-[#fffdf7]"
            style={{ clipPath: "polygon(0 0, 100% 0, 100% 84%, 0 64%)" }}
          />

          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Grupo JFC" className="h-[58px] w-auto" />

            <p className="mt-7 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#5b8a3c]">Acesso seguro</p>
            <h1 className="mt-2 text-[40px] font-semibold leading-[1.02] tracking-[-0.045em] text-[#1d3827] sm:text-[48px]">
              Login Corporativo
            </h1>
            <p className="mt-3 text-[15px] leading-snug text-[#6b756d]">Acesso para Admin, RH e demais áreas autorizadas.</p>

            <label htmlFor="login" className="mt-8 block text-sm font-bold text-[#1d3827]">
              Login
            </label>
            <input
              id="login"
              type="text"
              autoComplete="username"
              required
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              className="mt-2 h-14 w-full rounded-2xl border border-[#dedfd5] bg-white px-4 text-[15px] text-[#1d3827] outline-none transition focus:border-[#2e5339] focus:ring-4 focus:ring-[#2e5339]/10"
            />

            <label htmlFor="senha" className="mt-5 block text-sm font-bold text-[#1d3827]">
              Senha
            </label>
            <div className="relative mt-2">
              <input
                id="senha"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="h-14 w-full rounded-2xl border border-[#dedfd5] bg-white py-0 pl-4 pr-24 text-[15px] text-[#1d3827] outline-none transition focus:border-[#2e5339] focus:ring-4 focus:ring-[#2e5339]/10"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#5b7a46] hover:text-[#2e5339]"
              >
                {show ? "Ocultar" : "Mostrar"}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-6 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[#2e5339] text-[15px] font-bold text-white shadow-[0_12px_24px_rgba(46,83,57,0.35)] transition hover:bg-[#264630] disabled:opacity-70"
            >
              {loading ? "Entrando..." : "Entrar"}
              {!loading && <span aria-hidden></span>}
            </button>

            <p className="mt-4 text-center text-[13px] text-[#6b756d]">
              Entre com suas credenciais corporativas. O acesso será direcionado ao seu painel.
            </p>

            <a href="https://grupojfc.com.br" className="mt-6 inline-block text-[13px] text-[#6b756d] hover:text-[#2e5339]">
              ← Voltar ao início
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
