import React, { useState, useEffect } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
import { Snap } from '../types';
import { SnapViewer } from './SnapViewer';
import { Flame, Eye, Trash2, Heart, Award, Ghost, Layers, Sparkles, Filter } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function SnapFeed() {
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [activeSnap, setActiveSnap] = useState<Snap | null>(null);
  const [filterType, setFilterType] = useState<'all' | 'popular' | 'expiry'>('all');

  // Real-time listener for the global list of snaps
  useEffect(() => {
    const snapsQuery = query(
      collection(db, 'snaps'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(snapsQuery, (snapshot) => {
      const snapsList: Snap[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        snapsList.push({
          id: doc.id,
          imageUrl: data.imageUrl,
          caption: data.caption,
          filter: data.filter,
          creatorId: data.creatorId,
          creatorName: data.creatorName,
          creatorPhoto: data.creatorPhoto,
          createdAt: data.createdAt,
          viewsCount: data.viewsCount || 0,
          likesCount: data.likesCount || 0,
          duration: data.duration || 10,
        });
      });
      setSnaps(snapsList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'snaps');
    });

    return () => unsubscribe();
  }, []);

  // Handle snap deletion
  const handleDeleteSnap = async (e: React.MouseEvent, snapId: string) => {
    e.stopPropagation(); // prevent opening the viewer
    if (!window.confirm("Self-destruct this snap forever?")) return;

    try {
      await deleteDoc(doc(db, 'snaps', snapId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `snaps/${snapId}`);
    }
  };

  // List filters helper
  const filteredSnaps = snaps.slice().sort((a, b) => {
    if (filterType === 'all') {
      return 0; // standard Firestore order
    }
    if (filterType === 'popular') {
      return b.likesCount - a.likesCount; // sort by likes
    }
    if (filterType === 'expiry') {
      return a.duration - b.duration; // sort smallest duration first
    }
    return 0;
  });

  return (
    <div className="flex flex-col gap-6">
      
      {/* Category selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/5 pb-5">
        <div>
          <h2 className="text-white text-xl font-bold uppercase tracking-wider font-display flex items-center gap-2">
            <Layers className="text-yellow-400 w-5 h-5 animate-pulse-slow" />
            Live SnapSpace Wall
          </h2>
          <span className="text-xs text-white/40 font-mono">
            Browse and explore snapshots uploaded by peer creators globally
          </span>
        </div>

        {/* Quick filters tag bars matching the Sleek layout */}
        <div className="flex gap-2 bg-white/5 border border-white/10 p-1.5 rounded-2xl">
          <button
            onClick={() => setFilterType('all')}
            type="button"
            className={`px-3 py-1.5 rounded-xl text-xs font-bold font-sans transition uppercase ${
              filterType === 'all'
                ? 'bg-[#FFFC00] text-black font-extrabold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            🔥 Fresh
          </button>
          <button
            onClick={() => setFilterType('popular')}
            type="button"
            className={`px-3 py-1.5 rounded-xl text-xs font-bold font-sans transition uppercase ${
              filterType === 'popular'
                ? 'bg-[#FFFC00] text-black font-extrabold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            👑 Hot
          </button>
          <button
            onClick={() => setFilterType('expiry')}
            type="button"
            className={`px-3 py-1.5 rounded-xl text-xs font-bold font-sans transition uppercase ${
              filterType === 'expiry'
                ? 'bg-[#FFFC00] text-black font-extrabold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            ⏰ Short timer
          </button>
        </div>
      </div>

      {/* Snap loops */}
      {filteredSnaps.length === 0 ? (
        <div className="flex flex-col items-center justify-center bg-white/5 rounded-[28px] border border-white/10 border-dashed p-16 text-center gap-3">
          <Ghost className="w-14 h-14 text-yellow-400 opacity-25 animate-bounce-slow" />
          <h3 className="text-white font-display font-semibold tracking-tight text-lg">No Snaps Shared Yet!</h3>
          <p className="text-white/40 text-xs max-w-sm leading-relaxed">
            Be the very first pioneer! Open your camera lens above, customize with doodles or captions, and publish your snap to everyone in the cluster.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
          {filteredSnaps.map((snap) => {
            const isMe = auth.currentUser?.uid === snap.creatorId;
            return (
              <motion.div
                key={snap.id}
                onClick={() => setActiveSnap(snap)}
                className="group relative aspect-[4/5] bg-black rounded-[28px] overflow-hidden border border-white/10 hover:border-[#FFFC00]/60 shadow-2xl cursor-pointer transition-all duration-300 hover:-translate-y-1.5 flex flex-col justify-end"
                whileHover={{ scale: 1.015 }}
                layoutId={`card-${snap.id}`}
              >
                
                {/* Image Media preview */}
                <img
                  src={snap.imageUrl}
                  alt="Snap Media Thumbnail"
                  className="absolute inset-0 w-full h-full object-cover transition-all duration-500 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />

                {/* Black gradient mesh */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent pointer-events-none" />

                {/* Expiry Clock Badge */}
                <span className="absolute top-3.5 right-3.5 bg-red-500/90 text-white font-mono font-bold text-[10px] px-2.5 py-1 rounded-full backdrop-blur-md shadow-lg flex items-center gap-0.5 uppercase tracking-wide">
                  🔥 {snap.duration}s
                </span>

                {/* Snapchat Unopened pulsing indicator! */}
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center bg-black/40 backdrop-blur-[2px]">
                  <span className="bg-[#FFFC00] text-black font-display font-bold text-xs uppercase px-4.5 py-2.5 rounded-xl shadow-2xl border border-white/10 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 animate-spin-slow" /> View Snap
                  </span>
                </div>

                {/* Bottom Details banner */}
                <div className="relative z-10 p-4 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5">
                    {snap.creatorPhoto ? (
                      <img
                        src={snap.creatorPhoto}
                        alt={snap.creatorName}
                        className="w-5 h-5 rounded-full object-cover border border-white/10"
                      />
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-[#FFFC00] text-black font-bold text-[9px] flex items-center justify-center font-display uppercase">
                        {snap.creatorName?.substring(0, 1)}
                      </div>
                    )}
                    <span className="text-white text-xs font-bold leading-none truncate max-w-[110px]">
                      {snap.creatorName}
                    </span>
                  </div>

                  {snap.caption && (
                    <p className="text-white/80 text-[11px] leading-tight line-clamp-1 italic font-sans px-1">
                      "{snap.caption}"
                    </p>
                  )}

                  {/* Counters and Actions line */}
                  <div className="flex items-center justify-between border-t border-white/10 pt-2 mt-1 font-mono text-[9px] text-white/50">
                    <div className="flex gap-2">
                      <span className="flex items-center gap-0.5 font-semibold text-yellow-400">
                        <Flame className="w-3.5 h-3.5 fill-yellow-400 stroke-none" /> {snap.likesCount}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <Eye className="w-3.5 h-3.5" /> {snap.viewsCount}
                      </span>
                    </div>

                    {isMe && (
                      <button
                        onClick={(e) => handleDeleteSnap(e, snap.id)}
                        type="button"
                        className="p-1 hover:bg-red-500/20 hover:text-red-400 rounded transition duration-150"
                        title="Self-destruct snap"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-500" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Snap Viewer Overlay portal */}
      <AnimatePresence>
        {activeSnap && (
          <SnapViewer
            snap={activeSnap}
            onClose={() => setActiveSnap(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
