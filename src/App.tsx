import { lazy, Suspense } from "react";
import LoginCard from "./LoginCard";
import { useLiveWeather } from "./weather";

const Plantation3D = lazy(() => import("./farm/Plantation3D"));

export default function App() {
  // clima em tempo real (Open-Meteo) da localizacao do usuario
  const { weather, locationStatus } = useLiveWeather();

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
        <Plantation3D weather={weather} />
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

      <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
        <LoginCard />
      </div>
    </div>
  );
}
