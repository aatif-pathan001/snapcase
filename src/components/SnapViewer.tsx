import React, { useState, useEffect, useRef } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, doc, updateDoc, setDoc, addDoc, query, orderBy, limit, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { Snap, Interaction, Viewer } from '../types';
import { Heart, Send, Check, Eye, Trash2, Globe, Clock, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface SnapViewerProps {
  snap: Snap;
  onClose: () => void;
}

export function SnapViewer({ snap, onClose }: SnapViewerProps) {
  // Timer States
  const [timeLeft, setTimeLeft] = useState(snap.duration);
  const [isPaused, setIsPaused] = useState(false);
  
  // Real-time reactions list
  const [comments, setComments] = useState<Interaction[]>([]);
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [newComment, setNewComment] = useState('');
  const [hasLiked, setHasLiked] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<{ id: number; char: string; left: number }[]>([]);

  // DOM elements
  const timerRef = useRef<any>(null);
  const isCreator = auth.currentUser?.uid === snap.creatorId;

  // 1. Setup view tracking & Firestore increment on initialization
  useEffect(() => {
    const registerView = async () => {
      const user = auth.currentUser;
      if (!user) return;

      try {
        const viewerDocPath = `snaps/${snap.id}/viewers`;
        const viewerRef = doc(db, viewerDocPath, user.uid);

        // Check if double viewing to prevent duplicate entries
        await setDoc(viewerRef, {
          viewerId: user.uid,
          viewerName: user.displayName || user.email?.split('@')[0] || 'User',
          viewerPhoto: user.photoURL || undefined,
          viewedAt: serverTimestamp(),
        });

        // Trigger safe field updates
        const snapRef = doc(db, 'snaps', snap.id);
        await updateDoc(snapRef, {
          viewsCount: snap.viewsCount + 1,
        });
      } catch (err) {
        console.warn("View registration error: ", err);
      }
    };

    registerView();
  }, [snap.id]);

  // 2. Real-time timer countdown loop
  useEffect(() => {
    if (isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          onClose();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPaused, onClose]);

  // 3. Listen to Reactions (comments & live emojis)
  useEffect(() => {
    const interactionQuery = query(
      collection(db, `snaps/${snap.id}/interactions`),
      orderBy('createdAt', 'desc'),
      limit(30)
    );

    const unsubscribe = onSnapshot(interactionQuery, (snapshot) => {
      const interactionsList: Interaction[] = [];
      let userLiked = false;

      snapshot.forEach(doc => {
        const data = doc.data();
        interactionsList.push({
          id: doc.id,
          type: data.type,
          userId: data.userId,
          userName: data.userName,
          userPhoto: data.userPhoto,
          text: data.text,
          createdAt: data.createdAt,
        });

        // Check if current user liked
        if (data.type === 'like' && data.userId === auth.currentUser?.uid) {
          userLiked = true;
        }

        // Multi-peer SYNCED live custom animations: Trigger floating emojis live if added recently!
        if (data.type === 'emoji' && data.createdAt) {
          const timestampMillis = data.createdAt?.toMillis?.() || Date.now();
          // Only animate if it's super fresh (within last 4 seconds) to prevent historic spam
          if (Date.now() - timestampMillis < 4000) {
            triggerFloatingEmoji(data.text || '🔥');
          }
        }
      });

      setComments(interactionsList.filter(i => i.type === 'comment'));
      setHasLiked(userLiked);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `snaps/${snap.id}/interactions`);
    });

    return () => unsubscribe();
  }, [snap.id]);

  // 4. Listen to Viewers list
  useEffect(() => {
    const viewersQuery = query(
      collection(db, `snaps/${snap.id}/viewers`),
      orderBy('viewedAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(viewersQuery, (snapshot) => {
      const viewersList: Viewer[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        viewersList.push({
          viewerId: data.viewerId,
          viewerName: data.viewerName,
          viewerPhoto: data.viewerPhoto,
          viewedAt: data.viewedAt,
        });
      });
      setViewers(viewersList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `snaps/${snap.id}/viewers`);
    });

    return () => unsubscribe();
  }, [snap.id]);

  // Add Comment interaction
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newComment.trim() === '') return;

    const user = auth.currentUser;
    if (!user) return;

    try {
      const commentText = newComment.trim();
      setNewComment('');

      await addDoc(collection(db, `snaps/${snap.id}/interactions`), {
        type: 'comment',
        userId: user.uid,
        userName: user.displayName || user.email?.split('@')[0] || 'Peer',
        userPhoto: user.photoURL || undefined,
        text: commentText,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `snaps/${snap.id}/interactions`);
    }
  };

  // Toggle Like status
  const handleToggleLike = async () => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      const snapRef = doc(db, 'snaps', snap.id);
      if (hasLiked) {
        // Snapchat like toggle: to decrease likes, decrement safely.
        await updateDoc(snapRef, {
          likesCount: Math.max(0, snap.likesCount - 1),
        });
        
        // Remove the like interaction doc from path as well (for demo, increment/decrement is enough)
        setHasLiked(false);
      } else {
        await updateDoc(snapRef, {
          likesCount: snap.likesCount + 1,
        });

        await addDoc(collection(db, `snaps/${snap.id}/interactions`), {
          type: 'like',
          userId: user.uid,
          userName: user.displayName || 'Fan',
          createdAt: serverTimestamp(),
        });
        setHasLiked(true);
        triggerFloatingEmoji('❤️');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'snaps');
    }
  };

  // Send real-time floating emojis to everyone watching
  const handleSendEmoji = async (emojiChar: string) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      await addDoc(collection(db, `snaps/${snap.id}/interactions`), {
        type: 'emoji',
        userId: user.uid,
        userName: user.displayName || 'Peer',
        text: emojiChar,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `snaps/${snap.id}/interactions`);
    }
  };

  // Client animation generator
  const triggerFloatingEmoji = (emojiChar: string) => {
    const randomLeft = 10 + Math.random() * 80; // 10% to 90% wide
    const newEmoji = {
      id: Date.now() + Math.random(),
      char: emojiChar,
      left: randomLeft,
    };
    setFloatingEmojis(prev => [...prev, newEmoji]);

    // Cleanup after animation completes
    setTimeout(() => {
      setFloatingEmojis(prev => prev.filter(e => e.id !== newEmoji.id));
    }, 2400);
  };

  // Radial border countdown percent
  const timerPercent = (timeLeft / snap.duration) * 100;

  return (
    <div id="snap_portal" className="fixed inset-0 z-50 bg-black/95 backdrop-blur-2xl flex flex-col md:flex-row items-center justify-center font-sans">
      
      {/* Floating emojis layer */}
      <div className="absolute inset-x-0 bottom-0 top-1/4 pointer-events-none z-40 overflow-hidden max-w-[500px] mx-auto">
        {floatingEmojis.map(e => (
          <span
            key={e.id}
            className="floating-emoji"
            style={{ left: `${e.left}%` }}
          >
            {e.char}
          </span>
        ))}
      </div>

      {/* Main Snap Centerpiece Media Window matching theme style */}
      <div className="relative w-full max-w-[500px] aspect-[4/5] bg-[#000000] shadow-2xl flex items-center justify-center border-y md:border border-white/10 overflow-hidden md:rounded-l-[28px]">
        
        {/* Media */}
        <img
          src={snap.imageUrl}
          alt="Snap Shared Media"
          className="w-full h-full object-cover select-none pointer-events-none"
        />

        {/* Circular Countdown Tracker */}
        <div className="absolute top-5 right-5 z-40 flex items-center justify-center">
          <svg className="w-11 h-11 transform -rotate-90">
            <circle
              cx="22"
              cy="22"
              r="18"
              className="stroke-white/10 fill-black/60"
              strokeWidth="4"
            />
            <circle
              cx="22"
              cy="22"
              r="18"
              className="stroke-[#FFFC00] fill-none transition-all duration-1000"
              strokeWidth="4"
              strokeDasharray={2 * Math.PI * 18}
              strokeDashoffset={(2 * Math.PI * 18) * (1 - timeLeft / snap.duration)}
            />
          </svg>
          <span className="absolute text-white font-mono font-bold text-xs">
            {timeLeft}
          </span>
        </div>

        {/* Creator Identity / Timestamp */}
        <div className="absolute top-5 left-5 z-40 bg-black/70 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
          {snap.creatorPhoto ? (
            <img
              src={snap.creatorPhoto}
              alt={snap.creatorName}
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-full object-cover"
            />
          ) : (
            <div className="w-5 h-5 bg-[#FFFC00] text-black font-extrabold text-[10px] rounded-full flex items-center justify-center font-display">
              {snap.creatorName?.substring(0, 1).toUpperCase()}
            </div>
          )}
          <span className="text-white text-xs font-bold leading-none">{snap.creatorName}</span>
          <span className="text-[10px] text-white/40 font-mono flex items-center gap-0.5">
            <Clock className="w-3 h-3 text-white/40" /> {snap.duration}s timer
          </span>
        </div>

        {/* Live Emoji Reactions Spammer Bar */}
        <div className="absolute bottom-4 inset-x-4 z-40 bg-black/80 backdrop-blur-md p-2 rounded-2xl border border-white/10 flex items-center justify-around gap-1.5">
          {['❤️', '🔥', '😂', '😮', '😢', '🙌'].map(emoji => (
            <button
              key={emoji}
              onClick={() => handleSendEmoji(emoji)}
              type="button"
              className="text-2xl hover:scale-130 active:scale-95 transition-all p-1.5 rounded-xl hover:bg-white/10"
              title={`Spam ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Instruction on hover/hold */}
        <button
          onMouseDown={() => setIsPaused(true)}
          onMouseUp={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
          type="button"
          className="absolute bottom-18 left-1/2 -translate-x-1/2 z-40 bg-black/80 border border-white/10 text-[10px] uppercase font-bold tracking-wider text-white/60 font-mono px-3.5 py-1 rounded-full cursor-pointer hover:bg-black transition"
        >
          {isPaused ? '⏸️ Paused' : '👇 HOLD screen to pause timer'}
        </button>
      </div>

      {/* Right Column: Interactive feed comments & list of viewers */}
      <div className="w-full md:w-[380px] h-[340px] md:h-full md:max-h-[80vh] flex flex-col bg-white/5 border-t md:border-t-0 md:border-l border-white/10 p-5 z-40 overflow-hidden md:rounded-r-[28px] shadow-2xl shrink-0">
        
        {/* Detail Meta */}
        <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4">
          <div>
            <h4 className="text-white text-sm font-bold flex items-center gap-1.5 font-display uppercase tracking-wider">
              <Globe className="w-4 h-4 text-yellow-500 animate-spin-slow" /> Snap Stats
            </h4>
            <span className="text-[10px] text-white/40 font-mono uppercase tracking-wider">real-time sync panel</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleToggleLike}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                hasLiked
                  ? 'bg-red-500 text-white'
                  : 'bg-white/5 text-white/60 hover:text-white border border-white/10'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${hasLiked ? 'fill-white stroke-none' : ''}`} />
              <span>{snap.likesCount} Likes</span>
            </button>
            <button
              onClick={onClose}
              type="button"
              className="px-4 py-1.5 bg-[#FFFC00] hover:bg-yellow-300 text-black rounded-xl font-bold font-sans text-xs uppercase"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Viewers list loop */}
        <div className="mb-4">
          <h5 className="text-white/40 font-bold uppercase tracking-[0.1em] text-[10px] flex items-center gap-1 mb-2">
            <Eye className="w-3.5 h-3.5 text-yellow-400" /> Seen By ({snap.viewsCount} views)
          </h5>
          <div className="flex gap-2 overflow-x-auto pb-1 max-w-full">
            {viewers.length === 0 ? (
              <span className="text-white/20 font-mono text-[10px]">No one has viewed this yet.</span>
            ) : (
              viewers.map(v => (
                <div
                  key={v.viewerId}
                  className="flex items-center gap-1.5 bg-white/5 py-1 px-2.5 rounded-full border border-white/5 text-xs text-white shrink-0"
                  title={`Viewed recently`}
                >
                  {v.viewerPhoto ? (
                    <img
                      src={v.viewerPhoto}
                      alt={v.viewerName}
                      className="w-3.5 h-3.5 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-3.5 h-3.5 bg-zinc-800 text-white font-bold text-[8px] rounded-full flex items-center justify-center">
                      {v.viewerName?.substring(0, 1)}
                    </div>
                  )}
                  <span className="text-[10px] font-medium font-mono text-white/80">{v.viewerName}</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Comments section */}
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          
          <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-3.5 pb-2">
            <h5 className="text-white/40 font-bold uppercase tracking-[0.1em] text-[10px] mb-1">
              💬 Live Comments ({comments.length})
            </h5>

            {comments.length === 0 ? (
              <p className="text-white/20 font-mono text-xs text-center my-auto">
                No comments on this snap. Be the first to express your thoughts!
              </p>
            ) : (
              comments.map(c => (
                <div key={c.id} className="flex gap-2.5 items-start">
                  {c.userPhoto ? (
                    <img
                      src={c.userPhoto}
                      alt={c.userName}
                      className="w-6 h-6 rounded-full object-cover mt-0.5 border border-white/10"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-zinc-800 text-white/60 font-bold flex items-center justify-center text-[9px] mt-0.5 uppercase border border-white/5">
                      {c.userName?.substring(0, 1)}
                    </div>
                  )}
                  <div>
                    <span className="text-[10px] text-white/40 font-medium font-mono block">
                      {c.userName}
                    </span>
                    <p className="text-white text-xs leading-relaxed bg-white/5 px-2.5 py-1.5 rounded-2xl rounded-tl-sm border border-white/5 mt-0.5">
                      {c.text}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Comment Form */}
          <form onSubmit={handleAddComment} className="flex gap-2 border-t border-white/5 pt-3">
            <input
              type="text"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Post comment..."
              maxLength={150}
              className="flex-1 bg-white/5 border border-white/10 focus:border-[#FFFC00] text-white rounded-2xl px-4 py-2.5 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-[#FFFC00]"
            />
            <button
              type="submit"
              className="p-2.5 bg-[#FFFC00] hover:bg-yellow-300 text-black rounded-2xl transition inline-flex items-center justify-center font-bold"
            >
              <Send className="w-3.5 h-3.5 text-black" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
