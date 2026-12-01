import Plantation3D from "./farm/Plantation3D";
import LoginCard from "./LoginCard";
import { useLiveWeather } from "./weather";

export default function App() {
  // clima em tempo real (Open-Meteo) da localizacao do usuario
  const weather = useLiveWeather();

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0d1a14] font-sans">
      <Plantation3D weather={weather} />

      <div className="absolute inset-0 z-10 flex items-center justify-center overflow-y-auto p-4 sm:p-6">
        <LoginCard />
      </div>
    </div>
  );
}
