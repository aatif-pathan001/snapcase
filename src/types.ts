export interface UserProfile {
  id: string;
  displayName: string;
  photoURL: string;
  email: string;
  status: 'online' | 'offline';
  lastSeen: any; // Firestore serverTimestamp
}

export interface Snap {
  id: string;
  imageUrl: string; // Base64 compressed image data
  caption?: string; // Texts overlayed
  filter?: string; // 'none', 'vintage', 'sepia', 'neon', 'mono', 'warm', 'cyber'
  creatorId: string;
  creatorName: string;
  creatorPhoto?: string;
  createdAt: any; // Firestore serverTimestamp
  viewsCount: number;
  likesCount: number;
  duration: number; // e.g. 5, 10, 30, 86400 (seconds)
}

export interface Viewer {
  viewerId: string;
  viewerName: string;
  viewerPhoto?: string;
  viewedAt: any;
}

export interface Interaction {
  id: string;
  type: 'like' | 'comment' | 'emoji';
  userId: string;
  userName: string;
  userPhoto?: string;
  text?: string; // Comment message or emoji character
  createdAt: any;
}

export interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  createdAt: any;
}

export interface Presets {
  id: string;
  name: string;
  url: string;
}
