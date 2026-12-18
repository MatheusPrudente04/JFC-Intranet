import { lazy, Suspense, useState } from "react";
import LoginCard from "./LoginCard";
import { useLiveWeather } from "./weather";

const Plantation3D = lazy(() => import("./farm/Plantation3D"));

export default function App() {
  // clima em tempo real (Open-Meteo) da localizacao do usuario
  const { weather, locationStatus } = useLiveWeather();
  const [isPlaying, setIsPlaying] = useState(false);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0d1a14] font-sans">
      <Suspense
        fallback={
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#2f78cf] to-[#a9d0ee]"
            aria-hidden="true"
          />
        }
      >
        <Plantation3D weather={weather} isPlaying={isPlaying} />
      </Suspense>

      <div className="absolute right-4 top-4 z-20 flex max-w-[calc(100%-2rem)] flex-col items-end gap-2 sm:right-6 sm:top-6">
        {locationStatus === "requesting" && (
          <p role="status" className="rounded-lg bg-[#111827]/80 px-3 py-2 text-right text-xs text-white">
            Obtendo localização...
          </p>
        )}
        {locationStatus === "denied" && (
          <p role="status" className="max-w-64 rounded-lg bg-[#111827]/80 px-3 py-2 text-right text-xs text-white">
            Permita o acesso à localização nas configurações do navegador.
          </p>
        )}
        {locationStatus === "unavailable" && (
          <p role="status" className="max-w-64 rounded-lg bg-[#111827]/80 px-3 py-2 text-right text-xs text-white">
            Não foi possível obter sua localização. Verifique a permissão e use HTTPS.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => setIsPlaying((playing) => !playing)}
        className="absolute left-4 top-4 z-30 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#12251d]/65 px-3.5 py-2 text-xs font-medium tracking-tight text-white/90 shadow-md shadow-black/10 backdrop-blur-md transition duration-200 hover:border-white/25 hover:bg-[#12251d]/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70 sm:left-6 sm:top-6"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-emerald-300">
          {isPlaying ? (
            <path d="M4 2.5A1.5 1.5 0 0 1 5.5 4v8A1.5 1.5 0 0 1 4 13.5 1.5 1.5 0 0 1 2.5 12V4A1.5 1.5 0 0 1 4 2.5m8 0A1.5 1.5 0 0 1 13.5 4v8a1.5 1.5 0 0 1-3 0V4A1.5 1.5 0 0 1 12 2.5" />
          ) : (
            <path d="M3 2.5a.5.5 0 0 1 .76-.43l9 5.5a.5.5 0 0 1 0 .86l-9 5.5A.5.5 0 0 1 3 13.5z" />
          )}
        </svg>
        {isPlaying ? "Pausar animação" : "Iniciar animação"}
      </button>

      <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
        <LoginCard />
      </div>
    </div>
  );
}
