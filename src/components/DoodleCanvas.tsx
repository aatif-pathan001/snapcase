import React, { useRef, useState, useEffect } from 'react';
import { Undo2, Trash2, Pencil, Palette } from 'lucide-react';

interface DoodleCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  width: number;
  height: number;
}

export function DoodleCanvas({ canvasRef, width, height }: DoodleCanvasProps) {
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#FFFC00'); // Snapchat yellow by default!
  const [lineWidth, setLineWidth] = useState(6);
  const [history, setHistory] = useState<string[]>([]);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);

  const colors = [
    '#FFFFFF', // White
    '#222222', // Charcoal charcoal
    '#FF3B30', // Snap Red
    '#FFFC00', // Snap Yellow
    '#4CD964', // Green
    '#5AC8FA', // Light Blue
    '#5856D6', // Purple
    '#FF2D55', // Hot Pink
  ];

  const brushes = [
    { label: 'S', size: 3 },
    { label: 'M', size: 6 },
    { label: 'L', size: 12 },
    { label: 'XL', size: 20 },
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Get render context
    const context = canvas.getContext('2d');
    if (!context) return;

    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    contextRef.current = context;
  }, [canvasRef, color, lineWidth]);

  // Handle color change
  useEffect(() => {
    if (contextRef.current) {
      contextRef.current.strokeStyle = color;
    }
  }, [color]);

  // Handle line width change
  useEffect(() => {
    if (contextRef.current) {
      contextRef.current.lineWidth = lineWidth;
    }
  }, [lineWidth]);

  const saveToHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL();
    setHistory(prev => [...prev, dataUrl]);
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    saveToHistory();

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    if (contextRef.current) {
      contextRef.current.beginPath();
      contextRef.current.moveTo(x, y);
      setIsDrawing(true);
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !contextRef.current || !canvasRef.current) return;
    
    // Prevent scrolling on touch
    if (e.cancelable) {
      e.preventDefault();
    }

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    contextRef.current.lineTo(x, y);
    contextRef.current.stroke();
  };

  const stopDrawing = () => {
    if (contextRef.current) {
      contextRef.current.closePath();
    }
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHistory([]);
  };

  const undo = () => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx || history.length === 0) return;

    const previousStateUrl = history[history.length - 1];
    const newHistory = history.slice(0, -1);
    setHistory(newHistory);

    const img = new Image();
    img.src = previousStateUrl;
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col pointer-events-none">
      {/* Visual Canvas Drawing Layer - Interactive pointer-events enabled */}
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={stopDrawing}
        className="w-full h-full cursor-crosshair touch-none pointer-events-auto"
      />

      {/* Drawing Toolbar Overlay - Absolute items */}
      <div className="absolute top-4 right-4 z-40 flex flex-col gap-3 pointer-events-auto bg-slate-900/80 backdrop-blur-md p-3 rounded-2xl border border-white/10 shadow-2xl">
        {/* Colors selector */}
        <div className="flex flex-col gap-1.5 items-center">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider flex items-center gap-1">
            <Palette className="w-3 h-3 text-yellow-400" /> Brush
          </span>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {colors.map(c => (
              <button
                key={c}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                type="button"
                className={`w-6 h-6 rounded-full border transition-all ${
                  color === c ? 'scale-125 border-yellow-400 shadow-[0_0_10px_#FFFC00]' : 'border-white/20'
                }`}
              />
            ))}
          </div>
        </div>

        <hr className="border-white/10" />

        {/* Brush Sizes */}
        <div className="flex flex-col gap-1.5 items-center">
          <span className="text-[10px] text-gray-400 font-bold uppercase uppercase tracking-wider flex items-center gap-1">
            <Pencil className="w-3 h-3" /> Size
          </span>
          <div className="flex gap-1.5 mt-1 bg-white/5 p-1 rounded-lg">
            {brushes.map(b => (
              <button
                key={b.size}
                onClick={() => setLineWidth(b.size)}
                type="button"
                className={`w-7 h-7 rounded-md text-xs font-bold transition-all ${
                  lineWidth === b.size
                    ? 'bg-yellow-400 text-slate-950 font-extrabold'
                    : 'text-gray-300 hover:bg-white/10'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <hr className="border-white/10" />

        {/* Undo & Clear */}
        <div className="flex gap-2 justify-center">
          <button
            onClick={undo}
            disabled={history.length === 0}
            type="button"
            className="p-2 bg-white/10 rounded-xl text-gray-200 transition hover:bg-white/20 disabled:opacity-40"
            title="Undo stroke"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={clearCanvas}
            type="button"
            className="p-2 bg-red-500/20 rounded-xl text-red-200 transition hover:bg-red-500/30"
            title="Clear all doodles"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
