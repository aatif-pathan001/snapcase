import React, { useRef, useState, useEffect } from 'react';
import { Camera, Upload, Trash2, Send, Sliders, Timer, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { DoodleCanvas } from './DoodleCanvas';
import { motion, AnimatePresence } from 'motion/react';

interface SnapCameraProps {
  onSuccess: () => void;
  onCancel: () => void;
}

export function SnapCamera({ onSuccess, onCancel }: SnapCameraProps) {
  // Capture States
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null); // base64
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraLoading, setIsCameraLoading] = useState(false);

  // Canvas Compositing Size
  const [canvasWidth] = useState(640);
  const [canvasHeight] = useState(480);

  // Creative overlays
  const [caption, setCaption] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('none');
  const [duration, setDuration] = useState(10); // Default 10 seconds viewer count-down
  const [isPosting, setIsPosting] = useState(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const doodleCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Presets / Fun Snapchat Overlays
  const presets = [
    {
      id: 'cat-lense',
      name: '🐱 Cute Kitty Lense',
      gradient: 'linear-gradient(135deg, #FF9A9E 0%, #FECFEF 99%, #FEF9E7 100%)',
      emoji: '🐱',
    },
    {
      id: 'neon-cyber',
      name: '🕶️ Neon Cyber Glasses',
      gradient: 'linear-gradient(45deg, #120c1f 0%, #8900ff 50%, #00f6ff 100%)',
      emoji: '🕶️',
    },
    {
      id: 'sunset-vibes',
      name: '🌅 Golden Hour Filter',
      gradient: 'linear-gradient(to top, #f43f5e, #f97316, #eab308)',
      emoji: '🌅',
    },
    {
      id: 'ghost',
      name: '👻 Phantom Lense',
      gradient: 'linear-gradient(180deg, #2c3e50 0%, #000000 100%)',
      emoji: '👻',
    },
  ];

  // Filters styling mapping
  const filters: Record<string, string> = {
    none: '',
    grayscale: 'grayscale(1)',
    sepia: 'sepia(0.8)',
    warm: 'contrast(1.1) saturate(1.3) hue-rotate(-10deg)',
    cool: 'contrast(0.95) saturate(1.1) hue-rotate(15deg)',
    vintage: 'sepia(0.3) contrast(0.9) brightness(1.05)',
    cyber: 'hue-rotate(240deg) saturate(1.8) contrast(1.2)',
  };

  // Turn on camera stream
  const startCamera = async () => {
    setIsCameraLoading(true);
    setCameraError(null);
    setCapturedImage(null);

    // Stop existing stream if anyway open
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 480 },
        audio: false,
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      console.warn("Camera failed to load: ", err);
      setCameraError("Webcam access was denied or is unavailable. Use File Upload or choose a Fun Lense preset below!");
    } finally {
      setIsCameraLoading(false);
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      // Cleanup stream on unmount
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Trigger snapshot capture
  const capturePhoto = () => {
    const video = videoRef.current;
    const canvas = rawCanvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw video frame
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85); // High quality compression
    setCapturedImage(dataUrl);

    // Stop webcam
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  // Choose preset as standard camera replacement
  const choosePreset = (preset: typeof presets[0]) => {
    const canvas = rawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Create a beautiful snap background
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    // Draw pretty gradients
    ctx.fillStyle = preset.id === 'cat-lense' ? '#FF9A9E' : preset.id === 'neon-cyber' ? '#8900ff' : preset.id === 'sunset-vibes' ? '#f97316' : '#2c3e50';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Overlay stylized text / designs
    ctx.font = '100px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(preset.emoji, canvas.width / 2, canvas.height / 2 - 20);

    ctx.font = 'bold 24px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(preset.name.toUpperCase(), canvas.width / 2, canvas.height / 2 + 80);

    ctx.font = '16px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText('SNAPSPACE VIRTUAL LENSE', canvas.width / 2, canvas.height / 2 + 130);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setCapturedImage(dataUrl);

    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  // Upload file handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Draw image onto raw canvas to conform to 640x480 ratio
        const canvas = rawCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Draw and scale cleanly
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedImage(dataUrl);

        if (stream) {
          stream.getTracks().forEach(track => track.stop());
          setStream(null);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Cancel and reset capture page
  const resetCapture = () => {
    setCapturedImage(null);
    setCaption('');
    setSelectedFilter('none');
    startCamera();
  };

  // Composite doodle + filter + image + caption and push to DB
  const publishSnap = async () => {
    if (!capturedImage) return;
    setIsPosting(true);

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("You must be logged in to share a snap! Check your Firebase session.");
      }

      // 1. Create a composite canvas
      const compCanvas = document.createElement('canvas');
      compCanvas.width = canvasWidth;
      compCanvas.height = canvasHeight;
      const compCtx = compCanvas.getContext('2d');
      if (!compCtx) throw new Error("Could not construct draw context.");

      // 2. Clear & Draw primary captured picture
      compCtx.clearRect(0, 0, canvasWidth, canvasHeight);
      const baseImg = await loadImage(capturedImage);

      // Apply CSS Filters manually inside canvas context if color filter selected
      if (selectedFilter !== 'none') {
        compCtx.filter = filters[selectedFilter];
      }
      compCtx.drawImage(baseImg, 0, 0, canvasWidth, canvasHeight);
      compCtx.filter = 'none'; // reset filter for overlays

      // 3. Draw Doodle layer if doodles exists
      const doodleCanvas = doodleCanvasRef.current;
      if (doodleCanvas) {
        compCtx.drawImage(doodleCanvas, 0, 0, canvasWidth, canvasHeight);
      }

      // 4. Draw Caption text block
      if (caption.trim() !== '') {
        const padding = 16;
        const barHeight = 44;
        const yPos = canvasHeight * 0.72; // Snapchat style: caption sits on lower 3rd

        compCtx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        compCtx.fillRect(0, yPos - barHeight / 2, canvasWidth, barHeight);

        compCtx.font = 'bold 20px "Inter", sans-serif';
        compCtx.fillStyle = '#FFFFFF';
        compCtx.textAlign = 'center';
        compCtx.textBaseline = 'middle';
        compCtx.fillText(caption.substring(0, 200), canvasWidth / 2, yPos + 2);
      }

      // 5. Generate high-compression small Base64 data URL
      const finalCompositeUrl = compCanvas.toDataURL('image/jpeg', 0.65); // Compressed JPEG to stay extremely small

      const snapsPath = 'snaps';
      const snapDoc = {
        imageUrl: finalCompositeUrl,
        caption: caption.trim() || undefined,
        filter: selectedFilter,
        creatorId: user.uid,
        creatorName: user.displayName || user.email?.split('@')[0] || 'Ghost Snapstar',
        creatorPhoto: user.photoURL || undefined,
        likesCount: 0,
        viewsCount: 0,
        duration: duration,
        createdAt: serverTimestamp(),
      };

      await addDoc(collection(db, snapsPath), snapDoc);
      onSuccess();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'snaps');
    } finally {
      setIsPosting(false);
    }
  };

  // Helper loader
  const loadImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = src;
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
    });
  };

  return (
    <div id="capture_screen" className="flex flex-col bg-[#000000] rounded-[28px] overflow-hidden border border-white/10 shadow-2xl overflow-y-auto max-h-[85vh] md:max-h-none">
      
      {/* Top action header */}
      <div className="flex justify-between items-center bg-white/5 px-5 py-4 border-b border-white/10">
        <h3 className="text-white font-display font-semibold tracking-tight text-sm uppercase flex items-center gap-2">
          <Sparkles className="text-[#FFFC00] w-5 h-5 animate-spin-slow" />
          {capturedImage ? 'Doodle & Customize Your Snap!' : 'Capture a Fresh Snap'}
        </h3>
        <button
          onClick={onCancel}
          type="button"
          className="px-3.5 py-1.5 bg-white/5 text-white/60 hover:text-white rounded-xl border border-white/10 transition hover:bg-white/10 text-xs font-mono"
        >
          Close
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
        
        {/* Left Column: Recording Area / Preview canvas */}
        <div className="lg:col-span-7 flex flex-col items-center">
          
          {/* Main Display Studio Window */}
          <div className="relative w-full max-w-[640px] aspect-[4/3] rounded-2xl bg-black border border-white/10 overflow-hidden shadow-2xl flex items-center justify-center">
            
            {/* Offscreen camera capturer canvas */}
            <canvas ref={rawCanvasRef} width={canvasWidth} height={canvasHeight} className="hidden" />

            {/* Stage 1: Showing Live Video Stream */}
            {!capturedImage && (
              <div className="absolute inset-0">
                {isCameraLoading && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black text-white/40">
                    <RefreshCw className="w-10 h-10 text-yellow-400 animate-spin mb-3" />
                    <p className="text-xs font-mono uppercase tracking-wider">Aligning camera lens...</p>
                  </div>
                )}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  style={{ filter: filters[selectedFilter] }}
                  className="w-full h-full object-cover scale-x-[-1]" // mirror design
                />

                {/* Grid Overlay / guides */}
                <div className="absolute inset-0 border border-white/5 pointer-events-none flex flex-wrap">
                  <div className="w-1/3 h-full border-r border-white/5" />
                  <div className="w-1/3 h-full border-r border-white/5" />
                  <div className="absolute top-1/3 left-0 w-full border-b border-white/5" />
                  <div className="absolute bottom-1/3 left-0 w-full border-b border-white/5" />
                </div>

                <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-4">
                  <button
                    onClick={capturePhoto}
                    type="button"
                    className="w-16 h-16 rounded-full border-4 border-white bg-red-500/10 hover:bg-red-500/20 active:scale-95 transition-all shadow-lg flex items-center justify-center"
                    title="Snap Photo"
                  >
                    <div className="w-12 h-12 rounded-full bg-white hover:bg-slate-200 transition" />
                  </button>
                </div>
              </div>
            )}

            {/* Stage 2: Picture Captured - Doodle Interface On Top */}
            {capturedImage && (
              <div className="absolute inset-0">
                <img
                  src={capturedImage}
                  alt="Captured Raw feed"
                  style={{ filter: filters[selectedFilter] }}
                  className="w-full h-full object-cover pointer-events-none"
                />

                {/* Floating caption mockup inside editor */}
                {caption.trim() !== '' && (
                  <div className="absolute bottom-[28%] left-0 w-full bg-black/65 py-2.5 px-4 text-center text-white font-inter font-bold text-lg select-none pointer-events-none border-y border-white/5">
                    {caption}
                  </div>
                )}

                {/* Drawing doodle panel */}
                <DoodleCanvas canvasRef={doodleCanvasRef} width={canvasWidth} height={canvasHeight} />
              </div>
            )}
          </div>

          {/* Quick instructions */}
          <p className="text-[10px] text-white/30 font-mono mt-2.5 flex items-center gap-1.5 justify-center">
            <AlertCircle className="w-3.5 h-3.5 text-yellow-500" />
            Snaps auto-compress to optimize loading on the global live wall.
          </p>
        </div>

        {/* Right Column: Customizers & Presets */}
        <div className="lg:col-span-5 flex flex-col gap-5 justify-between">
          
          <div className="flex flex-col gap-4">
            
            {/* Custom Filter Selection */}
            <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] flex items-center gap-2 mb-2 font-display">
                <Sliders className="w-4 h-4 text-yellow-500" /> Choose Camera Lense
              </label>
              <div className="grid grid-cols-4 gap-2">
                {Object.keys(filters).map(f => (
                  <button
                    key={f}
                    onClick={() => setSelectedFilter(f)}
                    type="button"
                    className={`px-2 py-1.5 rounded-xl text-[10px] font-bold font-mono uppercase border transition ${
                      selectedFilter === f
                        ? 'bg-[#FFFC00] text-black border-[#FFFC00]'
                        : 'bg-black/35 text-white/60 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Caption Text overlays */}
            <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] flex items-center gap-2 mb-1.5 font-display">
                💬 Snapchat Text Caption
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={100}
                placeholder="What's going on? Add a quick caption..."
                className="w-full bg-white/5 border border-white/10 focus:border-[#FFFC00] text-white rounded-xl px-3 py-2 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-[#FFFC00]"
              />
            </div>

            {/* Expiry / Snap Timer */}
            <div className="bg-white/5 p-4 rounded-2xl border border-white/10">
              <label className="text-[10px] font-bold text-white/40 uppercase tracking-[0.2em] flex items-center gap-2 mb-2 font-display">
                <Timer className="w-4 h-4 text-yellow-500" /> Viewing Timer (Seconds)
              </label>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min="3"
                  max="30"
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-[#FFFC00]"
                />
                <span className="min-w-10 text-right font-mono font-bold text-sm text-[#FFFC00] bg-black/50 px-2.5 py-1 rounded border border-white/10">
                  {duration}s
                </span>
              </div>
              <p className="text-[10px] text-white/30 font-mono mt-1.5">
                The snap self-destructs automatically once viewed by users.
              </p>
            </div>

            {/* Presets and Upload Fallbacks when camera error arises */}
            {(!stream && !capturedImage) && (
              <div className="bg-yellow-500/5 p-4 rounded-2xl border border-yellow-500/20 text-[#FFFC00]">
                <div className="flex gap-2 items-start text-xs leading-relaxed mb-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Camera Inactive</span>
                    You can either upload an image from your device OR choose a premium Snapchat Lense preset below!
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <label className="bg-white/10 hover:bg-white/15 active:scale-[0.98] cursor-pointer transition text-center px-4 py-2.5 rounded-xl text-white font-semibold text-xs flex items-center justify-center gap-2 border border-white/10">
                    <Upload className="w-4 h-4 text-yellow-400" />
                    <span>Upload Local Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  
                  <div className="text-center text-[10px] text-white/30 font-bold uppercase my-1 font-mono tracking-wider">
                    Or select virtual lense preset
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {presets.map(p => (
                      <button
                        key={p.id}
                        onClick={() => choosePreset(p)}
                        type="button"
                        style={{ background: p.gradient }}
                        className="p-2.5 rounded-xl text-left text-xs font-bold text-white transition hover:scale-[1.03] active:scale-[0.98] flex items-center gap-2 shadow-md border border-white/15"
                      >
                        <span className="text-lg bg-black/25 w-7 h-7 rounded-full flex items-center justify-center">{p.emoji}</span>
                        <span className="truncate">{p.name.replace(/^[^\s]+\s+/, '')}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4 border-t border-white/10">
            {capturedImage && (
              <button
                onClick={resetCapture}
                type="button"
                className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 py-3 rounded-2xl border border-red-500/20 text-xs font-bold tracking-wider uppercase transition flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                <span>Discard</span>
              </button>
            )}

            {capturedImage ? (
              <button
                onClick={publishSnap}
                disabled={isPosting}
                type="button"
                className="flex-2 bg-[#FFFC00] hover:bg-yellow-300 text-black font-sans font-bold py-3 rounded-2xl text-xs uppercase tracking-wider transition duration-300 active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-yellow-500/10"
              >
                {isPosting ? <RefreshCw className="w-4 h-4 animate-spin text-black" /> : <Send className="w-4 h-4 text-black font-bold" />}
                <span>{isPosting ? 'Sending...' : 'Send to SnapSpace!'}</span>
              </button>
            ) : (
              <button
                type="button"
                className="flex-1 bg-white/5 text-white/20 cursor-not-allowed text-xs font-bold uppercase tracking-wider py-3 rounded-2xl border border-white/5 flex items-center justify-center gap-2"
                disabled
              >
                <Camera className="w-4 h-4" />
                <span>Snap to editor</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
