import React, { useState, useEffect, useRef } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, limit, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { UserProfile, Message } from '../types';
import { Users, Send, MessageSquare, Flame, Circle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function OnlineSidebar() {
  const [activeUsers, setActiveUsers] = useState<UserProfile[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [activeTab, setActiveTab] = useState<'users' | 'chat'>('chat');
  
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // 1. Listen to online users
  useEffect(() => {
    const usersQuery = query(
      collection(db, 'users'),
      orderBy('lastSeen', 'desc'),
      limit(25)
    );

    const unsubscribe = onSnapshot(usersQuery, (snapshot) => {
      const usersList: UserProfile[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        usersList.push({
          id: doc.id,
          displayName: data.displayName,
          email: data.email,
          photoURL: data.photoURL,
          status: data.status,
          lastSeen: data.lastSeen,
        });
      });
      setActiveUsers(usersList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    return () => unsubscribe();
  }, []);

  // 2. Listen to live chat messages
  useEffect(() => {
    const msgQuery = query(
      collection(db, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(msgQuery, (snapshot) => {
      const msgList: Message[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        msgList.push({
          id: doc.id,
          text: data.text,
          senderId: data.senderId,
          senderName: data.senderName,
          senderPhoto: data.senderPhoto,
          createdAt: data.createdAt,
        });
      });
      setMessages(msgList);
      
      // Auto scroll
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'messages');
    });

    return () => unsubscribe();
  }, []);

  // Post new message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newMessage.trim() === '' || isSending) return;

    setIsSending(true);
    const user = auth.currentUser;
    if (!user) return;

    try {
      const textToSend = newMessage.trim();
      setNewMessage('');

      await addDoc(collection(db, 'messages'), {
        text: textToSend,
        senderId: user.uid,
        senderName: user.displayName || user.email?.split('@')[0] || 'Gamer',
        senderPhoto: user.photoURL || undefined,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'messages');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white/5 border border-white/10 rounded-[28px] p-5 flex flex-col h-[520px] md:h-[620px] shadow-2xl overflow-hidden font-sans">
      
      {/* Tabs */}
      <div className="flex border-b border-white/5 pb-3.5 mb-4 gap-2">
        <button
          onClick={() => setActiveTab('chat')}
          type="button"
          className={`flex-1 py-2 rounded-xl text-xs font-bold tracking-wider uppercase transition flex items-center justify-center gap-2 ${
            activeTab === 'chat'
              ? 'bg-[#FFFC00] text-black font-extrabold shadow-md shadow-yellow-500/5'
              : 'text-white/40 hover:text-white bg-white/5 hover:bg-white/10'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Live Chat</span>
        </button>
        <button
          onClick={() => setActiveTab('users')}
          type="button"
          className={`flex-1 py-2 rounded-xl text-xs font-bold tracking-wider uppercase transition flex items-center justify-center gap-2 ${
            activeTab === 'users'
              ? 'bg-[#FFFC00] text-black font-extrabold shadow-md shadow-yellow-500/5'
              : 'text-white/40 hover:text-white bg-white/5 hover:bg-white/10'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Lobby ({activeUsers.length})</span>
        </button>
      </div>

      {/* Tab: Lobby Users */}
      {activeTab === 'users' && (
        <div className="flex-1 flex flex-col overflow-y-auto pr-1 gap-3.5">
          {activeUsers.length === 0 ? (
            <p className="text-white/20 font-mono text-xs text-center my-auto">Lobby is currently empty.</p>
          ) : (
            activeUsers.map(u => {
              // Simple online heartbeat calculation
              const minutesAgo = Math.floor((Date.now() - (u.lastSeen?.toMillis?.() || Date.now())) / 60000);
              const isLive = minutesAgo <= 5 || u.status === 'online';

              return (
                <div key={u.id} className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-white/5 transition border border-transparent hover:border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      {u.photoURL ? (
                        <img
                          src={u.photoURL}
                          alt={u.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full border border-white/10 object-cover"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-yellow-500 to-amber-600 font-display font-semibold flex items-center justify-center text-white border border-white/5 text-sm">
                          {u.displayName?.substring(0, 2).toUpperCase() || 'SP'}
                        </div>
                      )}
                      
                      {/* Live Circle Ring */}
                      <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-black ${
                        isLive ? 'bg-green-500 shadow-[0_0_8px_#22c55e]' : 'bg-gray-600'
                      }`} />
                    </div>
                    
                    <div>
                      <h4 className="text-white text-xs font-bold tracking-tight">{u.displayName}</h4>
                      <span className="text-[10px] text-white/40 font-mono flex items-center gap-0.5">
                        {isLive ? (
                          <span className="text-green-500 font-semibold uppercase tracking-wider text-[9px] flex items-center gap-1">
                            <Circle className="w-1.5 h-1.5 fill-green-500 stroke-none" /> active now
                          </span>
                        ) : (
                          <span>seen {minutesAgo > 60 ? `${Math.floor(minutesAgo / 60)}h ago` : `${minutesAgo || 1}m ago`}</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {isLive && (
                    <span className="text-xs bg-yellow-500/10 text-yellow-500 font-mono font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-0.5 scale-90">
                      <Flame className="w-3.5 h-3.5 fill-yellow-500 stroke-none animate-bounce" /> Hot
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab: Group Live Chat */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          {/* Messages Loop */}
          <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-3 mb-3">
            {messages.length === 0 ? (
              <div className="my-auto text-center flex flex-col items-center gap-2 p-4">
                <MessageSquare className="w-8 h-8 text-yellow-400 opacity-20 animate-pulse-slow" />
                <p className="text-white/30 font-mono text-xs max-w-[200px]">
                  No chat history yet! Say hello to start the Snapchat party.
                </p>
              </div>
            ) : (
              messages.map(m => {
                const isMe = m.senderId === auth.currentUser?.uid;
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2.5 max-w-[85%] ${
                      isMe ? 'self-end flex-row-reverse' : 'self-start'
                    }`}
                  >
                    {!isMe && (
                      m.senderPhoto ? (
                        <img
                          src={m.senderPhoto}
                          alt={m.senderName}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-full object-cover border border-white/10 shrink-0 mt-0.5"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-[#1a1a1a] text-white font-bold flex items-center justify-center text-[10px] uppercase border border-white/10 shrink-0 mt-0.5">
                          {m.senderName?.substring(0, 2)}
                        </div>
                      )
                    )}
                    
                    <div>
                      {!isMe && (
                        <span className="text-[10px] text-white/40 font-medium ml-1.5 mb-0.5 block">
                          {m.senderName}
                        </span>
                      )}
                      
                      <div className={`px-3 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                        isMe
                          ? 'bg-[#FFFC00] text-black font-medium rounded-tr-sm shadow-md'
                          : 'bg-white/5 text-white rounded-tl-sm border border-white/5'
                      }`}>
                        {m.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Input Bar */}
          <form onSubmit={handleSendMessage} className="flex gap-2 border-t border-white/5 pt-3">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Join the discussion..."
              maxLength={150}
              className="flex-1 bg-white/5 border border-white/10 focus:border-[#FFFC00] text-white rounded-2xl px-4 py-2.5 text-xs placeholder:text-white/20 focus:outline-none focus:ring-1 focus:ring-[#FFFC00]"
            />
            <button
              type="submit"
              className="p-2.5 bg-[#FFFC00] hover:bg-yellow-300 text-black rounded-2xl transition duration-150 active:scale-95 shrink-0 flex items-center justify-center font-bold"
              disabled={isSending}
            >
              <Send className="w-4 h-4 text-black" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
