import { useState, useEffect } from 'react';
import { auth, db, googleProvider, isConfigReady, handleFirestoreError, OperationType } from './lib/firebase';
import { signInWithPopup, signOut, onAuthStateChanged, signInAnonymously, User } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { SnapFeed } from './components/SnapFeed';
import { SnapCamera } from './components/SnapCamera';
import { OnlineSidebar } from './components/OnlineSidebar';
import { MockConfigHelper } from './components/MockConfigHelper';
import { Ghost, LogOut, Camera, HelpCircle, LogIn, Sparkles, UserCheck, Smartphone, Coffee } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const SNAPSPACE_DEMO_AVATARS = [
  { name: '🐈 SnapCat', photo: 'https://images.unsplash.com/photo-1533738363-b7f9aef128ce?w=150&h=150&fit=crop&q=80' },
  { name: '🦁 CyberLion', photo: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=150&h=150&fit=crop&q=80' },
  { name: '🦊 PixelFox', photo: 'https://images.unsplash.com/photo-1474447976065-67d23accb1a3?w=150&h=150&fit=crop&q=80' },
  { name: '🐼 ZenPanda', photo: 'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?w=150&h=150&fit=crop&q=80' },
];

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [selectedDemoAvatar, setSelectedDemoAvatar] = useState(SNAPSPACE_DEMO_AVATARS[0]);
  const [customUsername, setCustomUsername] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Authenticate monitor loop
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setIsAuthLoading(false);

      if (user) {
        // Automatically sync online footprint to Firestore user collection
        try {
          const userRef = doc(db, 'users', user.uid);
          await setDoc(userRef, {
            displayName: user.displayName || 'Gamer',
            email: user.email || `${user.uid}@snapspace.app`,
            photoURL: user.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop',
            status: 'online',
            lastSeen: serverTimestamp(),
          }, { merge: true });
        } catch (error) {
          console.warn("Firestore user sync ignored (Expected behavior before real db provisioned):", error);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  // Standard Google Provider Authentication setup
  const handleGoogleLogin = async () => {
    setLoginError(null);
    try {
      if (!isConfigReady) {
        throw new Error("Pristine Firebase client is not configured yet. Please complete the setup using 'Set up Firebase' option on the workspace sidebar or use Demo Quick Login below!");
      }
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.warn("Google authentication warning:", err.message);
      setLoginError(err.message || String(err));
    }
  };

  // Demo Sandbox/Anonymous login with funny avatars
  const handleDemoLogin = async () => {
    setLoginError(null);
    try {
      const username = customUsername.trim() || selectedDemoAvatar.name;
      
      // We log in anonymously using Firebase
      const anonResult = await signInAnonymously(auth);
      
      // Set custom display profiles directly in firestore user record
      const userRef = doc(db, 'users', anonResult.user.uid);
      await setDoc(userRef, {
        displayName: username,
        email: `${anonResult.user.uid}@sandbox.snapspace.app`,
        photoURL: selectedDemoAvatar.photo,
        status: 'online',
        lastSeen: serverTimestamp(),
      });

      // Force mock user info injection into the anonymous user object
      // (For firebase local representation, Firestore triggers the source-of-truth)
    } catch (err: any) {
      // Fallback: If Firebase Anonymous auth itself is not activated, let's create a local mock user state so they can use the app seamlessly!
      console.warn("Anonymous auth failed, fallback to local simulator session:", err);
      
      // Fabricate user mock state
      const username = customUsername.trim() || selectedDemoAvatar.name;
      const fakeUser = {
        uid: 'mock_uid_' + Date.now(),
        displayName: username,
        email: 'tester@sandbox.app',
        photoURL: selectedDemoAvatar.photo,
        emailVerified: true,
      } as unknown as User;
      
      setCurrentUser(fakeUser);
      setIsAuthLoading(false);
    }
  };

  // Log out session
  const handleLogout = async () => {
    try {
      if (currentUser && !currentUser.uid.startsWith('mock_uid_')) {
        // update status to offline
        try {
          const userRef = doc(db, 'users', currentUser.uid);
          await setDoc(userRef, { status: 'offline', lastSeen: serverTimestamp() }, { merge: true });
        } catch (e) {}
      }
      await signOut(auth);
    } catch (err) {
      console.error(err);
    }
    setCurrentUser(null);
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white font-sans flex flex-col selection:bg-yellow-400 selection:text-slate-950">
      
      {/* Visual Workspace Firebase readiness helper */}
      <MockConfigHelper />

      <AnimatePresence>
        {isAuthLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-black">
            <div className="relative">
              {/* Outer pulsing ring */}
              <div className="absolute inset-x-0 w-24 h-24 bg-yellow-400/20 blur-xl rounded-full animate-pulse" />
              <div className="bg-[#FFFC00] w-18 h-18 rounded-3xl flex items-center justify-center shadow-lg transform -rotate-12 animate-spin-slow">
                <Ghost className="w-10 h-10 text-slate-950 fill-slate-950" />
              </div>
            </div>
            <p className="text-gray-400 font-display font-medium text-sm mt-6 flex items-center gap-2">
              Syncing clusters...
            </p>
          </div>
        ) : !currentUser ? (
          /* Entrance Portal Landing page */
          <div className="flex-1 flex items-center justify-center p-4 md:p-8 bg-black relative overflow-hidden">
            
            {/* Background glowing effects */}
            <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#FFFC00]/5 blur-[120px] rounded-full pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-pink-500/5 blur-[120px] rounded-full pointer-events-none" />

            <div className="w-full max-w-[950px] grid grid-cols-1 lg:grid-cols-12 gap-8 z-10 items-center">
              
              {/* Marketing column */}
              <div className="lg:col-span-5 flex flex-col text-center lg:text-left gap-4">
                <div className="flex justify-center lg:justify-start">
                  <div className="bg-[#FFFC00] p-3 rounded-2xl shadow-xl hover:rotate-6 transition duration-300">
                    <Ghost className="w-7 h-7 text-slate-950 fill-slate-950" />
                  </div>
                </div>
                <h1 className="text-4xl md:text-5xl font-display font-bold text-white tracking-tight leading-[1.1]">
                  Welcome to <br />
                  <span className="text-yellow-400">SnapSpace!</span>
                </h1>
                <p className="text-gray-400 text-sm md:text-base leading-relaxed max-w-sm mx-auto lg:mx-0 font-sans">
                  The ultimate real-time shared photo wall! Capture snaps, sketch with live doodle tools, apply color lenses, and react with floating emojis in actual peer-to-peer sync!
                </p>

                <div className="mt-2 flex flex-wrap justify-center lg:justify-start gap-3 text-xs text-gray-500 font-mono">
                  <span className="bg-white/5 px-2.5 py-1 rounded-full border border-white/5">⚡ real-time</span>
                  <span className="bg-white/5 px-2.5 py-1 rounded-full border border-white/5">🎨 doodle-board</span>
                  <span className="bg-white/5 px-2.5 py-1 rounded-full border border-white/5">🔥 self-desctructs</span>
                </div>
              </div>

              {/* Login Panels Column */}
              <div className="lg:col-span-7 bg-white/5 border border-white/10 p-6 md:p-8 rounded-[32px] shadow-2xl flex flex-col gap-6">
                
                <div>
                  <h2 className="text-white font-display font-semibold tracking-tight text-xl flex items-center gap-2">
                    <UserCheck className="text-yellow-400" /> Start Sharing Instantly
                  </h2>
                  <p className="text-white/40 text-xs mt-1">
                    Connect real accounts or choose quick-play demo mode below
                  </p>
                </div>

                {loginError && (
                  <div className="bg-red-500/15 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-2xl flex items-center gap-2 leading-relaxed">
                    <Smartphone className="w-5 h-5 shrink-0" />
                    <span><b>Auth Limit:</b> {loginError}</span>
                  </div>
                )}

                {/* Method 1: Google login (Recommended) */}
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  className="w-full bg-[#FFFC00] hover:bg-yellow-300 active:scale-[0.98] transition-all text-black py-3.5 rounded-2xl font-bold text-sm tracking-wide uppercase flex items-center justify-center gap-2.5 shadow-lg shadow-yellow-400/5 cursor-pointer font-display"
                >
                  <LogIn className="w-5 h-5 stroke-[2.5px]" />
                  <span>Log In with Google</span>
                </button>

                <div className="relative text-center my-1">
                  <hr className="border-white/10" />
                  <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black px-3 text-[10px] text-white/40 font-bold uppercase tracking-widest font-mono">
                    OR Quick-Play Sandbox
                  </span>
                </div>

                {/* Method 2: Custom Play Sandbox */}
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] font-display">
                      Step 1: Choose Avatar
                    </span>
                    <div className="grid grid-cols-4 gap-2 mt-1">
                      {SNAPSPACE_DEMO_AVATARS.map(avatar => (
                        <button
                          key={avatar.name}
                          type="button"
                          onClick={() => setSelectedDemoAvatar(avatar)}
                          className={`relative p-1 rounded-2xl border transition hover:scale-105 ${
                            selectedDemoAvatar.name === avatar.name ? 'border-[#FFFC00] bg-white/10' : 'border-white/10 bg-transparent'
                          }`}
                        >
                          <img
                            src={avatar.photo}
                            alt={avatar.name}
                            className="w-full aspect-square rounded-xl object-cover"
                          />
                          <span className="absolute bottom-1 right-1 bg-black/80 text-[8px] font-bold px-1 py-0.5 rounded text-white truncate max-w-full">
                            {avatar.name.split(' ')[1]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] font-display">
                      Step 2: Enter Username
                    </span>
                    <input
                      type="text"
                      maxLength={15}
                      value={customUsername}
                      onChange={(e) => setCustomUsername(e.target.value)}
                      placeholder={`Create a nick (defaults to ${selectedDemoAvatar.name.split(' ')[1]})`}
                      className="w-full bg-white/5 border border-white/10 focus:border-[#FFFC00] text-white rounded-2xl px-4 py-3 text-sm placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-[#FFFC00] font-semibold"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    className="w-full bg-white/10 hover:bg-white/15 active:scale-[0.98] text-white py-3.5 rounded-2xl font-bold text-sm tracking-wide uppercase transition flex items-center justify-center gap-2 border border-white/10"
                  >
                    <Coffee className="w-5 h-5 text-yellow-400" />
                    <span>Join Sandbox Session</span>
                  </button>
                </div>

              </div>

            </div>
          </div>
        ) : (
          /* Live Workspace Application layout */
          <div className="flex-1 flex flex-col container mx-auto px-4 py-6 md:py-8 max-w-7xl">
            
            {/* Top Navigation banner header */}
            <header className="h-16 flex items-center justify-between px-6 md:px-8 bg-black/50 border border-white/10 rounded-2xl mb-6 md:mb-8 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#FFFC00] rounded-xl flex items-center justify-center shadow-md">
                  <Ghost className="w-6 h-6 text-black fill-black" />
                </div>
                <div>
                  <h1 className="text-lg md:text-xl font-bold tracking-tight uppercase font-display text-white">SnapSpace</h1>
                </div>
              </div>

              <div className="flex items-center gap-3">
                
                {/* Active user status tag matching theme's badge style */}
                <div className="hidden sm:flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-full border border-white/5 text-xs">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-xs font-medium text-white/90">
                    @{currentUser.displayName || currentUser.email?.split('@')[0]}
                  </span>
                </div>

                {/* Core camera activation trigger button */}
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="bg-[#FFFC00] hover:bg-yellow-300 active:scale-95 text-black px-4.5 py-2 rounded-xl text-xs font-extrabold tracking-wider uppercase transition flex items-center gap-1.5 shadow-lg shadow-yellow-400/5 cursor-pointer font-sans"
                >
                  <Camera className="w-3.5 h-3.5 text-black stroke-[2.5px]" />
                  <span>New Snap</span>
                </button>

                {/* User avatar badge with gradient border */}
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-pink-500 to-yellow-500 p-[2px]">
                  <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-xs text-white uppercase font-bold overflow-hidden font-display">
                    {currentUser.photoURL ? (
                      <img
                        src={currentUser.photoURL}
                        alt="me"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover rounded-full"
                      />
                    ) : (
                      <span>{currentUser.displayName?.substring(0, 2) || "ME"}</span>
                    )}
                  </div>
                </div>

                {/* Logout trigger */}
                <button
                  onClick={handleLogout}
                  type="button"
                  className="p-2.5 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded-xl border border-white/10 transition"
                  title="Sign out session"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Stage: Interactive Camera Portal */}
            <AnimatePresence>
              {isCameraOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="mb-8"
                >
                  <SnapCamera
                    onSuccess={() => {
                      setIsCameraOpen(false);
                    }}
                    onCancel={() => setIsCameraOpen(false)}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Stage: Interactive Shared wall feeds + Loby lists */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Feeds block */}
              <main className="lg:col-span-8 flex flex-col gap-4">
                <SnapFeed />
              </main>

              {/* Sidebar Lobby & Group Chats panel */}
              <aside className="lg:col-span-4 sticky top-6">
                <OnlineSidebar />
              </aside>

            </div>

          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
