import React, { useState, useEffect, useRef } from 'react';
import { 
  Bluetooth, 
  BluetoothOff, 
  Battery, 
  Navigation, 
  History, 
  Settings, 
  LogOut, 
  Zap, 
  MapPin,
  Play,
  Square,
  ChevronRight,
  TrendingUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  doc,
  setDoc,
  getDoc
} from 'firebase/firestore';
import { auth, db, signIn, logout } from './firebase';
import { cn } from './lib/utils';
import { ScooterData, Trip, UserProfile, TripPoint } from './types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  LineChart, 
  Line, 
  ResponsiveContainer, 
  YAxis, 
  XAxis, 
  Tooltip 
} from 'recharts';
import { handleFirestoreError, OperationType } from './lib/error-handler';

// --- Components ---

const Gauge = ({ value, max, label, unit, color = "text-blue-500" }: { value: number, max: number, label: string, unit: string, color?: string }) => {
  const percentage = Math.min((value / max) * 100, 100);
  return (
    <div className="relative flex flex-col items-center justify-center p-6 bg-zinc-900/50 rounded-3xl border border-zinc-800 backdrop-blur-sm">
      <div className="relative w-32 h-32">
        <svg className="w-full h-full" viewBox="0 0 100 100">
          <circle
            className="text-zinc-800 stroke-current"
            strokeWidth="8"
            cx="50"
            cy="50"
            r="40"
            fill="transparent"
          ></circle>
          <circle
            className={cn(color, "stroke-current transition-all duration-500 ease-out")}
            strokeWidth="8"
            strokeDasharray={251.2}
            strokeDashoffset={251.2 - (251.2 * percentage) / 100}
            strokeLinecap="round"
            cx="50"
            cy="50"
            r="40"
            fill="transparent"
            transform="rotate(-90 50 50)"
          ></circle>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold tracking-tighter text-white">{value.toFixed(1)}</span>
          <span className="text-[10px] uppercase tracking-widest text-zinc-500 font-medium">{unit}</span>
        </div>
      </div>
      <span className="mt-4 text-xs font-semibold uppercase tracking-widest text-zinc-400">{label}</span>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [scooter, setScooter] = useState<ScooterData>({
    speed: 0,
    battery: 0,
    connected: false
  });
  const [trips, setTrips] = useState<Trip[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [currentTrip, setCurrentTrip] = useState<Partial<Trip> | null>(null);
  const [view, setView] = useState<'dashboard' | 'history' | 'settings'>('dashboard');
  const [simulationMode, setSimulationMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Firestore Connection Test
  useEffect(() => {
    const testConnection = async () => {
      try {
        const { getDocFromServer, doc } = await import('firebase/firestore');
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (err) {
        if (err instanceof Error && err.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
          setError("Erro de conexão com o Firebase. Verifique sua configuração.");
        }
      }
    };
    testConnection();
  }, []);

  // Simulation Interval
  useEffect(() => {
    let interval: any;
    if (simulationMode && scooter.connected) {
      interval = setInterval(() => {
        setScooter(prev => ({
          ...prev,
          speed: Math.max(0, prev.speed + (Math.random() * 4 - 2)),
          battery: Math.max(0, prev.battery - 0.01)
        }));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [simulationMode, scooter.connected]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Ensure user profile exists
        const userRef = doc(db, 'users', u.uid);
        const userSnap = await getDoc(userRef);
        if (!userSnap.exists()) {
          await setDoc(userRef, {
            uid: u.uid,
            email: u.email,
            displayName: u.displayName,
            photoURL: u.photoURL,
            createdAt: serverTimestamp()
          });
        }
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Trips Listener
  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'trips'),
      where('userId', '==', user.uid),
      orderBy('startTime', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const tripData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Trip[];
      setTrips(tripData);
    });
    return unsubscribe;
  }, [user]);

  const connectBluetooth = async () => {
    if (simulationMode) {
      setScooter({
        speed: 0,
        battery: 85,
        connected: true,
        deviceName: "Scooter-SIM-01"
      });
      return;
    }

    try {
      // Web Bluetooth API
      const nav = navigator as any;
      if (!nav.bluetooth) {
        throw new Error("Bluetooth não suportado neste navegador.");
      }
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: ['battery_service'] }],
        optionalServices: ['heart_rate'] // Just as example
      });
      
      setScooter({
        speed: 0,
        battery: 100, // Mock for now as real characteristic reading is complex
        connected: true,
        deviceName: device.name || "Patinete Desconhecido"
      });
    } catch (error) {
      console.error("Bluetooth Error:", error);
      setError("Erro ao conectar Bluetooth. Certifique-se de que seu navegador suporta e que o Bluetooth está ligado.");
    }
  };

  const startTrip = () => {
    setIsRecording(true);
    setCurrentTrip({
      userId: user?.uid,
      startTime: new Date(),
      distance: 0,
      avgSpeed: 0,
      maxSpeed: 0,
      path: []
    });
  };

  const stopTrip = async () => {
    if (!currentTrip || !user) return;
    
    const finalTrip = {
      ...currentTrip,
      endTime: new Date(),
      userId: user.uid,
      startTime: serverTimestamp()
    };

    try {
      await addDoc(collection(db, 'trips'), finalTrip);
      setIsRecording(false);
      setCurrentTrip(null);
      setView('history');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'trips');
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-black text-white">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Zap className="w-12 h-12 text-blue-500" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-black p-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md"
        >
          <div className="mb-8 flex justify-center">
            <div className="relative">
              <div className="absolute -inset-4 rounded-full bg-blue-500/20 blur-2xl"></div>
              <Zap className="relative w-20 h-20 text-blue-500" />
            </div>
          </div>
          <h1 className="mb-4 text-5xl font-black tracking-tighter text-white">VOLTRIDE</h1>
          <p className="mb-8 text-zinc-400">
            Conecte-se ao seu patinete elétrico, monitore sua performance e registre suas aventuras.
          </p>
          <button
            onClick={signIn}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-8 py-4 font-bold text-black transition-transform active:scale-95"
          >
            Começar com Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-black text-white font-sans selection:bg-blue-500/30">
      {/* Error Toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-24 left-6 right-6 z-50 rounded-2xl bg-red-500 p-4 shadow-lg shadow-red-500/20"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white">{error}</p>
              <button onClick={() => setError(null)} className="text-white/80 hover:text-white">
                <Square className="w-4 h-4 rotate-45 fill-white" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/30 p-4 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <Zap className="w-6 h-6 text-blue-500" />
          <span className="text-xl font-black tracking-tighter">VOLTRIDE</span>
        </div>
        <div className="flex items-center gap-4">
          <div className={cn(
            "flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest",
            scooter.connected ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
          )}>
            <div className={cn("h-1.5 w-1.5 rounded-full", scooter.connected ? "bg-green-500 animate-pulse" : "bg-red-500")} />
            {scooter.connected ? "Conectado" : "Desconectado"}
          </div>
          <button onClick={() => setView('settings')} className="text-zinc-400 hover:text-white transition-colors">
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-24">
        <AnimatePresence mode="wait">
          {view === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="p-6 space-y-6"
            >
              {!scooter.connected ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="mb-6 rounded-full bg-zinc-900 p-8 border border-zinc-800">
                    <BluetoothOff className="w-12 h-12 text-zinc-600" />
                  </div>
                  <h2 className="text-2xl font-bold mb-2">Nenhum Dispositivo</h2>
                  <p className="text-zinc-500 mb-8 max-w-xs">Conecte seu patinete via Bluetooth para começar o monitoramento.</p>
                  <button
                    onClick={connectBluetooth}
                    className="flex items-center gap-2 rounded-2xl bg-blue-600 px-8 py-4 font-bold text-white shadow-lg shadow-blue-500/20 transition-transform active:scale-95"
                  >
                    <Bluetooth className="w-5 h-5" />
                    Conectar Patinete
                  </button>
                  <button 
                    onClick={() => {
                      setSimulationMode(true);
                      connectBluetooth();
                    }}
                    className="mt-4 text-xs text-zinc-600 hover:text-zinc-400 underline underline-offset-4"
                  >
                    Ativar Modo Simulação
                  </button>
                </div>
              ) : (
                <>
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 gap-4">
                    <Gauge value={scooter.speed} max={45} label="Velocidade" unit="km/h" color="text-blue-500" />
                    <Gauge value={scooter.battery} max={100} label="Bateria" unit="%" color={scooter.battery < 20 ? "text-red-500" : "text-green-500"} />
                  </div>

                  {/* Device Info */}
                  <div className="rounded-3xl bg-zinc-900/50 border border-zinc-800 p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-500/10 rounded-xl">
                          <Navigation className="w-5 h-5 text-blue-500" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold">{scooter.deviceName}</h3>
                          <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Modelo Standard v2.1</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold">24°C</p>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Motor Temp</p>
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="flex justify-center pt-4">
                    {!isRecording ? (
                      <button
                        onClick={startTrip}
                        className="group relative flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 shadow-2xl shadow-blue-500/40 transition-transform active:scale-90"
                      >
                        <div className="absolute -inset-2 rounded-full border border-blue-500/30 animate-ping opacity-20" />
                        <Play className="w-10 h-10 fill-white text-white" />
                      </button>
                    ) : (
                      <button
                        onClick={stopTrip}
                        className="group relative flex h-24 w-24 items-center justify-center rounded-full bg-red-600 shadow-2xl shadow-red-500/40 transition-transform active:scale-90"
                      >
                        <div className="absolute -inset-2 rounded-full border border-red-500/30 animate-pulse opacity-20" />
                        <Square className="w-10 h-10 fill-white text-white" />
                      </button>
                    )}
                  </div>
                  <p className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                    {isRecording ? "Gravando Viagem..." : "Iniciar Nova Viagem"}
                  </p>
                </>
              )}
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="p-6 space-y-4"
            >
              <h2 className="text-2xl font-black tracking-tighter mb-6">HISTÓRICO</h2>
              {trips.length === 0 ? (
                <div className="py-12 text-center text-zinc-500">
                  <History className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p>Nenhuma viagem registrada ainda.</p>
                </div>
              ) : (
                trips.map((trip) => (
                  <div key={trip.id} className="group rounded-3xl bg-zinc-900/50 border border-zinc-800 p-5 hover:bg-zinc-900 transition-colors">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-zinc-800 rounded-xl">
                          <MapPin className="w-4 h-4 text-zinc-400" />
                        </div>
                        <div>
                          <p className="text-xs font-bold">
                            {trip.startTime?.toDate ? format(trip.startTime.toDate(), "d 'de' MMMM", { locale: ptBR }) : 'Recent'}
                          </p>
                          <p className="text-[10px] text-zinc-500 uppercase tracking-widest">
                            {trip.startTime?.toDate ? format(trip.startTime.toDate(), "HH:mm") : '--:--'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black tracking-tighter">{trip.distance.toFixed(1)} km</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 border-t border-zinc-800 pt-4">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="w-3 h-3 text-blue-500" />
                        <span className="text-[10px] text-zinc-500 uppercase tracking-widest">Média: {trip.avgSpeed} km/h</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Zap className="w-3 h-3 text-yellow-500" />
                        <span className="text-[10px] text-zinc-500 uppercase tracking-widest">Máx: {trip.maxSpeed} km/h</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </motion.div>
          )}

          {view === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="p-6 space-y-8"
            >
              <h2 className="text-2xl font-black tracking-tighter">AJUSTES</h2>
              
              <div className="space-y-4">
                <div className="flex items-center gap-4 rounded-3xl bg-zinc-900/50 border border-zinc-800 p-4">
                  <img src={user.photoURL || ''} alt="" className="w-12 h-12 rounded-2xl border border-zinc-700" />
                  <div className="flex-1">
                    <p className="font-bold">{user.displayName}</p>
                    <p className="text-xs text-zinc-500">{user.email}</p>
                  </div>
                </div>

                <div className="rounded-3xl bg-zinc-900/50 border border-zinc-800 overflow-hidden">
                  <button 
                    onClick={() => setSimulationMode(!simulationMode)}
                    className="flex w-full items-center justify-between p-5 hover:bg-zinc-800 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-purple-500/10 rounded-xl">
                        <Zap className="w-4 h-4 text-purple-500" />
                      </div>
                      <span className="text-sm font-bold">Modo Simulação</span>
                    </div>
                    <div className={cn(
                      "h-5 w-10 rounded-full p-1 transition-colors",
                      simulationMode ? "bg-blue-600" : "bg-zinc-700"
                    )}>
                      <div className={cn(
                        "h-3 w-3 rounded-full bg-white transition-transform",
                        simulationMode ? "translate-x-5" : "translate-x-0"
                      )} />
                    </div>
                  </button>
                  
                  <button 
                    onClick={logout}
                    className="flex w-full items-center gap-3 p-5 text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    <div className="p-2 bg-red-500/10 rounded-xl">
                      <LogOut className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-bold">Sair da Conta</span>
                  </button>
                </div>
              </div>

              <div className="text-center">
                <p className="text-[10px] text-zinc-600 uppercase tracking-widest font-bold">VoltRide v1.0.0</p>
                <p className="text-[10px] text-zinc-700 mt-1">Desenvolvido para entusiastas de mobilidade elétrica.</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 border-t border-zinc-800 bg-black/80 p-4 backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center justify-around">
          <button
            onClick={() => setView('dashboard')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              view === 'dashboard' ? "text-blue-500" : "text-zinc-500"
            )}
          >
            <Zap className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Painel</span>
          </button>
          <button
            onClick={() => setView('history')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              view === 'history' ? "text-blue-500" : "text-zinc-500"
            )}
          >
            <History className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Viagens</span>
          </button>
          <button
            onClick={() => setView('settings')}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors",
              view === 'settings' ? "text-blue-500" : "text-zinc-500"
            )}
          >
            <Settings className="w-6 h-6" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Ajustes</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
