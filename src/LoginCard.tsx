import { useState, type FormEvent } from "react";

const LOGO = "https://grupojfc.com.br/wp-content/uploads/2023/04/logo_site_ok.svg";

export default function LoginCard({
  onSubmit,
  onBack,
}: {
  /** conecte aqui a sua autenticação; deve retornar uma Promise */
  onSubmit?: (login: string, senha: string) => Promise<void> | void;
  onBack?: () => void;
}) {
  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [logoOk, setLogoOk] = useState(true);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!login.trim() || !senha) {
      setError("Informe seu login e sua senha para continuar.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await onSubmit?.(login.trim(), senha);
    } catch {
      setError("Não foi possível entrar. Verifique suas credenciais.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="relative my-auto w-full max-w-[520px] overflow-hidden rounded-[24px] border border-white/20 bg-[#111827]/45 shadow-[0_30px_90px_-18px_rgba(0,0,0,0.78)] backdrop-blur-1x1">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.07] via-transparent to-black/20" />

      <div className="relative px-7 pb-7 pt-8 sm:px-12 sm:pb-9 sm:pt-10">
        {/* <div className="mb-5 flex h-[12px] items-center justify-center">
          {logoOk ? (
            <img
              src={LOGO}
              alt="Grupo JFC"
              className="h-[50px] w-auto select-none rounded-lg bg-white/90 px-3 py-1"
              draggable={false}
              onError={() => setLogoOk(false)}
            />
          ) : (
            <span className="text-2xl font-extrabold tracking-tight text-white">Grupo JFC</span>
          )}
        </div> */}

        <h1 className="mt-3 text-center text-[38px] font-sans leading-[1.02] tracking-[-0.04em] text-white sm:text-[40px]">
          Grupo Campanha JFC
        </h1>
        <p className="mt-3 text-center text-[14px] leading-relaxed text-white/65">
          Acesso para Admin, RH e demais áreas autorizadas.
        </p>

        <label htmlFor="login" className="mt-8 block text-sm font-medium text-white/85">
          Login
        </label>
        <input
          id="login"
          type="text"
          autoComplete="username"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          placeholder="Email ou usuário"
          className="mt-2 h-[54px] w-full rounded-xl border border-white/10 bg-white/[0.07] px-4 text-[15px] text-white shadow-inner shadow-black/10 outline-none transition placeholder:text-white/45 focus:border-white/70 focus:bg-white/[0.24] focus:backdrop-blur-md focus:ring-4 focus:ring-white/20 focus:shadow-[0_0_18px_rgba(255,255,255,0.22)]"
        />

        <label htmlFor="senha" className="mt-5 block text-sm font-medium text-white/85">
          Senha
        </label>
        <div className="relative mt-2">
          <input
            id="senha"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="Digite sua senha"
            className="h-[54px] w-full rounded-xl border border-white/10 bg-white/[0.07] pl-4 pr-28 text-[15px] text-white shadow-inner shadow-black/10 outline-none transition placeholder:text-white/45 focus:border-white/70 focus:bg-white/[0.24] focus:backdrop-blur-md focus:ring-4 focus:ring-white/20 focus:shadow-[0_0_18px_rgba(255,255,255,0.22)]"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute inset-y-0 right-5 text-sm font-bold text-white/55 transition hover:text-white">
            {show ? "Ocultar" : "Mostrar"}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-300/70 bg-red-950/85 px-4 py-2.5 text-sm font-semibold text-[#ff5668] shadow-[0_0_24px_rgba(255,24,48,0.55),inset_0_0_18px_rgba(255,24,48,0.12)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-7 flex h-14 w-full items-center justify-center gap-4 rounded-xl bg-[#047606] text-[15px] font-bold text-white shadow-[0_14px_32px_-10px_rgba(48, 255, 30, 0.635)] transition hover:bg-[#30ff1ea2] active:scale-[0.99] disabled:opacity-7 0">
          {loading ? "Entrando..." : "Entrar"}
          {!loading && (
            
              <path d="M7 17L17 7M8 7h9v9" />
          )}
        </button>

        <p className="mt-4 text-center text-[12px] text-white/45">
          Entre com suas credenciais corporativas. O acesso será direcionado ao seu painel.
        </p>

      </div>
    </form>
  );
}
